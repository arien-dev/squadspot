package de.ariendev.squadspot.data.remote

import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthDataSource @Inject constructor(private val auth: FirebaseAuth) {

    val currentUid: String?
        get() = auth.currentUser?.uid

    fun requireUid(): String = currentUid ?: throw IllegalStateException("Du bist nicht angemeldet.")

    fun authStateFlow(): Flow<String?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { trySend(it.currentUser?.uid) }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }.distinctUntilChanged()

    suspend fun signIn(email: String, password: String) {
        auth.signInWithEmailAndPassword(email, password).await()
    }

    suspend fun createUser(email: String, password: String): FirebaseUser {
        val result = auth.createUserWithEmailAndPassword(email, password).await()
        return result.user ?: throw IllegalStateException("Konto konnte nicht erstellt werden.")
    }

    suspend fun sendPasswordReset(email: String) {
        auth.sendPasswordResetEmail(email).await()
    }

    suspend fun reauthenticate(password: String) {
        val user = auth.currentUser ?: throw IllegalStateException("Du bist nicht angemeldet.")
        val email = user.email ?: throw IllegalStateException("Das Konto hat keine E-Mail-Adresse.")
        user.reauthenticate(EmailAuthProvider.getCredential(email, password)).await()
    }

    suspend fun deleteCurrentUser() {
        val user = auth.currentUser ?: throw IllegalStateException("Du bist nicht angemeldet.")
        user.delete().await()
    }

    fun signOut() {
        auth.signOut()
    }
}
