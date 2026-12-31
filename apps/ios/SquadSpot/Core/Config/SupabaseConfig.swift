import Foundation

/// Supabase project configuration for the iOS app.
///
/// The checked-in values are placeholders so the project builds without any
/// local configuration. CI replaces the two placeholders from the repository
/// variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Publishable key
/// `sb_publishable_…`, or the legacy anon public key `eyJ…`) before generating
/// the Xcode project (see docs/SUPABASE_SETUP.md). Never check in real secrets.
enum SupabaseConfig {
    static let urlString = "https://YOUR-PROJECT.supabase.co"
    static let anonKey = "YOUR_SUPABASE_ANON_KEY"

    static var isConfigured: Bool {
        urlString.hasPrefix("https://")
            && !urlString.contains("YOUR-PROJECT")
            && !anonKey.isEmpty
            && anonKey != "YOUR_SUPABASE_ANON_KEY"
    }

    static var url: URL {
        URL(string: urlString) ?? URL(string: "https://YOUR-PROJECT.supabase.co")!
    }
}
