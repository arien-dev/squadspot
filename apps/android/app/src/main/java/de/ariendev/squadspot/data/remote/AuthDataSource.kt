package de.ariendev.squadspot.data.remote

import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.builtin.Email
import io.github.jan.supabase.auth.status.SessionStatus
import io.github.jan.supabase.auth.user.UserInfo
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthDataSource @Inject constructor(
    private val supabase: SupabaseClient,
) {
    private val auth get() = supabase.auth

    val currentUid: String?
        get() = auth.currentSessionOrNull()?.user?.id

    val currentEmail: String?
        get() = auth.currentUserOrNull()?.email

    fun requireUid(): String = currentUid ?: throw UserFacingException("Du bist nicht angemeldet.")

    /** Waits until the stored session has been restored (used by background workers). */
    suspend fun awaitReady() {
        auth.awaitInitialization()
    }

    /**
     * Emits the signed-in user id, or null when signed out. Waits for the
     * stored session to be restored before the first emission so the UI does
     * not flash the login screen on cold start. A transient token refresh
     * failure keeps the previous uid instead of reporting a sign-out.
     */
    fun authStateFlow(): Flow<String?> = flow {
        auth.awaitInitialization()
        var emitted = false
        var lastUid: String? = null
        auth.sessionStatus.collect { status ->
            val uid = when (status) {
                is SessionStatus.Authenticated -> status.session.user?.id
                is SessionStatus.NotAuthenticated -> null
                is SessionStatus.RefreshFailure -> lastUid
                SessionStatus.Initializing -> lastUid
            }
            if (!emitted || uid != lastUid) {
                emitted = true
                lastUid = uid
                emit(uid)
            }
        }
    }

    suspend fun signIn(email: String, password: String) {
        auth.signInWith(Email, redirectUrl = null) {
            this.email = email
            this.password = password
        }
    }

    /**
     * Creates an account with the display name in the user metadata; the
     * database trigger creates the matching profile row.
     *
     * @return null when a session was created immediately (auto-confirm), or
     * the unconfirmed user when e-mail confirmation is enabled.
     */
    suspend fun signUp(email: String, password: String, displayName: String): UserInfo? =
        auth.signUpWith(Email, redirectUrl = null) {
            this.email = email
            this.password = password
            this.data = buildJsonObject { put("display_name", JsonPrimitive(displayName)) }
        }

    suspend fun sendPasswordReset(email: String) {
        // No redirect: Supabase uses the configured Site URL (the web app hosts
        // the "new password" form).
        auth.resetPasswordForEmail(email, redirectUrl = null)
    }

    suspend fun signOut() {
        runCatching { auth.signOut() }
        // Always clear the local session, even when the network logout fails.
        runCatching { auth.clearSession() }
    }
}
