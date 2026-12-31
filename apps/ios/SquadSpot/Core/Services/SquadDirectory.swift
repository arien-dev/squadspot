import Foundation
import Observation
import Supabase

/// Single real-time data source for the signed-in user's profile, squads and
/// visible member snapshots. Data is loaded with PostgREST queries; Supabase
/// Realtime events are only change hints that trigger a debounced reload.
@MainActor
@Observable
final class SquadDirectory {
    private let client: SupabaseClient
    private let supabase: SupabaseService

    private(set) var profile: UserProfile?
    private(set) var squads: [Squad] = []
    private(set) var membersBySquad: [String: [MemberSnapshot]] = [:]
    private(set) var errorMessage: String?

    /// Called for local notifications (new members, stale locations).
    @ObservationIgnored var onLocalNotification: ((_ title: String, _ body: String, _ squadId: String) -> Void)?

    @ObservationIgnored private var uid: String?
    @ObservationIgnored private var memberUsers: [String: UserProfile] = [:]
    @ObservationIgnored private var memberLocations: [String: LocationFix] = [:]
    @ObservationIgnored private var tickerTask: Task<Void, Never>?
    @ObservationIgnored private var reloadTask: Task<Void, Never>?
    @ObservationIgnored private var initialRetryTask: Task<Void, Never>?
    @ObservationIgnored private var initialRetryCount = 0
    @ObservationIgnored private var subscribeTask: Task<Void, Never>?
    @ObservationIgnored private var channel: RealtimeChannelV2?
    @ObservationIgnored private var realtimeSubscriptions: [RealtimeSubscription] = []
    @ObservationIgnored private var isLoading = false
    @ObservationIgnored private var needsReload = false
    @ObservationIgnored private var didLoadOnce = false
    @ObservationIgnored private var knownMemberUids: Set<String> = []
    @ObservationIgnored private var knownMembersBySquad: [String: Set<String>] = [:]
    @ObservationIgnored private var staleKeys: Set<String> = []

    init(client: SupabaseClient, supabase: SupabaseService) {
        self.client = client
        self.supabase = supabase
    }

    func start(uid: String) {
        stop()
        self.uid = uid
        errorMessage = nil
        startRealtime(uid: uid)
        scheduleReload(debounce: false)
        tickerTask = Task { [weak self] in
            var ticks = 0
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 30_000_000_000)
                guard !Task.isCancelled else { return }
                guard let self else { return }
                self.recomputeSnapshots()
                ticks += 1
                if ticks % 2 == 0 {
                    // Fallback reload every 60 seconds if a Realtime event is missed.
                    self.scheduleReload(debounce: false)
                }
            }
        }
    }

    func stop() {
        tickerTask?.cancel()
        tickerTask = nil
        reloadTask?.cancel()
        reloadTask = nil
        initialRetryTask?.cancel()
        initialRetryTask = nil
        subscribeTask?.cancel()
        subscribeTask = nil
        realtimeSubscriptions = []
        if let channel {
            self.channel = nil
            let client = self.client
            Task {
                await client.removeChannel(channel)
            }
        }
        uid = nil
        isLoading = false
        needsReload = false
        didLoadOnce = false
        initialRetryCount = 0
        knownMemberUids = []
        knownMembersBySquad = [:]
        staleKeys = []
        memberUsers = [:]
        memberLocations = [:]
        squads = []
        membersBySquad = [:]
        profile = nil
    }

    // MARK: - Realtime hints

    private func startRealtime(uid: String) {
        let channel = client.channel("squadspot-directory:\(uid)")
        let onChange: @Sendable (AnyAction) -> Void = { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.scheduleReload(debounce: true)
            }
        }
        realtimeSubscriptions = [
            channel.onPostgresChange(AnyAction.self, schema: "public", table: "profiles", callback: onChange),
            channel.onPostgresChange(AnyAction.self, schema: "public", table: "squads", callback: onChange),
            channel.onPostgresChange(AnyAction.self, schema: "public", table: "locations", callback: onChange),
        ]
        self.channel = channel
        subscribeTask = Task {
            do {
                try await channel.subscribeWithError()
            } catch {
                // Realtime only accelerates updates; the 60 second reload still runs.
            }
        }
    }

    // MARK: - Loading

    private func scheduleReload(debounce: Bool) {
        guard uid != nil else { return }
        if isLoading {
            needsReload = true
            return
        }
        reloadTask?.cancel()
        reloadTask = Task { [weak self] in
            if debounce {
                try? await Task.sleep(nanoseconds: 300_000_000)
                guard !Task.isCancelled else { return }
            }
            await self?.reload()
        }
    }

    /// Retries the first directory load after an error (button on the error view).
    func retry() {
        guard uid != nil else { return }
        initialRetryTask?.cancel()
        initialRetryTask = nil
        initialRetryCount = 0
        errorMessage = nil
        scheduleReload(debounce: false)
    }

    private func reload() async {
        guard let uid else { return }
        isLoading = true
        do {
            let data = try await supabase.loadDirectory(uid: uid)
            if self.uid == uid {
                if data.profile != nil {
                    initialRetryTask?.cancel()
                    initialRetryTask = nil
                    initialRetryCount = 0
                    apply(data, uid: uid)
                    errorMessage = nil
                } else {
                    // The sign-up trigger normally creates the profile synchronously.
                    scheduleInitialRetry(uid: uid)
                }
            }
        } catch {
            if self.uid == uid, profile == nil {
                scheduleInitialRetry(uid: uid, error: error.userMessage)
            }
        }
        isLoading = false
        if needsReload, self.uid == uid {
            needsReload = false
            scheduleReload(debounce: false)
        }
    }

    /// Mirrors the web behaviour: retry a failed first load or a missing
    /// profile four times in quick succession, then surface the error. The
    /// error view and the 60 second fallback can try again afterwards.
    private func scheduleInitialRetry(uid: String, error: String? = nil) {
        guard self.uid == uid, profile == nil else { return }
        initialRetryCount += 1
        if initialRetryCount >= 4 {
            errorMessage = error ?? "Dein Profil konnte nicht geladen werden. Bitte melde dich neu an."
            return
        }
        initialRetryTask?.cancel()
        initialRetryTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            guard !Task.isCancelled else { return }
            self?.scheduleReload(debounce: false)
        }
    }

    private func apply(_ data: DirectoryData, uid: String) {
        guard let loadedProfile = data.profile else {
            profile = nil
            return
        }

        let sortedSquads = data.squads.sorted {
            $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
        }
        let newUsers = data.users

        // Local notification for members that joined since the last load.
        if didLoadOnce {
            for squad in sortedSquads {
                guard let previous = knownMembersBySquad[squad.squadId] else { continue }
                let joined = Set(squad.memberUids).subtracting(previous).subtracting([uid])
                for memberUid in joined {
                    let name = newUsers[memberUid]?.displayName ?? "Jemand"
                    onLocalNotification?(
                        "Neues Mitglied",
                        "\(name) ist Squad „\(squad.name)“ beigetreten.",
                        squad.squadId
                    )
                }
            }
        }

        profile = newUsers[loadedProfile.uid] ?? loadedProfile
        memberUsers = newUsers
        memberLocations = data.locations
        squads = sortedSquads
        knownMembersBySquad = Dictionary(
            uniqueKeysWithValues: sortedSquads.map { ($0.squadId, Set($0.memberUids)) }
        )
        recomputeSnapshots()
        notifyStaleMembers(uid: uid, initial: !didLoadOnce)
        knownMemberUids = Set(newUsers.keys)
        didLoadOnce = true
    }

    // MARK: - Local stale notifications

    private func notifyStaleMembers(uid: String, initial: Bool) {
        let now = Date()
        var nextKeys = Set<String>()
        for squad in squads {
            for memberUid in squad.memberUids where memberUid != uid {
                guard let user = memberUsers[memberUid] else { continue }
                let location = memberLocations[memberUid]
                guard MemberStatusResolver.resolve(user: user, location: location, at: now) == .stale else {
                    continue
                }
                let stamp = location?.updatedAt.timeIntervalSince1970 ?? 0
                let key = "\(squad.squadId)|\(memberUid)|\(stamp)"
                nextKeys.insert(key)
                let isNewMember = !knownMemberUids.contains(memberUid)
                if !initial && !isNewMember && !staleKeys.contains(key) {
                    onLocalNotification?(
                        "Standort veraltet",
                        "\(user.displayName) hat länger keinen Standort aktualisiert.",
                        squad.squadId
                    )
                }
            }
        }
        staleKeys = nextKeys
    }

    // MARK: - Snapshots

    private func recomputeSnapshots() {
        let now = Date()
        var next: [String: [MemberSnapshot]] = [:]
        for squad in squads {
            next[squad.squadId] = squad.memberUids.compactMap { memberUid in
                guard let user = memberUsers[memberUid] else { return nil }
                return MemberStatusResolver.snapshot(
                    user: user,
                    location: memberLocations[memberUid],
                    at: now
                )
            }
        }
        membersBySquad = next
    }
}
