import FirebaseAuth
import Foundation
import Observation

/// Observes Firebase Auth and starts/stops the directory, location pipeline,
/// push token sync and widget refresh for the signed-in user.
@MainActor
@Observable
final class SessionViewModel {
    enum Phase {
        case loading
        case signedOut
        case signedIn
    }

    private(set) var phase: Phase = .loading

    @ObservationIgnored private let authService: AuthService
    @ObservationIgnored private let directory: SquadDirectory
    @ObservationIgnored private let trackingCoordinator: TrackingCoordinator
    @ObservationIgnored private let pushManager: PushNotificationManager
    @ObservationIgnored private let widgetRefresher: WidgetRefresher
    @ObservationIgnored private let sharedStore: SharedStore
    @ObservationIgnored private var authHandle: AuthStateDidChangeListenerHandle?
    @ObservationIgnored private var currentUid: String?

    init(container: AppContainer) {
        self.authService = container.authService
        self.directory = container.squadDirectory
        self.trackingCoordinator = container.trackingCoordinator
        self.pushManager = container.pushManager
        self.widgetRefresher = container.widgetRefresher
        self.sharedStore = container.sharedStore

        pushManager.onToken = { [weak self] token in
            guard let self else { return }
            Task { @MainActor in
                await self.authService.syncFCMToken(token)
            }
        }

        authHandle = AuthService.observeAuthState { [weak self] uid in
            Task { @MainActor [weak self] in
                self?.handleAuthChange(uid)
            }
        }
    }

    private func handleAuthChange(_ uid: String?) {
        if currentUid == uid { return }
        currentUid = uid

        if let uid {
            phase = .signedIn
            directory.start(uid: uid)
            trackingCoordinator.activate(uid: uid)
            pushManager.syncTokenIfPossible()
            Task { [weak self] in
                await self?.pushManager.registerIfAuthorizedAndSync()
            }
        } else {
            phase = .signedOut
            directory.stop()
            trackingCoordinator.deactivate()
            Task { [weak self] in
                await self?.widgetRefresher.refresh()
            }
        }
    }
}
