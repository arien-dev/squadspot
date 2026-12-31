package de.ariendev.squadspot.data.remote

import io.github.jan.supabase.auth.exception.AuthRestException
import io.github.jan.supabase.exceptions.RestException
import org.junit.Assert.assertEquals
import org.junit.Test

class ErrorMapperTest {

    private fun rpcError(message: String, statusCode: Int = 400) =
        RestException(error = message, description = null, statusCode = statusCode, message = "debug")

    private fun authError(code: String, statusCode: Int = 400) =
        AuthRestException(code, "server message", statusCode)

    @Test
    fun authErrors_mapToGermanMessages() {
        assertEquals("E-Mail oder Passwort ist falsch.", authError("invalid_credentials").toUserMessage())
        assertEquals("Diese E-Mail-Adresse wird bereits verwendet.", authError("user_already_exists").toUserMessage())
        assertEquals(
            "Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.",
            authError("weak_password").toUserMessage(),
        )
        assertEquals(
            "Zu viele Versuche. Bitte warte einen Moment.",
            authError("over_request_rate_limit").toUserMessage(),
        )
        assertEquals("Die E-Mail-Adresse ist ungültig.", authError("validation_failed").toUserMessage())
        assertEquals("Bitte bestätige zuerst deine E-Mail-Adresse.", authError("email_not_confirmed").toUserMessage())
        assertEquals(
            "Die Registrierung ist in Supabase nicht aktiviert.",
            authError("signup_disabled").toUserMessage(),
        )
        assertEquals("Bitte melde dich erneut an.", authError("session_not_found").toUserMessage())
        assertEquals("Zu viele Versuche. Bitte warte einen Moment.", authError("unknown_code", 429).toUserMessage())
        assertEquals(
            "Server derzeit nicht erreichbar. Bitte versuche es erneut.",
            authError("unknown_code", 503).toUserMessage(),
        )
    }

    @Test
    fun rpcErrors_showGermanServerMessagesAsIs() {
        assertEquals(
            "Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.",
            rpcError("Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.").toUserMessage(),
        )
        assertEquals(
            "Kein Squad mit diesem Code gefunden.",
            rpcError("Kein Squad mit diesem Code gefunden.").toUserMessage(),
        )
        assertEquals("Dieser Squad ist voll.", rpcError("Dieser Squad ist voll.").toUserMessage())
        assertEquals(
            "Du bist bereits in zu vielen Squads.",
            rpcError("Du bist bereits in zu vielen Squads.").toUserMessage(),
        )
        assertEquals("Ungültige Standortdaten.", rpcError("Ungültige Standortdaten.").toUserMessage())
    }

    @Test
    fun permissionJwtAndServerErrors_mapToGenericMessages() {
        assertEquals(
            "Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.",
            rpcError("permission denied for table squads", 403).toUserMessage(),
        )
        assertEquals(
            "Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.",
            rpcError("new row violates row-level security policy", 403).toUserMessage(),
        )
        assertEquals(
            "Bitte melde dich erneut an.",
            rpcError("JWT expired", 401).toUserMessage(),
        )
        assertEquals(
            "Server derzeit nicht erreichbar. Bitte versuche es erneut.",
            rpcError("connection failure", 503).toUserMessage(),
        )
        assertEquals(
            "Etwas ist schiefgelaufen. Bitte versuche es erneut.",
            rpcError("unexpected", 400).toUserMessage(),
        )
    }

    @Test
    fun userFacingAndLocalErrors_keepTheirMessages() {
        assertEquals("Das Passwort ist falsch.", UserFacingException("Das Passwort ist falsch.").toUserMessage())
        assertEquals("Du bist nicht angemeldet.", IllegalStateException("Du bist nicht angemeldet.").toUserMessage())
        assertEquals(
            "Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).",
            IllegalArgumentException("Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).").toUserMessage(),
        )
    }
}
