package de.ariendev.squadspot.data.remote

import com.google.firebase.FirebaseNetworkException
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.firestore.FirebaseFirestoreException

fun Throwable.toUserMessage(): String = when (this) {
    is FirebaseAuthException -> when (errorCode) {
        "ERROR_INVALID_EMAIL" -> "Die E-Mail-Adresse ist ungültig."
        "ERROR_WRONG_PASSWORD", "ERROR_INVALID_CREDENTIAL" -> "E-Mail oder Passwort ist falsch."
        "ERROR_USER_NOT_FOUND" -> "Zu dieser E-Mail gibt es kein Konto."
        "ERROR_USER_DISABLED" -> "Dieses Konto wurde gesperrt."
        "ERROR_TOO_MANY_REQUESTS" -> "Zu viele Versuche. Bitte warte einen Moment."
        "ERROR_EMAIL_ALREADY_IN_USE" -> "Diese E-Mail-Adresse wird bereits verwendet."
        "ERROR_WEAK_PASSWORD" -> "Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen."
        "ERROR_REQUIRES_RECENT_LOGIN" -> "Bitte melde dich erneut an, bevor du diese Aktion ausführen kannst."
        "ERROR_OPERATION_NOT_ALLOWED" -> "E-Mail-Anmeldung ist derzeit nicht aktiviert. Versuche es später nocheimal."
        "ERROR_NETWORK_REQUEST_FAILED" -> "Keine Netzwerkverbindung. Bitte versuche es erneut."
        else -> message ?: "Anmeldung fehlgeschlagen."
    }

    is FirebaseFirestoreException -> when (code) {
        FirebaseFirestoreException.Code.PERMISSION_DENIED ->
            "Keine Berechtigung. Prüfe Squad-Mitgliedschaft, Invite-Code."
        FirebaseFirestoreException.Code.UNAVAILABLE -> "Server derzeit nicht erreichbar. Bitte versuche es erneut."
        FirebaseFirestoreException.Code.UNAUTHENTICATED -> "Bitte melde dich erneut an."
        FirebaseFirestoreException.Code.NOT_FOUND -> "Nicht gefunden.."
        else -> message ?: "Anfrage fehlgeschlagen."
    }

    is FirebaseNetworkException -> "Keine Netzwerkverbindung. Bitte versuche es erneut."
    else -> message ?: "Etwas ist schiefgelaufen. Bitte versuche es erneut."
}
