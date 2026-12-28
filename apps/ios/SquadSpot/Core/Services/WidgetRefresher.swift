import Foundation
import WidgetKit

/// Builds the snapshot for the selected squad, writes it into the App Group
/// and reloads WidgetKit timelines. Called after profile/squad/location changes.
final class WidgetRefresher {
    private let firestore: FirestoreService
    private let auth: AuthService
    private let sharedStore: SharedStore

    init(firestore: FirestoreService, auth: AuthService, sharedStore: SharedStore) {
        self.firestore = firestore
        self.auth = auth
        self.sharedStore = sharedStore
    }

    func refresh() async {
        let snapshot = await buildSnapshot()
        sharedStore.save(snapshot: snapshot)
        WidgetCenter.shared.reloadAllTimelines()
    }

    private func buildSnapshot() async -> WidgetSquadSnapshot {
        guard let uid = auth.currentUid else {
            return .empty(squadName: "Nicht angemeldet")
        }
        do {
            guard let profile = try await firestore.fetchUser(uid: uid) else {
                return .empty(squadName: "Profil nicht verfügbar")
            }

            var squads: [Squad] = []
            for squadId in profile.activeSquadIds {
                if let squad = try? await firestore.fetchSquad(squadId: squadId), let squad {
                    squads.append(squad)
                }
            }
            guard let squad = squads.first(where: { $0.squadId == sharedStore.selectedSquadId }) ?? squads.first else {
                return .empty(squadName: "Noch kein Squad")
            }

            let members = await firestore.fetchMembers(squad: squad)
            let selfLocation = members.first(where: { $0.user.uid == uid })?.location
            let now = Date()

            let mapped: [WidgetMemberSnapshot] = members.map { member in
                let location = member.location
                let distance: Double?
                if member.user.uid == uid {
                    distance = nil
                } else if let location, let selfLocation {
                    distance = Geo.distanceMeters(
                        from: selfLocation.coordinate,
                        to: location.coordinate
                    )
                } else {
                    distance = nil
                }
                return WidgetMemberSnapshot(
                    uid: member.user.uid,
                    displayName: member.user.displayName,
                    initials: member.user.initials,
                    distanceMeters: distance,
                    updatedAt: location?.updatedAt,
                    batteryLevel: location?.batteryLevel,
                    isCharging: location?.isCharging ?? false,
                    status: member.status.rawValue
                )
            }

            let sorted = mapped.sorted { lhs, rhs in
                let lhsPaused = lhs.status == MemberStatus.paused.rawValue
                let rhsPaused = rhs.status == MemberStatus.paused.rawValue
                if lhsPaused != rhsPaused { return !lhsPaused }
                let lhsDistance = lhs.distanceMeters ?? Double.greatestFiniteMagnitude
                let rhsDistance = rhs.distanceMeters ?? Double.greatestFiniteMagnitude
                if lhsDistance != rhsDistance { return lhsDistance < rhsDistance }
                return lhs.displayName.localizedCaseInsensitiveCompare(rhs.displayName) == .orderedAscending
            }

            return WidgetSquadSnapshot(
                generatedAt: now,
                squadId: squad.squadId,
                squadName: squad.name,
                members: Array(sorted.prefix(4))
            )
        } catch {
            return .empty(squadName: "Widget-Daten nicht verfügbar")
        }
    }
}
