import Foundation
import Observation

/// Observes the Supabase auth session and starts/stops the directory, location
/// pipeline and widget refresh for the signed-in user.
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
    @ObservationIgnored private let widgetRefresher: WidgetRefresher
    @ObservationIgnored private var authTask: Task<Void, Never>?
    @ObservationIgnored private var currentUid: String?

    init(container: AppContainer) {
        self.authService = container.authService
        self.directory = container.squadDirectory
        self.trackingCoordinator = container.trackingCoordinator
        self.widgetRefresher = container.widgetRefresher

        authTask = Task { [weak self] in
            guard let self else { return }
            for await (_, session) in self.authService.authStateChanges {
                if Task.isCancelled { break }
                self.handleAuthChange(session?.user.id.uuidString.lowercased())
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
