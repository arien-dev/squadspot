import FirebaseFirestore
import Foundation
import Observation

/// Single real-time data source for the signed-in user's profile, squads and
/// visible member snapshots. Every document is fetched by ID; no collection
/// queries are used, so Firestore rules can validate each request.
@MainActor
@Observable
final class SquadDirectory {
    private let firestore: FirestoreService

    private(set) var profile: UserProfile?
    private(set) var squads: [Squad] = []
    private(set) var membersBySquad: [String: [MemberSnapshot]] = [:]
    private(set) var errorMessage: String?

    @ObservationIgnored private var uid: String?
    @ObservationIgnored private var profileListener: ListenerRegistration?
    @ObservationIgnored private var squadListeners: [String: ListenerRegistration] = [:]
    @ObservationIgnored private var memberUserListeners: [String: ListenerRegistration] = [:]
    @ObservationIgnored private var memberLocationListeners: [String: ListenerRegistration] = [:]
    @ObservationIgnored private var memberUsers: [String: UserProfile] = [:]
    @ObservationIgnored private var memberLocations: [String: LocationFix] = [:]
    @ObservationIgnored private var tickerTask: Task<Void, Never>?

    init(firestore: FirestoreService) {
        self.firestore = firestore
    }

    func start(uid: String) {
        stop()
        self.uid = uid
        errorMessage = nil
        profileListener = firestore.observeUser(uid: uid) { [weak self] result in
            Task { @MainActor [weak self] in
                self?.handleProfile(result, for: uid)
            }
        }
        tickerTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 30_000_000_000)
                guard !Task.isCancelled else { return }
                self?.recomputeSnapshots()
            }
        }
    }

    func stop() {
        profileListener?.remove()
        profileListener = nil
        squadListeners.values.forEach { $0.remove() }
        squadListeners.removeAll()
        memberUserListeners.values.forEach { $0.remove() }
        memberUserListeners.removeAll()
        memberLocationListeners.values.forEach { $0.remove() }
        memberLocationListeners.removeAll()
        tickerTask?.cancel()
        tickerTask = nil
        memberUsers.removeAll()
        memberLocations.removeAll()
        squads = []
        membersBySquad = [:]
        profile = nil
        uid = nil
    }

    // MARK: - Profile and squad listeners

    private func handleProfile(_ result: Result<UserProfile?, Error>, for uid: String) {
        guard self.uid == uid else { return }
        switch result {
        case .failure(let error):
            errorMessage = error.userMessage
        case .success(let profile):
            errorMessage = nil
            self.profile = profile
            guard let profile else { return }
            syncSquadListeners(activeIds: profile.activeSquadIds)
            syncMemberListeners()
            recomputeSnapshots()
        }
    }

    private func syncSquadListeners(activeIds: [String]) {
        let wanted = Set(activeIds)
        for (squadId, listener) in squadListeners where !wanted.contains(squadId) {
            listener.remove()
            squadListeners[squadId] = nil
            squads.removeAll { $0.squadId == squadId }
        }
        for squadId in activeIds where squadListeners[squadId] == nil {
            squadListeners[squadId] = firestore.observeSquad(squadId: squadId) { [weak self] result in
                Task { @MainActor [weak self] in
                    self?.handleSquad(squadId: squadId, result: result)
                }
            }
        }
    }

    private func handleSquad(squadId: String, result: Result<Squad?, Error>) {
        switch result {
        case .failure:
            // A squad we just left can be unreadable. Remove it locally; the
            // profile listener decides which IDs are still active.
            squadListeners[squadId]?.remove()
            squadListeners[squadId] = nil
            squads.removeAll { $0.squadId == squadId }
        case .success(let squad):
            if let squad {
                if let index = squads.firstIndex(where: { $0.squadId == squadId }) {
                    squads[index] = squad
                } else {
                    squads.append(squad)
                }
                squads.sort { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
            } else {
                squads.removeAll { $0.squadId == squadId }
            }
        }
        syncMemberListeners()
        recomputeSnapshots()
    }

    // MARK: - Member listeners

    private func syncMemberListeners() {
        let wanted = Set(squads.flatMap { $0.memberUids })

        for (memberUid, listener) in memberUserListeners where !wanted.contains(memberUid) {
            listener.remove()
            memberUserListeners[memberUid] = nil
            memberUsers[memberUid] = nil
        }
        for (memberUid, listener) in memberLocationListeners where !wanted.contains(memberUid) {
            listener.remove()
            memberLocationListeners[memberUid] = nil
            memberLocations[memberUid] = nil
        }

        for memberUid in wanted {
            if memberUserListeners[memberUid] == nil {
                memberUserListeners[memberUid] = firestore.observeUser(uid: memberUid) { [weak self] result in
                    Task { @MainActor [weak self] in
                        self?.handleMemberUser(memberUid: memberUid, result: result)
                    }
                }
            }
            if memberLocationListeners[memberUid] == nil {
                memberLocationListeners[memberUid] = firestore.observeLocation(uid: memberUid) { [weak self] result in
                    Task { @MainActor [weak self] in
                        self?.handleMemberLocation(memberUid: memberUid, result: result)
                    }
                }
            }
        }
    }

    private func handleMemberUser(memberUid: String, result: Result<UserProfile?, Error>) {
        switch result {
        case .success(let user):
            if let user {
                memberUsers[memberUid] = user
            } else {
                memberUsers[memberUid] = nil
            }
        case .failure:
            memberUsers[memberUid] = nil
        }
        recomputeSnapshots()
    }

    private func handleMemberLocation(memberUid: String, result: Result<LocationFix?, Error>) {
        switch result {
        case .success(let location):
            if let location {
                memberLocations[memberUid] = location
            } else {
                memberLocations[memberUid] = nil
            }
        case .failure:
            // Rules deny location reads while a member pauses. Show "pausiert"
            // or "alt" from the profile status instead of surfacing an error.
            memberLocations[memberUid] = nil
        }
        recomputeSnapshots()
    }

    private func recomputeSnapshots() {
        let now = Date()
        var next: [String: [MemberSnapshot]] = [:]
        for squad in squads {
            let snapshots = squad.memberUids.compactMap { memberUid -> MemberSnapshot? in
                guard let user = memberUsers[memberUid] else { return nil }
                return MemberStatusResolver.snapshot(
                    user: user,
                    location: memberLocations[memberUid],
                    at: now
                )
            }
            next[squad.squadId] = snapshots
        }
        membersBySquad = next
    }
}
