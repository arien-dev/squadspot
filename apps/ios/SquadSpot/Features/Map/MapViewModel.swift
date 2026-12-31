import CoreLocation
import Foundation
import Observation

struct MapMember: Identifiable, Equatable {
    let id: String
    let displayName: String
    let initials: String
    let lat: Double?
    let lng: Double?
    let status: MemberStatus
    let updatedAt: Date?
    let batteryLevel: Int?
    let isCharging: Bool
    let accuracyMeters: Double?
    let distanceMeters: Double?
    let isSelf: Bool
    let isFresh: Bool

    var coordinate: CLLocationCoordinate2D? {
        guard let lat, let lng else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }
}

@MainActor
@Observable
final class MapViewModel {
    private let directory: SquadDirectory
    private let sharedStore: SharedStore

    var selectedMemberId: String?

    init(container: AppContainer) {
        self.directory = container.squadDirectory
        self.sharedStore = container.sharedStore
    }

    var squads: [Squad] {
        directory.squads
    }

    var selectedSquadId: String? {
        if let stored = sharedStore.selectedSquadId, squads.contains(where: { $0.squadId == stored }) {
            return stored
        }
        return squads.first?.squadId
    }

    var selectedSquad: Squad? {
        squads.first(where: { $0.squadId == selectedSquadId })
    }

    var selectedSquadName: String? {
        selectedSquad?.name
    }

    var members: [MapMember] {
        guard let squad = selectedSquad else { return [] }
        let snapshots = directory.membersBySquad[squad.squadId] ?? []
        let now = Date()
        let ownUid = directory.profile?.uid
        let ownLocation = snapshots.first(where: { $0.user.uid == ownUid })?.location

        return snapshots.map { snapshot in
            let location = snapshot.location
            let isSelf = snapshot.user.uid == ownUid
            let distance: Double?
            if isSelf {
                distance = nil
            } else if let location, let ownLocation, snapshot.status != .paused {
                distance = Geo.distanceMeters(from: ownLocation.coordinate, to: location.coordinate)
            } else {
                distance = nil
            }
            return MapMember(
                id: snapshot.user.uid,
                displayName: snapshot.user.displayName,
                initials: snapshot.user.initials,
                lat: location?.lat,
                lng: location?.lng,
                status: snapshot.status,
                updatedAt: location?.updatedAt,
                batteryLevel: location?.batteryLevel,
                isCharging: location?.isCharging ?? false,
                accuracyMeters: location?.accuracyMeters,
                distanceMeters: distance,
                isSelf: isSelf,
                isFresh: snapshot.status == .live && MemberStatusResolver.isFresh(location: location, at: now)
            )
        }
        .sorted { lhs, rhs in
            if lhs.isSelf != rhs.isSelf { return lhs.isSelf }
            let lhsPaused = lhs.status == .paused
            let rhsPaused = rhs.status == .paused
            if lhsPaused != rhsPaused { return !lhsPaused }
            let lhsLive = lhs.status == .live
            let rhsLive = rhs.status == .live
            if lhsLive != rhsLive { return lhsLive }
            let lhsDistance = lhs.distanceMeters ?? Double.greatestFiniteMagnitude
            let rhsDistance = rhs.distanceMeters ?? Double.greatestFiniteMagnitude
            if lhsDistance != rhsDistance { return lhsDistance < rhsDistance }
            return lhs.displayName.localizedCaseInsensitiveCompare(rhs.displayName) == .orderedAscending
        }
    }

    func selectSquad(_ squadId: String) {
        sharedStore.selectedSquadId = squadId
    }

    /// Changes whenever the camera should recenter for a newly selected squad
    /// or when the first coordinates of that squad arrive.
    var cameraKey: String {
        let anchor = members.first(where: { $0.isSelf && $0.coordinate != nil })
            ?? members.first(where: { $0.coordinate != nil })
        return "\(selectedSquadId ?? "-")|\(members.count)|\(anchor?.lat ?? 0)|\(anchor?.lng ?? 0)"
    }

    func cameraTarget() -> CLLocationCoordinate2D? {
        (members.first(where: { $0.isSelf && $0.coordinate != nil })
            ?? members.first(where: { $0.coordinate != nil }))?.coordinate
    }
}
