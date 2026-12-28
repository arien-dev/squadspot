import FirebaseAuth
import Foundation

/// Wraps FirebaseAuth with async/await and coordinates account deletion.
/// Registration and deletion are kept consistent with the Firestore rules.
final class AuthService {
    private let firestore: FirestoreService
    private let sharedStore: SharedStore

    init(firestore: FirestoreService, sharedStore: SharedStore) {
        self.firestore = firestore
        self.sharedStore = sharedStore
    }

    var currentUid: String? {
        Auth.auth().currentUser?.uid
    }

    // MARK: - Auth state

    static func observeAuthState(_ handler: @escaping (String?) -> Void) -> AuthStateDidChangeListenerHandle {
        Auth.auth().addStateDidChangeListener { _, user in
            handler(user?.uid)
        }
    }

    static func removeAuthStateListener(_ handle: AuthStateDidChangeListenerHandle) {
        Auth.auth().removeStateDidChangeListener(handle)
    }

    // MARK: - E-mail / password

    func signIn(email: String, password: String) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            Auth.auth().signIn(withEmail: email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(), password: password) { result, error in
                if let error {
                    continuation.resume(throwing: error)
                } else if result != nil {
                    continuation.resume(returning: ())
                } else {
                    continuation.resume(throwing: AppError.unknown)
                }
            }
        }
    }

    func register(displayName: String, email: String, password: String) async throws {
        let name = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (2...60).contains(name.count) else {
            throw AppError.invalidData("Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.")
        }
        guard password.count >= 8 else {
            throw AppError.invalidData("Das Passwort braucht mindestens 8 Zeichen.")
        }

        let result: AuthDataResult = try await withCheckedThrowingContinuation { continuation in
            Auth.auth().createUser(withEmail: email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(), password: password) { result, error in
                if let error {
                    continuation.resume(throwing: error)
                } else if let result {
                    continuation.resume(returning: result)
                } else {
                    continuation.resume(throwing: AppError.unknown)
                }
            }
        }

        let user = result.user
        let profileEmail = user.email ?? email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        do {
            try await firestore.createUserProfile(uid: user.uid, displayName: name, email: profileEmail)
        } catch {
            // Do not leave a half-created Auth account without a profile.
            try? await deleteCurrentUser()
            throw error
        }
    }

    func sendPasswordReset(email: String) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            Auth.auth().sendPasswordReset(withEmail: email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()) { error in
                if let error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: ())
                }
            }
        }
    }

    func signOut() {
        if let uid = currentUid, let token = sharedStore.fcmToken {
            Task { try? await firestore.removeFCMToken(uid: uid, token: token) }
        }
        sharedStore.fcmToken = nil
        try? Auth.auth().signOut()
    }

    // MARK: - Push token

    func syncFCMToken(_ token: String) async {
        guard let uid = currentUid else { return }
        let previous = sharedStore.fcmToken
        do {
            try await firestore.syncFCMToken(uid: uid, token: token, previousToken: previous)
            sharedStore.fcmToken = token
        } catch {
            // Token sync is retried on the next app start or token refresh.
        }
    }

    // MARK: - Account deletion

    func deleteAccount(password: String) async throws {
        guard !password.isEmpty else {
            throw AppError.invalidData("Bitte gib dein Passwort ein.")
        }
        guard let user = Auth.auth().currentUser else { throw AppError.notAuthenticated }
        let uid = user.uid
        let email = user.email ?? ""

        // Re-authenticate first so the final Auth deletion is unlikely to fail
        // after the Firestore cleanup.
        let credential = EmailAuthProvider.credential(withEmail: email, password: password)
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            user.reauthenticate(with: credential) { _, error in
                if let error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: ())
                }
            }
        }

        try await firestore.leaveAllSquads(uid: uid)
        try await firestore.clearTokensAndSquads(uid: uid)
        try? await firestore.deleteLocation(uid: uid)
        try await firestore.deleteUserProfile(uid: uid)
        try await deleteCurrentUser()
        sharedStore.clearUserData()
    }

    private func deleteCurrentUser() async throws {
        guard let user = Auth.auth().currentUser else { return }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            user.delete { error in
                if let error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: ())
                }
            }
        }
    }
}
