import Foundation
import Supabase

/// Everything the directory loader needs, loaded with four PostgREST requests.
struct DirectoryData {
    let profile: UserProfile?
    let squads: [Squad]
    let users: [String: UserProfile]
    let locations: [String: LocationFix]
}

/// All Supabase access for SquadSpot. Tables, RPCs and row level security are
/// described in shared/supabase/SCHEMA.md. The directory is loaded with
/// PostgREST queries; SquadDirectory reloads on Realtime events.
final class SupabaseService {
    private let client: SupabaseClient

    init(client: SupabaseClient) {
        self.client = client
    }

    // MARK: - Directory and one-shot reads

    func fetchUser(uid: String) async throws -> UserProfile? {
        let row: ProfileRow? = try await client
            .from("profiles")
            .select()
            .eq("id", value: uid)
            .maybeSingle()
            .execute()
            .value
        return row.map(Self.mapUser)
    }

    func fetchSquad(squadId: String) async throws -> Squad? {
        let row: SquadRow? = try await client
            .from("squads")
            .select()
            .eq("id", value: squadId)
            .maybeSingle()
            .execute()
            .value
        return row.map(Self.mapSquad)
    }

    func fetchMembers(squad: Squad) async -> [MemberSnapshot] {
        guard !squad.memberUids.isEmpty else { return [] }
        let userRows: [ProfileRow] = (try? await fetchSquadMemberRows()) ?? []
        let locationRows: [LocationRow] = (try? await fetchLocationRows(uids: squad.memberUids)) ?? []

        var users: [String: UserProfile] = [:]
        for row in userRows {
            let user = Self.mapUser(row)
            users[user.uid] = user
        }
        var locations: [String: LocationFix] = [:]
        for row in locationRows {
            let location = Self.mapLocation(row)
            locations[location.uid] = location
        }

        return squad.memberUids.compactMap { memberUid in
            guard let user = users[memberUid] else { return nil }
            return MemberStatusResolver.snapshot(user: user, location: locations[memberUid])
        }
    }

    /// Loads own profile, squads, member profiles and visible locations.
    /// Row level security returns only rows the signed-in user may see.
    func loadDirectory(uid: String) async throws -> DirectoryData {
        guard let profile = try await fetchUser(uid: uid) else {
            return DirectoryData(profile: nil, squads: [], users: [:], locations: [:])
        }

        let activeIds = profile.activeSquadIds
        guard !activeIds.isEmpty else {
            return DirectoryData(
                profile: profile,
                squads: [],
                users: [profile.uid: profile],
                locations: [:]
            )
        }

        let squadRows: [SquadRow] = try await fetchSquadRows(ids: activeIds)
        let squads = squadRows.map(Self.mapSquad)
        let memberUids = Array(Set(squads.flatMap { $0.memberUids })).sorted()

        var users: [String: UserProfile] = [profile.uid: profile]
        var locations: [String: LocationFix] = [:]

        if !memberUids.isEmpty {
            let profileRows: [ProfileRow] = try await fetchSquadMemberRows()
            for row in profileRows {
                let user = Self.mapUser(row)
                // The RPC omits email and active_squad_ids; keep the complete
                // own profile that was loaded directly above.
                if user.uid != profile.uid {
                    users[user.uid] = user
                }
            }
            let locationRows: [LocationRow] = try await fetchLocationRows(uids: memberUids)
            for row in locationRows {
                let location = Self.mapLocation(row)
                locations[location.uid] = location
            }
        }

        return DirectoryData(
            profile: users[profile.uid] ?? profile,
            squads: squads,
            users: users,
            locations: locations
        )
    }

    /// Profiles are readable only by their owner. Squad-mates (public fields
    /// only, never email or active_squad_ids) come from this RPC.
    private func fetchSquadMemberRows() async throws -> [ProfileRow] {
        try await client
            .rpc("get_squad_members")
            .execute()
            .value
    }

    private func fetchSquadRows(ids: [String]) async throws -> [SquadRow] {
        try await client
            .from("squads")
            .select()
            .in("id", values: ids)
            .execute()
            .value
    }

    private func fetchLocationRows(uids: [String]) async throws -> [LocationRow] {
        try await client
            .from("locations")
            .select()
            .in("uid", values: uids)
            .execute()
            .value
    }

    // MARK: - Profile

    func updateSharingMode(uid: String, mode: SharingMode, pausedUntil: Date?) async throws {
        if mode == .timed && pausedUntil == nil {
            throw AppError.invalidData("Für den Timer ist ein Endzeitpunkt nötig.")
        }
        let payload = SharingUpdate(
            sharing_mode: mode.rawValue,
            sharing_paused_until: mode == .timed ? SupabaseTimestamp.string(pausedUntil) : nil
        )
        try await client
            .from("profiles")
            .update(payload)
            .eq("id", value: uid)
            .execute()
    }

    func setSharingPrecision(uid: String, precision: SharingPrecision) async throws {
        let payload = PrecisionUpdate(sharing_precision: precision.rawValue)
        try await client
            .from("profiles")
            .update(payload)
            .eq("id", value: uid)
            .execute()
    }

    // MARK: - Squads

    func createSquad(name: String, uid: String) async throws -> Squad {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (1...60).contains(trimmed.count) else {
            throw AppError.invalidData("Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.")
        }
        let row: SquadRow = try await client
            .rpc("create_squad", params: CreateSquadParams(p_name: trimmed))
            .execute()
            .value
        return Self.mapSquad(row)
    }

    func joinSquad(rawCode: String, uid: String) async throws -> Squad {
        let code = InviteCode.normalize(rawCode)
        guard InviteCode.isValid(code) else {
            throw AppError.invalidData("Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).")
        }
        let row: SquadRow = try await client
            .rpc("join_squad", params: JoinSquadParams(p_code: code))
            .execute()
            .value
        return Self.mapSquad(row)
    }

    func leaveSquad(squadId: String, uid: String) async throws {
        try await client
            .rpc("leave_squad", params: LeaveSquadParams(p_squad_id: squadId))
            .execute()
    }

    // MARK: - Locations

    /// Publishes the own location through the `publish_location` RPC. Returns
    /// false when the server removed the row because sharing is paused, a
    /// timer is running or the user has no squad.
    func publishLocation(uid: String, fix: LocationFix) async throws -> Bool {
        let params = PublishLocationParams(
            p_lat: fix.lat,
            p_lng: fix.lng,
            p_accuracy_meters: fix.accuracyMeters,
            p_speed_mps: fix.speedMps,
            p_heading: fix.heading,
            p_battery_level: Double(fix.batteryLevel),
            p_is_charging: fix.isCharging
        )
        let rows: [LocationRow] = try await client
            .rpc("publish_location", params: params)
            .execute()
            .value
        return !rows.isEmpty
    }

    /// Deletes the own location row. Row level security allows only the own row.
    func deleteLocation(uid: String) async throws {
        try await client
            .from("locations")
            .delete()
            .eq("uid", value: uid)
            .execute()
    }

    // MARK: - Account

    /// Deletes memberships, location, profile and auth user in one RPC. The
    /// caller must verify the password first (see AuthService.deleteAccount).
    func deleteAccount() async throws {
        try await client.rpc("delete_my_account").execute()
    }

    // MARK: - Mapping

    private static func mapUser(_ row: ProfileRow) -> UserProfile {
        let uid = row.id.lowercased()
        let trimmedName = row.display_name.trimmingCharacters(in: .whitespacesAndNewlines)
        let name = trimmedName.isEmpty ? "Unbekannt" : trimmedName
        let serverInitials = (row.initials ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let initials = serverInitials.isEmpty
            ? ProfileNames.initials(from: name)
            : String(serverInitials.prefix(LiveConfig.maxInitialsLength))

        return UserProfile(
            uid: uid,
            displayName: name,
            initials: initials,
            email: row.email ?? "",
            sharingMode: SharingMode(rawValue: row.sharing_mode ?? "live") ?? .live,
            sharingPrecision: SharingPrecision(rawValue: row.sharing_precision ?? "precise") ?? .precise,
            sharingPausedUntil: SupabaseTimestamp.date(row.sharing_paused_until),
            activeSquadIds: row.active_squad_ids ?? [],
            createdAt: SupabaseTimestamp.date(row.created_at) ?? Date(timeIntervalSince1970: 0),
            updatedAt: SupabaseTimestamp.date(row.updated_at) ?? Date()
        )
    }

    private static func mapSquad(_ row: SquadRow) -> Squad {
        let squadId = row.id.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        return Squad(
            squadId: squadId,
            name: row.name,
            inviteCode: squadId,
            ownerUid: row.owner_uid.lowercased(),
            memberUids: row.member_uids.map { $0.lowercased() },
            createdAt: SupabaseTimestamp.date(row.created_at) ?? Date(timeIntervalSince1970: 0)
        )
    }

    private static func mapLocation(_ row: LocationRow) -> LocationFix {
        let battery = Int(min(100, max(0, (row.battery_level ?? 0).rounded())))
        return LocationFix(
            uid: row.uid.lowercased(),
            lat: row.lat,
            lng: row.lng,
            accuracyMeters: row.accuracy_meters ?? 0,
            speedMps: row.speed_mps,
            heading: row.heading,
            batteryLevel: battery,
            isCharging: row.is_charging ?? false,
            precision: SharingPrecision(rawValue: row.precision ?? "precise") ?? .precise,
            sharingMode: SharingMode(rawValue: row.sharing_mode ?? "live") ?? .live,
            updatedAt: SupabaseTimestamp.date(row.updated_at) ?? Date(),
            expiresAt: SupabaseTimestamp.date(row.expires_at) ?? Date(timeIntervalSince1970: 0),
            squadIds: row.squad_ids ?? []
        )
    }
}

// MARK: - Row and parameter types (PostgREST JSON uses snake_case)

private struct ProfileRow: Decodable {
    let id: String
    let display_name: String
    let initials: String?
    let email: String?
    let sharing_mode: String?
    let sharing_precision: String?
    let sharing_paused_until: String?
    let active_squad_ids: [String]?
    let created_at: String?
    let updated_at: String?
}

private struct SquadRow: Decodable {
    let id: String
    let name: String
    let owner_uid: String
    let member_uids: [String]
    let created_at: String?
}

private struct LocationRow: Decodable {
    let uid: String
    let lat: Double
    let lng: Double
    let accuracy_meters: Double?
    let speed_mps: Double?
    let heading: Double?
    let battery_level: Double?
    let is_charging: Bool?
    let precision: String?
    let sharing_mode: String?
    let updated_at: String?
    let expires_at: String?
    let squad_ids: [String]?
}

private struct SharingUpdate: Encodable {
    let sharing_mode: String
    let sharing_paused_until: String?

    enum CodingKeys: String, CodingKey {
        case sharing_mode
        case sharing_paused_until
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(sharing_mode, forKey: .sharing_mode)
        if let sharing_paused_until {
            try container.encode(sharing_paused_until, forKey: .sharing_paused_until)
        } else {
            // Send an explicit NULL so "timed" -> "live" clears the timer and
            // satisfies the profiles_pause_consistency constraint.
            try container.encodeNil(forKey: .sharing_paused_until)
        }
    }
}

private struct PrecisionUpdate: Encodable {
    let sharing_precision: String
}

private struct CreateSquadParams: Encodable {
    let p_name: String
}

private struct JoinSquadParams: Encodable {
    let p_code: String
}

private struct LeaveSquadParams: Encodable {
    let p_squad_id: String
}

private struct PublishLocationParams: Encodable {
    let p_lat: Double
    let p_lng: Double
    let p_accuracy_meters: Double
    let p_speed_mps: Double?
    let p_heading: Double?
    let p_battery_level: Double
    let p_is_charging: Bool

    enum CodingKeys: String, CodingKey {
        case p_lat
        case p_lng
        case p_accuracy_meters
        case p_speed_mps
        case p_heading
        case p_battery_level
        case p_is_charging
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(p_lat, forKey: .p_lat)
        try container.encode(p_lng, forKey: .p_lng)
        try container.encode(p_accuracy_meters, forKey: .p_accuracy_meters)
        if let p_speed_mps {
            try container.encode(p_speed_mps, forKey: .p_speed_mps)
        } else {
            try container.encodeNil(forKey: .p_speed_mps)
        }
        if let p_heading {
            try container.encode(p_heading, forKey: .p_heading)
        } else {
            try container.encodeNil(forKey: .p_heading)
        }
        try container.encode(p_battery_level, forKey: .p_battery_level)
        try container.encode(p_is_charging, forKey: .p_is_charging)
    }
}

// MARK: - Timestamps

/// Parses PostgREST timestamptz strings (ISO-8601 with offset and 3–6
/// fractional digits) and formats dates for RPC/update payloads.
private enum SupabaseTimestamp {
    static func date(_ raw: String?) -> Date? {
        guard let raw, !raw.isEmpty else { return nil }

        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let parsed = iso.date(from: raw) { return parsed }
        iso.formatOptions = [.withInternetDateTime]
        if let parsed = iso.date(from: raw) { return parsed }

        let formats = [
            "yyyy-MM-dd'T'HH:mm:ss.SSSSSSXXXXX",
            "yyyy-MM-dd'T'HH:mm:ss.SSSXXXXX",
            "yyyy-MM-dd'T'HH:mm:ssXXXXX",
            "yyyy-MM-dd'T'HH:mm:ss.SSSSSS",
            "yyyy-MM-dd'T'HH:mm:ss.SSS",
            "yyyy-MM-dd'T'HH:mm:ss",
        ]
        for format in formats {
            let formatter = DateFormatter()
            formatter.locale = Locale(identifier: "en_US_POSIX")
            formatter.timeZone = TimeZone(secondsFromGMT: 0)
            formatter.dateFormat = format
            if let parsed = formatter.date(from: raw) { return parsed }
        }
        return nil
    }

    static func string(_ date: Date?) -> String? {
        guard let date else { return nil }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return iso.string(from: date)
    }
}
