package de.ariendev.squadspot.data.repository

import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.remote.UserFacingException
import io.github.jan.supabase.auth.exception.AuthRestException
import io.github.jan.supabase.exceptions.RestException
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthRepository @Inject constructor(
    private val auth: AuthDataSource,
    private val squadRepository: SquadRepository,
    private val locationRepository: LocationRepository,
    private val localPreferences: LocalPreferences,
    private val widgetRefresher: WidgetRefresher,
) {
    fun observeAuthState() = auth.authStateFlow()

    fun observeProfile(uid: String) = squadRepository.profileFlow(uid)

    suspend fun signIn(email: String, password: String) {
        auth.signIn(normalizeEmail(email), password)
        runCatching { widgetRefresher.refresh() }
    }

    suspend fun register(displayName: String, email: String, password: String) {
        val name = displayName.trim()
        require(name.length in 2..60) { "Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein." }
        require(password.length >= 8) { "Das Passwort braucht mindestens 8 Zeichen." }

        val unconfirmedUser = auth.signUp(normalizeEmail(email), password, name)
        if (unconfirmedUser != null) {
            if (unconfirmedUser.identities?.isEmpty() == true) {
                throw UserFacingException("Diese E-Mail-Adresse wird bereits verwendet.")
            }
            throw UserFacingException(
                "Konto erstellt. Bestätige die E-Mail-Adresse oder deaktiviere die E-Mail-Bestätigung in Supabase.",
            )
        }
        // The profile row is created by the database trigger during sign-up,
        // so the realtime directory is ready by the time the session exists.
        runCatching { widgetRefresher.refresh() }
    }

    suspend fun signInWithGoogle() {
        auth.signInWithGoogle()
        runCatching { widgetRefresher.refresh() }
    }

    suspend fun sendPasswordReset(email: String) {
        auth.sendPasswordReset(normalizeEmail(email))
    }

    suspend fun signOut() {
        // Best effort: hide the last location from squad-mates right away.
        runCatching { locationRepository.deleteOwnLocation() }
        auth.signOut()
        runCatching { widgetRefresher.refresh() }
    }

    /**
     * Deletes the account: (1) re-authenticate with the password so a typo
     * cannot delete the account, (2) call the delete_my_account RPC which
     * leaves all squads (with owner transfer), removes profile and location,
     * and deletes the auth user, (3) clear all local state.
     */
    suspend fun deleteAccount(password: String) {
        auth.requireUid()
        // Accounts created with Google have no password to re-authenticate.
        if (auth.hasEmailIdentity) {
            require(password.isNotEmpty()) { "Bitte gib dein Passwort ein." }
            val email = auth.currentEmail
                ?: throw UserFacingException("Das Konto hat keine E-Mail-Adresse.")

            try {
                auth.signIn(email, password)
            } catch (error: RestException) {
                if (error is AuthRestException && error.error == "invalid_credentials") {
                    throw UserFacingException("Das Passwort ist falsch.")
                }
                throw error
            }
        }

        try {
            squadRepository.deleteAccount()
        } catch (error: RestException) {
            // 401 means the auth user is already gone; everything else is a real error.
            if (error.statusCode != 401) throw error
        }

        auth.signOut()
        localPreferences.clearUserData()
        runCatching { widgetRefresher.refresh() }
    }

    private fun normalizeEmail(email: String): String = email.trim().lowercase()
}
