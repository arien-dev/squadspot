import FirebaseFirestore
import Foundation

/// All Firestore access for SquadSpot. The collection names, field names and
/// timestamp semantics match shared/firestore/SCHEMA.md and the Android client.
final class FirestoreService {
    private let db = Firestore.firestore()

    private var users: CollectionReference { db.collection("users") }
    private var squads: CollectionReference { db.collection("squads") }
    private var locations: CollectionReference { db.collection("locations") }

    // MARK: - Snapshot listeners

    func observeUser(
        uid: String,
        onChange: @escaping (Result<UserProfile?, Error>) -> Void
    ) -> ListenerRegistration {
        users.document(uid).addSnapshotListener { snapshot, error in
            if let error {
                onChange(.failure(error))
            } else {
                onChange(.success(snapshot.flatMap { Self.mapUser($0) }))
            }
        }
    }

    func observeSquad(
        squadId: String,
        onChange: @escaping (Result<Squad?, Error>) -> Void
    ) -> ListenerRegistration {
        squads.document(squadId).addSnapshotListener { snapshot, error in
            if let error {
                onChange(.failure(error))
            } else {
                onChange(.success(snapshot.flatMap { Self.mapSquad($0) }))
            }
        }
    }

    func observeLocation(
        uid: String,
        onChange: @escaping (Result<LocationFix?, Error>) -> Void
    ) -> ListenerRegistration {
        locations.document(uid).addSnapshotListener { snapshot, error in
            if let error {
                // Rules hide a member's location while paused. Callers treat
                // failures as "no location visible" (paused or stale).
                onChange(.failure(error))
            } else {
                onChange(.success(snapshot.flatMap { Self.mapLocation($0) }))
            }
        }
    }

    // MARK: - One-shot reads

    func fetchUser(uid: String) async throws -> UserProfile? {
        let snapshot = try await getDocument(users.document(uid))
        return Self.mapUser(snapshot)
    }

    func fetchSquad(squadId: String) async throws -> Squad? {
        let snapshot = try await getDocument(squads.document(squadId))
        return Self.mapSquad(snapshot)
    }

    func fetchLocation(uid: String) async throws -> LocationFix? {
        let snapshot = try await getDocument(locations.document(uid))
        return Self.mapLocation(snapshot)
    }

    func fetchMembers(squad: Squad) async -> [MemberSnapshot] {
        var members: [MemberSnapshot] = []
        for uid in squad.memberUids {
            guard let user = try? await fetchUser(uid: uid), let user else { continue }
            let location = try? await fetchLocation(uid: uid)
            members.append(MemberStatusResolver.snapshot(user: user, location: location ?? nil))
        }
        return members
    }

    // MARK: - Profile lifecycle

    func createUserProfile(uid: String, displayName: String, email: String) async throws {
        let data: [String: Any] = [
            "uid": uid,
            "displayName": displayName,
            "initials": ProfileNames.initials(from: displayName),
            "email": email,
            "fcmTokens": [String](),
            "sharingMode": SharingMode.live.rawValue,
            "sharingPrecision": SharingPrecision.precise.rawValue,
            "sharingPausedUntil": NSNull(),
            "activeSquadIds": [String](),
            "createdAt": FieldValue.serverTimestamp(),
            "updatedAt": FieldValue.serverTimestamp(),
        ]
        try await setData(data, forDocument: users.document(uid))
    }

    func updateSharingMode(uid: String, mode: SharingMode, pausedUntil: Date?) async throws {
        if mode == .timed && pausedUntil == nil {
            throw AppError.invalidData("Für den Timer ist ein Endzeitpunkt nötig.")
        }
        let pausedValue: Any = (mode == .timed ? pausedUntil : nil) ?? NSNull()
        let data: [String: Any] = [
            "sharingMode": mode.rawValue,
            "sharingPausedUntil": pausedValue is NSNull ? NSNull() : pausedUntil!,
            "updatedAt": FieldValue.serverTimestamp(),
        ]
        try await updateData(data, forDocument: users.document(uid))
    }

    func setSharingPrecision(uid: String, precision: SharingPrecision) async throws {
        try await updateData(
            [
                "sharingPrecision": precision.rawValue,
                "updatedAt": FieldValue.serverTimestamp(),
            ],
            forDocument: users.document(uid)
        )
    }

    func syncFCMToken(uid: String, token: String, previousToken: String?) async throws {
        guard let profile = try await fetchUser(uid: uid) else { return }
        var tokens = profile.fcmTokens.filter { $0 != token && $0 != previousToken }
        tokens.append(token)
        if tokens.count > LiveConfig.maxFCMTokens {
            tokens = Array(tokens.suffix(LiveConfig.maxFCMTokens))
        }
        if tokens != profile.fcmTokens {
            try await updateData(
                ["fcmTokens": tokens, "updatedAt": FieldValue.serverTimestamp()],
                forDocument: users.document(uid)
            )
        }
    }

    func removeFCMToken(uid: String, token: String) async throws {
        guard let profile = try await fetchUser(uid: uid), profile.fcmTokens.contains(token) else { return }
        try await updateData(
            [
                "fcmTokens": profile.fcmTokens.filter { $0 != token },
                "updatedAt": FieldValue.serverTimestamp(),
            ],
            forDocument: users.document(uid)
        )
    }

    func clearTokensAndSquads(uid: String) async throws {
        try await updateData(
            [
                "activeSquadIds": [String](),
                "fcmTokens": [String](),
                "updatedAt": FieldValue.serverTimestamp(),
            ],
            forDocument: users.document(uid)
        )
    }

    // MARK: - Squads

    func createSquad(name: String, uid: String) async throws -> Squad {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (1...60).contains(trimmed.count) else {
            throw AppError.invalidData("Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.")
        }
        guard let profile = try await fetchUser(uid: uid) else { throw AppError.profileMissing }
        guard profile.activeSquadIds.count < LiveConfig.maxSquadsPerUser else {
            throw AppError.invalidData("Du bist bereits in zu vielen Squads.")
        }

        var lastError: Error?
        for _ in 0..<6 {
            let code = InviteCode.generate()
            let now = Date()
            let batch = db.batch()
            batch.setData(
                [
                    "squadId": code,
                    "name": trimmed,
                    "inviteCode": code,
                    "ownerUid": uid,
                    "memberUids": [uid],
                    "createdAt": FieldValue.serverTimestamp(),
                ],
                forDocument: squads.document(code)
            )
            batch.updateData(
                [
                    "activeSquadIds": FieldValue.arrayUnion([code]),
                    "updatedAt": FieldValue.serverTimestamp(),
                ],
                forDocument: users.document(uid)
            )
            do {
                try await commit(batch)
                return Squad(
                    squadId: code,
                    name: trimmed,
                    inviteCode: code,
                    ownerUid: uid,
                    memberUids: [uid],
                    createdAt: now
                )
            } catch {
                // A code collision is rejected by the create-only rule.
                lastError = error
                try? await Task.sleep(nanoseconds: 120_000_000)
            }
        }
        throw lastError ?? AppError.unknown
    }

    func joinSquad(rawCode: String, uid: String) async throws -> Squad {
        let code = InviteCode.normalize(rawCode)
        guard InviteCode.isValid(code) else {
            throw AppError.invalidData("Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).")
        }
        guard let squad = try await fetchSquad(squadId: code) else { throw AppError.squadNotFound }
        guard let profile = try await fetchUser(uid: uid) else { throw AppError.profileMissing }
        guard profile.activeSquadIds.count < LiveConfig.maxSquadsPerUser || profile.activeSquadIds.contains(code) else {
            throw AppError.invalidData("Du bist bereits in zu vielen Squads.")
        }

        let alreadyMember = squad.memberUids.contains(uid)
        let alreadyActive = profile.activeSquadIds.contains(code)
        if alreadyMember && alreadyActive { return squad }

        let batch = db.batch()
        if !alreadyMember {
            batch.updateData(
                ["memberUids": FieldValue.arrayUnion([uid])],
                forDocument: squads.document(code)
            )
        }
        if !alreadyActive {
            batch.updateData(
                [
                    "activeSquadIds": FieldValue.arrayUnion([code]),
                    "updatedAt": FieldValue.serverTimestamp(),
                ],
                forDocument: users.document(uid)
            )
        }
        try await commit(batch)
        return squad
    }

    func leaveSquad(squadId: String, uid: String) async throws {
        let profile = try await fetchUser(uid: uid)
        let squad = try? await fetchSquad(squadId: squadId)

        let batch = db.batch()
        var hasWrites = false

        if let squad, squad.memberUids.contains(uid) {
            let remaining = squad.memberUids.filter { $0 != uid }
            if remaining.isEmpty {
                if squad.ownerUid == uid {
                    batch.deleteDocument(squads.document(squadId))
                    hasWrites = true
                }
            } else if squad.ownerUid == uid {
                let newOwner = remaining.sorted().first ?? remaining[0]
                batch.updateData(
                    ["memberUids": remaining, "ownerUid": newOwner],
                    forDocument: squads.document(squadId)
                )
                hasWrites = true
            } else {
                batch.updateData(
                    ["memberUids": FieldValue.arrayRemove([uid])],
                    forDocument: squads.document(squadId)
                )
                hasWrites = true
            }
        }

        if let profile, profile.activeSquadIds.contains(squadId) {
            batch.updateData(
                [
                    "activeSquadIds": FieldValue.arrayRemove([squadId]),
                    "updatedAt": FieldValue.serverTimestamp(),
                ],
                forDocument: users.document(uid)
            )
            hasWrites = true
        }

        if hasWrites {
            try await commit(batch)
        }
    }

    func leaveAllSquads(uid: String) async throws {
        for _ in 0..<40 {
            guard let profile = try await fetchUser(uid: uid) else { return }
            guard let squadId = profile.activeSquadIds.first else { return }
            try await leaveSquad(squadId: squadId, uid: uid)
        }
        if let profile = try await fetchUser(uid: uid), !profile.activeSquadIds.isEmpty {
            try await updateData(
                [
                    "activeSquadIds": [String](),
                    "updatedAt": FieldValue.serverTimestamp(),
                ],
                forDocument: users.document(uid)
            )
        }
    }

    // MARK: - Locations

    func publishLocation(uid: String, fix: LocationFix) async throws {
        let data: [String: Any] = [
            "uid": fix.uid,
            "lat": fix.lat,
            "lng": fix.lng,
            "accuracyMeters": fix.accuracyMeters,
            "speedMps": fix.speedMps ?? NSNull(),
            "heading": fix.heading ?? NSNull(),
            "batteryLevel": fix.batteryLevel,
            "isCharging": fix.isCharging,
            "precision": fix.precision.rawValue,
            "sharingMode": fix.sharingMode.rawValue,
            "updatedAt": FieldValue.serverTimestamp(),
            "expiresAt": Timestamp(date: fix.expiresAt),
            "squadIds": fix.squadIds,
        ]
        try await setData(data, forDocument: locations.document(uid))
    }

    func deleteLocation(uid: String) async throws {
        try await deleteDocument(locations.document(uid))
    }

    func deleteUserProfile(uid: String) async throws {
        try await deleteDocument(users.document(uid))
    }

    // MARK: - Firestore wrappers

    private func getDocument(_ reference: DocumentReference) async throws -> DocumentSnapshot {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<DocumentSnapshot, Error>) in
            reference.getDocument { snapshot, error in
                if let error {
                    continuation.resume(throwing: error)
                } else if let snapshot {
                    continuation.resume(returning: snapshot)
                } else {
                    continuation.resume(throwing: AppError.unknown)
                }
            }
        }
    }

    private func setData(_ data: [String: Any], forDocument reference: DocumentReference) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            reference.setData(data) { error in
                if let error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: ())
                }
            }
        }
    }

    private func updateData(_ data: [String: Any], forDocument reference: DocumentReference) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            reference.updateData(data) { error in
                if let error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: ())
                }
            }
        }
    }

    private func deleteDocument(_ reference: DocumentReference) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            reference.delete { error in
                if let error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: ())
                }
            }
        }
    }

    private func commit(_ batch: WriteBatch) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            batch.commit { error in
                if let error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: ())
                }
            }
        }
    }

    // MARK: - Mapping

    private static func mapUser(_ snapshot: DocumentSnapshot) -> UserProfile? {
        guard snapshot.exists, let data = snapshot.data() else { return nil }
        let displayName = (data["displayName"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let name = (displayName?.isEmpty == false ? displayName! : "Unbekannt")
        return UserProfile(
            uid: data["uid"] as? String ?? snapshot.documentID,
            displayName: name,
            initials: (data["initials"] as? String).map { String($0.prefix(2)) } ?? ProfileNames.initials(from: name),
            email: data["email"] as? String ?? "",
            fcmTokens: data["fcmTokens"] as? [String] ?? [],
            sharingMode: SharingMode(rawValue: data["sharingMode"] as? String ?? "live") ?? .live,
            sharingPrecision: SharingPrecision(rawValue: data["sharingPrecision"] as? String ?? "precise") ?? .precise,
            sharingPausedUntil: (data["sharingPausedUntil"] as? Timestamp)?.dateValue(),
            activeSquadIds: data["activeSquadIds"] as? [String] ?? [],
            createdAt: (data["createdAt"] as? Timestamp)?.dateValue() ?? Date(timeIntervalSince1970: 0),
            updatedAt: (data["updatedAt"] as? Timestamp)?.dateValue() ?? Date()
        )
    }

    private static func mapSquad(_ snapshot: DocumentSnapshot) -> Squad? {
        guard snapshot.exists, let data = snapshot.data() else { return nil }
        let documentId = snapshot.documentID
        return Squad(
            squadId: data["squadId"] as? String ?? documentId,
            name: data["name"] as? String ?? "",
            inviteCode: data["inviteCode"] as? String ?? documentId,
            ownerUid: data["ownerUid"] as? String ?? "",
            memberUids: data["memberUids"] as? [String] ?? [],
            createdAt: (data["createdAt"] as? Timestamp)?.dateValue() ?? Date(timeIntervalSince1970: 0)
        )
    }

    private static func mapLocation(_ snapshot: DocumentSnapshot) -> LocationFix? {
        guard snapshot.exists, let data = snapshot.data() else { return nil }
        let speed = (data["speedMps"] as? NSNumber)?.doubleValue
        let heading = (data["heading"] as? NSNumber)?.doubleValue
        return LocationFix(
            uid: data["uid"] as? String ?? snapshot.documentID,
            lat: (data["lat"] as? NSNumber)?.doubleValue ?? 0,
            lng: (data["lng"] as? NSNumber)?.doubleValue ?? 0,
            accuracyMeters: (data["accuracyMeters"] as? NSNumber)?.doubleValue ?? 0,
            speedMps: speed,
            heading: heading,
            batteryLevel: min(100, max(0, (data["batteryLevel"] as? NSNumber)?.intValue ?? 0)),
            isCharging: data["isCharging"] as? Bool ?? false,
            precision: SharingPrecision(rawValue: data["precision"] as? String ?? "precise") ?? .precise,
            sharingMode: SharingMode(rawValue: data["sharingMode"] as? String ?? "live") ?? .live,
            updatedAt: (data["updatedAt"] as? Timestamp)?.dateValue() ?? Date(),
            expiresAt: (data["expiresAt"] as? Timestamp)?.dateValue() ?? Date(timeIntervalSince1970: 0),
            squadIds: data["squadIds"] as? [String] ?? []
        )
    }
}
