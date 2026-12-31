import Foundation

/// Snapshot stored in the App Group container and read by the WidgetKit
/// extension. The key names intentionally match the Android widget codec.
struct WidgetMemberSnapshot: Codable, Identifiable, Equatable {
    let uid: String
    let displayName: String
    let initials: String
    let distanceMeters: Double?
    let updatedAt: Date?
    let batteryLevel: Int?
    let isCharging: Bool
    let status: String

    var id: String { uid }
}

struct WidgetSquadSnapshot: Codable, Equatable {
    let generatedAt: Date
    let squadId: String?
    let squadName: String
    let members: [WidgetMemberSnapshot]

    static func empty(squadName: String) -> WidgetSquadSnapshot {
        WidgetSquadSnapshot(generatedAt: Date(), squadId: nil, squadName: squadName, members: [])
    }

    static let placeholder = WidgetSquadSnapshot(
        generatedAt: Date(timeIntervalSince1970: 1_700_000_000),
        squadId: "ABC123",
        squadName: "Berlin Crew",
        members: [
            WidgetMemberSnapshot(
                uid: "alice",
                displayName: "Alice",
                initials: "AL",
                distanceMeters: 420,
                updatedAt: Date(timeIntervalSince1970: 1_700_000_000),
                batteryLevel: 84,
                isCharging: false,
                status: "live"
            ),
            WidgetMemberSnapshot(
                uid: "bob",
                displayName: "Bob",
                initials: "BO",
                distanceMeters: 1_650,
                updatedAt: Date(timeIntervalSince1970: 1_699_999_500),
                batteryLevel: 62,
                isCharging: true,
                status: "live"
            ),
            WidgetMemberSnapshot(
                uid: "carol",
                displayName: "Carol",
                initials: "CA",
                distanceMeters: nil,
                updatedAt: nil,
                batteryLevel: nil,
                isCharging: false,
                status: "paused"
            ),
            WidgetMemberSnapshot(
                uid: "dave",
                displayName: "Dave",
                initials: "DA",
                distanceMeters: 3_200,
                updatedAt: Date(timeIntervalSince1970: 1_699_999_000),
                batteryLevel: 41,
                isCharging: false,
                status: "stale"
            ),
        ]
    )
}
