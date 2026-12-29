package de.ariendev.squadspot.data.repository

import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.messaging.FirebaseMessaging
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.remote.FirestorePaths
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthRepository @Inject constructor(
    private val auth: AuthDataSource,
    private val squadRepository: SquadRepository,
    private val firestore: FirebaseFirestore,
    private val localPreferences: LocalPreferences,
    private val widgetRefresher: WidgetRefresher,
) {
    fun observeAuthState() = auth.authStateFlow()

    fun observeProfile(uid: String) = squadRepository.profileFlow(uid)

    suspend fun signIn(email: String, password: String) {
        auth.signIn(email.trim().lowercase(), password)
        syncCurrentFcmToken()
        widgetRefresher.refresh()
    }

    suspend fun register(displayName: String, email: String, password: String) {
        val name = displayName.trim()
        require(name.length in 2..60) { "Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein." }
        require(password.length >= 8) { "Das Passwort braucht mindestens 8 Zeichen." }

        val user = auth.createUser(email.trim().lowercase(), password)
        val uid = user.uid
        val profileEmail = user.email ?: email.trim().lowercase()
        try {
            firestore.collection(FirestorePaths.USERS)
                .document(uid)
                .set(squadRepository.newProfileFields(uid, name, profileEmail))
                .await()
        } catch (error: Throwable) {
            // Do not leave a half-created Auth account without a profile.
            runCatching { auth.deleteCurrentUser() }
            throw error
        }
        syncCurrentFcmToken()
        widgetRefresher.refresh()
    }

    suspend fun sendPasswordReset(email: String) {
        auth.sendPasswordReset(email.trim().lowercase())
    }

    suspend fun syncFcmToken(token: String) {
        squadRepository.syncFcmToken(token)
    }

    /**
     * Reads the current FCM registration token and stores it on the signed-in
     * profile. FirebaseMessaging only calls onNewToken when the token changes,
     * so this also runs after login and whenever the app starts signed in.
     */
    suspend fun syncCurrentFcmToken() {
        if (auth.currentUid == null) return
        val token = runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull() ?: return
        runCatching { squadRepository.syncFcmToken(token) }
    }

    suspend fun signOut() {
        runCatching { squadRepository.removeStoredFcmToken() }
        auth.signOut()
        runCatching { widgetRefresher.refresh() }
    }

    /**
     * Re-authenticates first so the final Auth deletion is unlikely to fail
     * after Firestore cleanup. Order: squads -> account doc -> location ->
     * profile -> Auth user.
     */
    suspend fun deleteAccount(password: String) {
        require(password.isNotEmpty()) { "Bitte gib dein Passwort ein." }
        val uid = auth.requireUid()
        auth.reauthenticate(password)

        squadRepository.leaveAllSquads()
        squadRepository.clearTokensAndSquadsForDeletion()
        runCatching { firestore.collection(FirestorePaths.LOCATIONS).document(uid).delete().await() }
        firestore.collection(FirestorePaths.USERS).document(uid).delete().await()
        auth.deleteCurrentUser()
        localPreferences.clearUserData()
        runCatching { widgetRefresher.refresh() }
    }
}
