package de.ariendev.squadspot.data.remote

import io.github.jan.supabase.auth.exception.AuthRestException
import io.github.jan.supabase.auth.exception.AuthSessionMissingException
import io.github.jan.supabase.exceptions.HttpRequestException
import io.github.jan.supabase.exceptions.RestException
import io.ktor.client.plugins.HttpRequestTimeoutException
import java.io.IOException

/** Exception whose message is already a German message meant for the user. */
class UserFacingException(message: String) : Exception(message)

private const val DEFAULT_MESSAGE = "Etwas ist schiefgelaufen. Bitte versuche es erneut."
private const val NETWORK_MESSAGE = "Keine Netzwerkverbindung. Bitte versuche es erneut."

/** German messages raised by the Supabase RPCs (they arrive in RestException.error). */
private val RPC_MESSAGES = setOf(
    "Du bist nicht angemeldet.",
    "Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.",
    "Dein Profil konnte nicht geladen werden.",
    "Du bist bereits in zu vielen Squads.",
    "Squad konnte nicht erstellt werden.",
    "Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).",
    "Kein Squad mit diesem Code gefunden.",
    "Dieser Squad ist voll.",
    "Keine Berechtigung für diesen Squad.",
    "Ungültige Standortdaten.",
    "Diese E-Mail-Adresse wird bereits verwendet.",
    "Konto erstellt. Bestätige die E-Mail-Adresse oder deaktiviere die E-Mail-Bestätigung in Supabase.",
)

private fun authMessage(code: String?, statusCode: Int): String? = when (code) {
    "invalid_credentials", "invalid_grant" -> "E-Mail oder Passwort ist falsch."
    "user_already_exists", "email_exists" -> "Diese E-Mail-Adresse wird bereits verwendet."
    "weak_password" -> "Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen."
    "over_request_rate_limit", "over_email_send_rate_limit" -> "Zu viele Versuche. Bitte warte einen Moment."
    "email_address_invalid", "validation_failed", "email_address_not_authorized" -> "Die E-Mail-Adresse ist ungültig."
    "email_not_confirmed" -> "Bitte bestätige zuerst deine E-Mail-Adresse."
    "signup_disabled" -> "Die Registrierung ist in Supabase nicht aktiviert."
    "user_banned" -> "Dieses Konto wurde gesperrt."
    "session_not_found", "refresh_token_not_found", "bad_jwt", "no_authorization" -> "Bitte melde dich erneut an."
    else -> when {
        statusCode == 429 -> "Zu viele Versuche. Bitte warte einen Moment."
        statusCode >= 500 -> "Server derzeit nicht erreichbar. Bitte versuche es erneut."
        else -> null
    }
}

fun Throwable.toUserMessage(): String = when (this) {
    is UserFacingException -> message?.takeIf { it.isNotBlank() } ?: DEFAULT_MESSAGE

    is AuthSessionMissingException -> "Bitte melde dich erneut an."

    is AuthRestException -> authMessage(error, statusCode)
        ?: "Anmeldung fehlgeschlagen. Bitte versuche es erneut."

    is RestException -> when {
        error in RPC_MESSAGES -> error
        error.contains("Keine Berechtigung", ignoreCase = true) -> error
        error.contains("permission denied", ignoreCase = true) ||
            error.contains("row-level security", ignoreCase = true) ||
            statusCode == 403 ->
            "Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code."
        statusCode == 401 || error.contains("JWT", ignoreCase = true) -> "Bitte melde dich erneut an."
        statusCode == 429 -> "Zu viele Versuche. Bitte warte einen Moment."
        statusCode >= 500 -> "Server derzeit nicht erreichbar. Bitte versuche es erneut."
        else -> DEFAULT_MESSAGE
    }

    is HttpRequestException, is HttpRequestTimeoutException, is IOException -> NETWORK_MESSAGE

    else -> message?.takeIf { it.isNotBlank() } ?: DEFAULT_MESSAGE
}
