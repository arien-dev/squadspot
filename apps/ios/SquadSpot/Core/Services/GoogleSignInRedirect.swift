import Foundation

/// Redirect target for the Google OAuth flow (Supabase PKCE + ASWebAuthenticationSession).
/// The custom scheme `squadspot` is registered in Info.plist, so the web session returns
/// straight to the app. Add `squadspot://login-callback` to the Supabase Redirect URLs.
enum GoogleSignInRedirect {
    static let url = URL(string: "squadspot://login-callback")!
}
