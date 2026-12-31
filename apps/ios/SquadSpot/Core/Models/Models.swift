import CoreLocation
import Foundation

// MARK: - Shared constants

enum LiveConfig {
    static let freshPulseWindow: TimeInterval = 2 * 60
    static let liveStatusWindow: TimeInterval = 5 * 60
    static let locationTTL: TimeInterval = 24 * 60 * 60
    static let maxInitialsLength = 2
    static let inviteCodeLength = 6
    static let inviteCodeAlphabet = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
    static let maxSquadMembers = 50
    static let maxSquadsPerUser = 30
    static let maxFCMTokens = 10
}

enum InviteCode {
    static func generate() -> String {
        String((0..<LiveConfig.inviteCodeLength).map { _ in
            LiveConfig.inviteCodeAlphabet.randomElement()!
        })
    }

    static func normalize(_ raw: String) -> String {
        raw.trimmingCharacters(in: .whitespacesAndNewlines)
            .uppercased()
            .filter { $0.isLetter || $0.isNumber }
    }

    static func isValid(_ code: String) -> Bool {
        code.count == LiveConfig.inviteCodeLength && code.allSatisfy { character in
            character.isASCII && (character.isUppercase || character.isNumber)
        }
    }
}

enum ProfileNames {
    static func initials(from displayName: String) -> String {
        let words = displayName
            .split(whereSeparator: { $0.isWhitespace })
            .filter { !$0.isEmpty }
        guard !words.isEmpty else { return "?" }
        if words.count == 1 {
            return String(words[0].prefix(LiveConfig.maxInitialsLength)).uppercased()
        }
        let letters = words.prefix(LiveConfig.maxInitialsLength).compactMap { $0.first }
        return String(letters).uppercased()
    }
}

// MARK: - Firestore models

enum SharingMode: String, Codable, CaseIterable, Identifiable {
    case live
    case paused
    case timed

    var id: String { rawValue }

    var label: String {
        switch self {
        case .live: return "Live"
        case .paused: return "Pausiert"
        case .timed: return "Timer"
        }
    }
}

enum SharingPrecision: String, Codable, CaseIterable, Identifiable {
    case precise
    case coarse

    var id: String { rawValue }

    var label: String {
        switch self {
        case .precise: return "Präzise"
        case .coarse: return "Grob"
        }
    }

    var explanation: String {
        switch self {
        case .precise: return "Exakter Standort für deinen Squad."
        case .coarse: return "Auf zwei Nachkommastellen gerundet (ca. 1 km). Die Rundung passiert vor dem Upload."
        }
    }
}

struct UserProfile: Identifiable, Equatable {
    let uid: String
    var displayName: String
    var initials: String
    var email: String
    var fcmTokens: [String]
    var sharingMode: SharingMode
    var sharingPrecision: SharingPrecision
    var sharingPausedUntil: Date?
    var activeSquadIds: [String]
    var createdAt: Date
    var updatedAt: Date

    var id: String { uid }

    func isPaused(at now: Date = Date()) -> Bool {
        switch sharingMode {
        case .live:
            return false
        case .paused:
            return true
        case .timed:
            guard let until = sharingPausedUntil else { return false }
            return until > now
        }
    }
}

struct Squad: Identifiable, Equatable {
    let squadId: String
    var name: String
    let inviteCode: String
    var ownerUid: String
    var memberUids: [String]
    let createdAt: Date

    var id: String { squadId }

    func isOwner(_ uid: String) -> Bool {
        ownerUid == uid
    }
}

struct LocationFix: Equatable {
    let uid: String
    let lat: Double
    let lng: Double
    let accuracyMeters: Double
    let speedMps: Double?
    let heading: Double?
    let batteryLevel: Int
    let isCharging: Bool
    let precision: SharingPrecision
    let sharingMode: SharingMode
    let updatedAt: Date
    let expiresAt: Date
    let squadIds: [String]

    var coordinate: CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }
}

enum MemberStatus: String, Codable {
    case live
    case stale
    case paused

    var label: String {
        switch self {
        case .live: return "Live"
        case .stale: return "Alt"
        case .paused: return "Pausiert"
        }
    }
}

struct MemberSnapshot: Identifiable, Equatable {
    var user: UserProfile
    var location: LocationFix?
    var status: MemberStatus

    var id: String { user.uid }
}

// MARK: - Status rules

enum MemberStatusResolver {
    static func isSharingActive(profile: UserProfile, at now: Date = Date()) -> Bool {
        switch profile.sharingMode {
        case .live:
            return true
        case .paused:
            return false
        case .timed:
            guard let until = profile.sharingPausedUntil else { return true }
            return until <= now
        }
    }

    static func resolve(user: UserProfile, location: LocationFix?, at now: Date = Date()) -> MemberStatus {
        guard isSharingActive(profile: user, at: now) else { return .paused }
        guard let location else { return .stale }
        guard location.expiresAt > now else { return .stale }
        if location.sharingMode == .paused { return .paused }
        if now.timeIntervalSince(location.updatedAt) > LiveConfig.liveStatusWindow { return .stale }
        return .live
    }

    static func snapshot(user: UserProfile, location: LocationFix?, at now: Date = Date()) -> MemberSnapshot {
        MemberSnapshot(user: user, location: location, status: resolve(user: user, location: location, at: now))
    }

    static func isFresh(location: LocationFix?, at now: Date = Date()) -> Bool {
        guard let location else { return false }
        let age = now.timeIntervalSince(location.updatedAt)
        return age >= 0 && age <= LiveConfig.freshPulseWindow
    }
}

// MARK: - Geometry and formatting

enum Geo {
    static func distanceMeters(
        from: CLLocationCoordinate2D,
        to: CLLocationCoordinate2D
    ) -> Double {
        CLLocation(latitude: from.latitude, longitude: from.longitude)
            .distance(from: CLLocation(latitude: to.latitude, longitude: to.longitude))
    }
}

enum Formatters {
    static func relativeTime(_ date: Date?, now: Date = Date()) -> String {
        guard let date else { return "keine Daten" }
        let seconds = max(0, now.timeIntervalSince(date))
        let minutes = Int(seconds / 60)
        if minutes < 1 { return "gerade eben" }
        if minutes < 60 { return "vor \(minutes) Min." }
        if minutes < 24 * 60 { return "vor \(minutes / 60) Std." }
        return "vor \(minutes / (24 * 60)) T."
    }

    static func distance(_ meters: Double?) -> String {
        guard let meters else { return "–" }
        if meters < 1000 {
            return "\(Int(meters.rounded())) m"
        }
        return String(format: "%.1f km", locale: Locale(identifier: "de_DE"), meters / 1000)
    }

    static func battery(level: Int?, isCharging: Bool) -> String {
        guard let level else { return "–" }
        return isCharging ? "\(level) % · lädt" : "\(level) %"
    }

    static func shortRelativeTime(_ date: Date?, now: Date = Date()) -> String {
        guard let date else { return "–" }
        let minutes = Int(max(0, now.timeIntervalSince(date)) / 60)
        if minutes < 1 { return "<1 Min." }
        if minutes < 60 { return "\(minutes) Min." }
        if minutes < 24 * 60 { return "\(minutes / 60) Std." }
        return "\(minutes / (24 * 60)) T."
    }

    static func clock(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "de_DE")
        formatter.dateFormat = "HH:mm"
        return formatter.string(from: date)
    }
}

// MARK: - Deep links

enum DeepLink {
    static let scheme = "squadspot"
    static let host = "squad"

    static func url(for squadId: String) -> URL? {
        URL(string: "\(scheme)://\(host)/\(squadId)")
    }

    static func squadId(from url: URL) -> String? {
        guard url.scheme == scheme, url.host == host else { return nil }
        let components = url.pathComponents.filter { $0 != "/" && !$0.isEmpty }
        return components.first
    }
}
