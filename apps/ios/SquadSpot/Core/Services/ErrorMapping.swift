import FirebaseAuth
import Foundation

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
    /// Maps Firebase and validation errors to short German messages.
    var userMessage: String {
        let nsError = self as NSError

        if nsError.domain == AuthErrorDomain,
           let code = AuthErrorCode(rawValue: nsError.code) {
            switch code {
            case .invalidEmail:
                return "Die E-Mail-Adresse ist ungültig."
            case .wrongPassword, .userNotFound:
                return "E-Mail oder Passwort ist falsch."
            case .emailAlreadyInUse:
                return "Diese E-Mail-Adresse wird bereits verwendet."
            case .weakPassword:
                return "Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen."
            case .tooManyRequests:
                return "Zu viele Versuche. Bitte warte einen Moment."
            case .networkError:
                return "Keine Netzwerkverbindung. Bitte versuche es erneut."
            case .requiresRecentLogin:
                return "Bitte melde dich erneut an, bevor du das Konto löschst."
            case .userDisabled:
                return "Dieses Konto wurde gesperrt."
            case .operationNotAllowed:
                return "E-Mail-Anmeldung ist für dieses Firebase-Projekt nicht aktiviert."
            default:
                break
            }
        }

        if nsError.domain == "FIRFirestoreErrorDomain" {
            switch nsError.code {
            case 7:
                return "Keine Berechtigung. Prüfe Squad-Mitgliedschaft, Invite-Code und Firestore-Regeln."
            case 14:
                return "Firestore ist gerade nicht erreichbar. Bitte versuche es erneut."
            case 16:
                return "Bitte melde dich erneut an."
            case 5:
                return "Der Eintrag wurde nicht gefunden."
            default:
                break
            }
        }

        return localizedDescription
    }
}
