import Foundation
import Observation

/// App Group bridge between the app and the WidgetKit extension.
/// Shared with the widget target (keep this file free of Firebase imports).
@Observable
final class SharedStore {
    static let appGroup = "group.de.ariendev.squadspot"

    private enum Keys {
        static let snapshot = "widget_snapshot_json"
        static let selectedSquadId = "selected_squad_id"
        static let onboardingCompleted = "onboarding_completed"
        static let fcmToken = "fcm_token"
    }

    private let defaults: UserDefaults
    private let encoder: JSONEncoder
    private let decoder: JSONDecoder

    var selectedSquadId: String? {
        didSet {
            if let selectedSquadId {
                defaults.set(selectedSquadId, forKey: Keys.selectedSquadId)
            } else {
                defaults.removeObject(forKey: Keys.selectedSquadId)
            }
        }
    }

    var onboardingCompleted: Bool {
        didSet { defaults.set(onboardingCompleted, forKey: Keys.onboardingCompleted) }
    }

    var fcmToken: String? {
        didSet {
            if let fcmToken {
                defaults.set(fcmToken, forKey: Keys.fcmToken)
            } else {
                defaults.removeObject(forKey: Keys.fcmToken)
            }
        }
    }

    private(set) var widgetSnapshot: WidgetSquadSnapshot?

    init() {
        let defaults = UserDefaults(suiteName: Self.appGroup) ?? .standard
        self.defaults = defaults
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .millisecondsSince1970
        self.encoder = encoder
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .millisecondsSince1970
        self.decoder = decoder

        selectedSquadId = defaults.string(forKey: Keys.selectedSquadId)
        onboardingCompleted = defaults.bool(forKey: Keys.onboardingCompleted)
        fcmToken = defaults.string(forKey: Keys.fcmToken)
        widgetSnapshot = Self.decodeSnapshot(
            raw: defaults.string(forKey: Keys.snapshot),
            decoder: decoder
        )
    }

    func save(snapshot: WidgetSquadSnapshot) {
        widgetSnapshot = snapshot
        guard let data = try? encoder.encode(snapshot),
              let raw = String(data: data, encoding: .utf8) else { return }
        defaults.set(raw, forKey: Keys.snapshot)
    }

    func clearUserData() {
        selectedSquadId = nil
        fcmToken = nil
    }

    /// Reads the snapshot straight from the App Group defaults. Used by the
    /// widget extension, which creates its own store instance per timeline.
    func loadSnapshot() -> WidgetSquadSnapshot? {
        Self.decodeSnapshot(raw: defaults.string(forKey: Keys.snapshot), decoder: decoder)
    }

    private static func decodeSnapshot(raw: String?, decoder: JSONDecoder) -> WidgetSquadSnapshot? {
        guard let raw, let data = raw.data(using: .utf8) else { return nil }
        return try? decoder.decode(WidgetSquadSnapshot.self, from: data)
    }
}
