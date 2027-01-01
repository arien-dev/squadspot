import AuthenticationServices
import Foundation
import Supabase

/// Wraps Supabase Auth (email/password) and coordinates account deletion.
/// The profile row is created automatically by an `auth.users` trigger on
/// sign-up, so registration never writes a profile itself.
final class AuthService {
    static let notConfiguredMessage = "Die App ist noch nicht mit Supabase verbunden. Trage SUPABASE_URL und SUPABASE_ANON_KEY in SupabaseConfig.swift ein."

    private let client: SupabaseClient
    private let sharedStore: SharedStore

    init(client: SupabaseClient, sharedStore: SharedStore) {
        self.client = client
        self.sharedStore = sharedStore
    }

    var currentUid: String? {
        client.auth.currentSession?.user.id.uuidString.lowercased()
    }

    /// Emits the initial session and every sign-in / sign-out event.
    var authStateChanges: AsyncStream<(event: AuthChangeEvent, session: Session?)> {
        client.auth.authStateChanges
    }

    // MARK: - E-mail / password

    private func normalizedEmail(_ email: String) -> String {
        email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    }

    private func requireConfiguration() throws {
        guard SupabaseConfig.isConfigured else {
            throw AppError.invalidData(Self.notConfiguredMessage)
        }
    }

    func signIn(email: String, password: String) async throws {
        try requireConfiguration()
        _ = try await client.auth.signIn(email: normalizedEmail(email), password: password)
    }

    func register(displayName: String, email: String, password: String) async throws {
        try requireConfiguration()
        let name = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (2...60).contains(name.count) else {
            throw AppError.invalidData("Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.")
        }
        guard password.count >= 8 else {
            throw AppError.invalidData("Das Passwort braucht mindestens 8 Zeichen.")
        }

        let response = try await client.auth.signUp(
            email: normalizedEmail(email),
            password: password,
            data: ["display_name": .string(name)]
        )

        // Supabase may return a user without identities for an existing e-mail
        // address instead of an error (anti-enumeration behaviour).
        if let identities = response.user.identities, identities.isEmpty {
            throw AppError.invalidData("Diese E-Mail-Adresse wird bereits verwendet.")
        }
        guard response.session != nil else {
            throw AppError.invalidData("Konto erstellt. Bestätige die E-Mail-Adresse oder deaktiviere die E-Mail-Bestätigung in Supabase.")
        }
    }

    // MARK: - Google OAuth

    /// Signs in (or signs up) with Google through Supabase Auth. Supabase
    /// presents the provider page in an ASWebAuthenticationSession and returns
    /// to the custom scheme registered in Info.plist.
    func signInWithGoogle() async throws {
        try requireConfiguration()
        try await client.auth.signInWithOAuth(
            provider: .google,
            redirectTo: GoogleSignInRedirect.url,
            scopes: "email profile",
            configure: { session in
                session.prefersEphemeralWebBrowserSession = false
            }
        )
    }

    func sendPasswordReset(email: String) async throws {
        try requireConfiguration()
        // No redirect override: Supabase uses the configured Site URL, which
        // points to the web app hosting the "new password" form.
        try await client.auth.resetPasswordForEmail(normalizedEmail(email))
    }

    func signOut() async {
        // Best effort: hide the last location from squad-mates right away.
        if let uid = currentUid {
            try? await client.from("locations").delete().eq("uid", value: uid).execute()
        }
        try? await client.auth.signOut(scope: .local)
    }

    // MARK: - Account deletion

    func deleteAccount(password: String) async throws {
        guard !password.isEmpty else {
            throw AppError.invalidData("Bitte gib dein Passwort ein.")
        }
        guard let user = client.auth.currentUser else { throw AppError.notAuthenticated }
        let email = normalizedEmail(user.email ?? "")

        // Verify the password by signing in again before deleting anything.
        do {
            _ = try await client.auth.signIn(email: email, password: password)
        } catch let error as AuthError where error.errorCode == .invalidCredentials {
            throw AppError.invalidData("Das Passwort ist falsch.")
        }

        try await client.rpc("delete_my_account").execute()
        await signOut()
        sharedStore.clearUserData()
    }
}
