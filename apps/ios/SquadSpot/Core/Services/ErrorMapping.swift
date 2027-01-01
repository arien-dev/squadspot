import Foundation
import Supabase

enum AppError: LocalizedError {
    case notAuthenticated
    case profileMissing
    case invalidData(String)
    case squadNotFound
    case unknown

    var errorDescription: String? {
        switch self {
        case .notAuthenticated:
            return "Du bist nicht angemeldet."
        case .profileMissing:
            return "Dein Profil konnte nicht geladen werden."
        case .invalidData(let message):
            return message
        case .squadNotFound:
            return "Kein Squad mit diesem Code gefunden."
        case .unknown:
            return "Etwas ist schiefgelaufen. Bitte versuche es erneut."
        }
    }
}

extension Error {
    /// Maps Supabase, network and validation errors to short German messages.
    var userMessage: String {
        if let appError = self as? AppError {
            return appError.errorDescription ?? "Etwas ist schiefgelaufen. Bitte versuche es erneut."
        }

        if let authError = self as? AuthError {
            return SupabaseErrorMessages.auth(authError)
        }

        if let postgrest = self as? PostgrestError {
            return SupabaseErrorMessages.postgrest(postgrest)
        }

        let nsError = self as NSError
        if nsError.domain == NSURLErrorDomain || self is URLError {
            return "Keine Netzwerkverbindung. Bitte versuche es erneut."
        }

        return "Etwas ist schiefgelaufen. Bitte versuche es erneut."
    }
}

private enum SupabaseErrorMessages {
    /// German messages raised by the SQL RPCs; shown to the user as-is.
    static let rpcMessages: Set<String> = [
        "Du bist nicht angemeldet.",
        "Dein Profil konnte nicht geladen werden.",
        "Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.",
        "Du bist bereits in zu vielen Squads.",
        "Squad konnte nicht erstellt werden.",
        "Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).",
        "Kein Squad mit diesem Code gefunden.",
        "Dieser Squad ist voll.",
        "Keine Berechtigung für diesen Squad.",
        "Ungültige Standortdaten.",
        "Teilen ist pausiert. Setze das Teilen zuerst in der App fort.",
        "Du bist noch in keinem Squad.",
    ]

    static func auth(_ error: AuthError) -> String {
        if case .api(_, _, _, let response) = error, response.statusCode == 429 {
            return "Zu viele Versuche. Bitte warte einen Moment."
        }

        switch error.errorCode.rawValue {
        case "invalid_credentials":
            return "E-Mail oder Passwort ist falsch."
        case "user_already_exists", "email_exists":
            return "Diese E-Mail-Adresse wird bereits verwendet."
        case "weak_password":
            return "Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen."
        case "over_request_rate_limit", "over_email_send_rate_limit":
            return "Zu viele Versuche. Bitte warte einen Moment."
        case "email_address_invalid", "validation_failed":
            return "Die E-Mail-Adresse ist ungültig."
        case "email_not_confirmed":
            return "Bitte bestätige zuerst deine E-Mail-Adresse."
        case "signup_disabled":
            return "Die Registrierung ist in Supabase nicht aktiviert."
        case "user_banned":
            return "Dieses Konto wurde gesperrt."
        case "provider_disabled":
            return "Google-Anmeldung ist in Supabase nicht aktiviert. Aktiviere sie unter Authentication → Sign In / Providers → Google."
        case "oauth_flow_failed", "bad_oauth_state", "bad_oauth_callback":
            return "Google-Anmeldung fehlgeschlagen. Prüfe die Redirect-URL squadspot://login-callback in Supabase."
        case "session_not_found", "session_expired", "refresh_token_not_found",
             "refresh_token_already_used", "no_authorization", "bad_jwt":
            return "Bitte melde dich erneut an."
        default:
            return "Etwas ist schiefgelaufen. Bitte versuche es erneut."
        }
    }

    static func postgrest(_ error: PostgrestError) -> String {
        let message = error.message
        if rpcMessages.contains(message) {
            return message
        }

        let code = error.code ?? ""
        if code == "42501" || message.localizedCaseInsensitiveContains("permission denied") {
            return "Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code."
        }
        if code == "PGRST301" || message.localizedCaseInsensitiveContains("JWT expired") {
            return "Bitte melde dich erneut an."
        }
        if code == "PGRST116" {
            return "Der Eintrag wurde nicht gefunden."
        }
        return "Etwas ist schiefgelaufen. Bitte versuche es erneut."
    }
}
