import CoreLocation
import FirebaseFirestore
import Foundation
import Observation
import UIKit

/// Connects the signed-in profile with the location pipeline. While sharing is
/// paused or the user has no squads, all location updates stop and the
/// location document is removed. Timed pauses resume automatically.
@MainActor
@Observable
final class TrackingCoordinator {
    private let locationManager: LocationManager
    private let firestore: FirestoreService
    private let auth: AuthService
    private let sharedStore: SharedStore
    private let widgetRefresher: WidgetRefresher

    private(set) var lastUploadAt: Date?
    private(set) var lastErrorMessage: String?

    @ObservationIgnored private var uid: String?
    @ObservationIgnored private var profile: UserProfile?
    @ObservationIgnored private var profileListener: ListenerRegistration?
    @ObservationIgnored private var timerTask: Task<Void, Never>?
    @ObservationIgnored private var clearedDocumentKey: String?
    @ObservationIgnored private var isPublishing = false
    @ObservationIgnored private var lastWidgetRefreshAt = Date.distantPast

    init(
        locationManager: LocationManager,
        firestore: FirestoreService,
        auth: AuthService,
        sharedStore: SharedStore,
        widgetRefresher: WidgetRefresher
    ) {
        self.locationManager = locationManager
        self.firestore = firestore
        self.auth = auth
        self.sharedStore = sharedStore
        self.widgetRefresher = widgetRefresher

        locationManager.onLocationUpdate = { [weak self] location in
            Task { @MainActor [weak self] in
                await self?.handle(location: location)
            }
        }
        locationManager.onAuthorizationChange = { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.permissionsChanged()
            }
        }
    }

    func activate(uid: String) {
        deactivate()
        self.uid = uid
        profileListener = firestore.observeUser(uid: uid) { [weak self] result in
            Task { @MainActor [weak self] in
                self?.handleProfile(result)
            }
        }
    }

    func deactivate() {
        profileListener?.remove()
        profileListener = nil
        timerTask?.cancel()
        timerTask = nil
        locationManager.stopUpdates()
        uid = nil
        profile = nil
        clearedDocumentKey = nil
        lastErrorMessage = nil
        lastUploadAt = nil
    }

    // MARK: - Profile handling

    private func handleProfile(_ result: Result<UserProfile?, Error>) {
        switch result {
        case .failure(let error):
            lastErrorMessage = error.userMessage
        case .success(let profile):
            guard let profile else { return }
            self.profile = profile
            apply(profile)
        }
    }

    private func apply(_ profile: UserProfile) {
        let now = Date()
        let paused = profile.isPaused(at: now)
        let hasSquads = !profile.activeSquadIds.isEmpty
        let shouldTrack = !paused && hasSquads

        if !shouldTrack {
            locationManager.stopUpdates()
            timerTask?.cancel()
            timerTask = nil

            let key = stopKey(for: profile, paused: paused)
            if clearedDocumentKey != key {
                clearedDocumentKey = key
                let uid = profile.uid
                Task { [weak self] in
                    guard let self else { return }
                    try? await self.firestore.deleteLocation(uid: uid)
                    await self.widgetRefresher.refresh()
                }
            }

            if paused, profile.sharingMode == .timed, let until = profile.sharingPausedUntil, until > now {
                scheduleTimer(uid: profile.uid, until: until)
            }
            return
        }

        clearedDocumentKey = nil
        timerTask?.cancel()
        timerTask = nil
        locationManager.startIfAuthorized()
        Task { [weak self] in
            await self?.refreshPublication()
        }
    }

    private func stopKey(for profile: UserProfile, paused: Bool) -> String {
        if paused {
            let until = profile.sharingPausedUntil?.timeIntervalSince1970 ?? 0
            return "paused:\(profile.sharingMode.rawValue):\(until)"
        }
        return "no-squads"
    }

    private func scheduleTimer(uid: String, until: Date) {
        timerTask?.cancel()
        let delay = max(0, until.timeIntervalSinceNow) + 0.5
        timerTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
            guard !Task.isCancelled else { return }
            await self?.timerFired(uid: uid, until: until)
        }
    }

    private func timerFired(uid: String, until: Date) async {
        guard self.uid == uid,
              let profile = self.profile,
              profile.sharingMode == .timed,
              profile.sharingPausedUntil == until else { return }

        if profile.isPaused(at: Date()) {
            // Woke up slightly early; check again.
            scheduleTimer(uid: uid, until: until)
            return
        }
        apply(profile)
    }

    func permissionsChanged() {
        guard let profile else { return }
        apply(profile)
    }

    // MARK: - Publishing

    private func handle(location: CLLocation) async {
        guard let uid, let profile else { return }
        guard !profile.isPaused(), !profile.activeSquadIds.isEmpty else { return }
        guard !isPublishing else { return }

        isPublishing = true
        defer { isPublishing = false }

        let fix = makeFix(location: location, profile: profile)
        do {
            try await firestore.publishLocation(uid: uid, fix: fix)
            lastUploadAt = Date()
            lastErrorMessage = nil
            await refreshWidgetIfNeeded()
        } catch {
            lastErrorMessage = error.userMessage
        }
    }

    /// Re-publishes after profile or squad changes. A fix older than two
    /// minutes is never uploaded as fresh; the old document is removed instead
    /// and the next real fix arrives from LocationManager.
    private func refreshPublication(allowStaleLastKnown: Bool = false) async {
        guard let uid else { return }
        guard let latest = try? await firestore.fetchUser(uid: uid), let latest else { return }
        profile = latest

        let now = Date()
        if latest.isPaused(at: now) || latest.activeSquadIds.isEmpty {
            try? await firestore.deleteLocation(uid: uid)
            await widgetRefresher.refresh()
            return
        }

        locationManager.startIfAuthorized()
        if let location = locationManager.currentLocation,
           allowStaleLastKnown || locationManager.hasRecentFix {
            await handle(location: location)
        } else if !allowStaleLastKnown {
            try? await firestore.deleteLocation(uid: uid)
            await widgetRefresher.refresh()
        }
    }

    private func refreshWidgetIfNeeded() async {
        let now = Date()
        guard now.timeIntervalSince(lastWidgetRefreshAt) > 45 else { return }
        lastWidgetRefreshAt = now
        await widgetRefresher.refresh()
    }

    private func makeFix(location: CLLocation, profile: UserProfile) -> LocationFix {
        let now = Date()
        let coarse = profile.sharingPrecision == .coarse
        let rawLat = location.coordinate.latitude
        let rawLng = location.coordinate.longitude
        let lat = coarse ? (rawLat * 100).rounded() / 100 : rawLat
        let lng = coarse ? (rawLng * 100).rounded() / 100 : rawLng

        UIDevice.current.isBatteryMonitoringEnabled = true
        let batteryLevel = UIDevice.current.batteryLevel >= 0
            ? Int((UIDevice.current.batteryLevel * 100).rounded())
            : 0
        let charging = UIDevice.current.batteryState == .charging || UIDevice.current.batteryState == .full

        return LocationFix(
            uid: profile.uid,
            lat: lat,
            lng: lng,
            accuracyMeters: max(location.horizontalAccuracy, 0),
            speedMps: location.speed >= 0 ? location.speed : nil,
            heading: location.course >= 0 ? location.course : nil,
            batteryLevel: min(100, max(0, batteryLevel)),
            isCharging: charging,
            precision: profile.sharingPrecision,
            sharingMode: profile.sharingMode,
            updatedAt: now,
            expiresAt: now.addingTimeInterval(LiveConfig.locationTTL),
            squadIds: profile.activeSquadIds
        )
    }
}
