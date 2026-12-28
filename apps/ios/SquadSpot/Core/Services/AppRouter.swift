import Foundation
import Observation

/// Handles tab selection and deferred deep links from widgets and notifications.
@Observable
final class AppRouter {
    enum Tab: Hashable {
        case map
        case squads
        case settings
    }

    var selectedTab: Tab = .map
    var pendingSquadId: String?

    func open(_ url: URL) {
        guard let squadId = DeepLink.squadId(from: url) else { return }
        openSquad(squadId)
    }

    func openSquad(_ squadId: String) {
        guard !squadId.isEmpty else { return }
        pendingSquadId = squadId
        selectedTab = .map
    }

    func consumePendingSquad() -> String? {
        let squadId = pendingSquadId
        pendingSquadId = nil
        return squadId
    }
}
