package de.ariendev.squadspot.data.repository

import com.google.firebase.Timestamp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import de.ariendev.squadspot.data.model.LocationFix
import de.ariendev.squadspot.data.model.MemberSnapshot
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import de.ariendev.squadspot.data.model.Squad
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.remote.FirestorePaths
import de.ariendev.squadspot.data.remote.toLocationFix
import de.ariendev.squadspot.data.remote.toSquad
import de.ariendev.squadspot.data.remote.toUserProfile
import de.ariendev.squadspot.domain.usecase.Initials
import de.ariendev.squadspot.domain.usecase.InviteCodes
import de.ariendev.squadspot.domain.usecase.LiveConfig
import de.ariendev.squadspot.domain.usecase.MemberStatusResolver
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import java.util.Date
import javax.inject.Inject
import javax.inject.Singleton

@OptIn(ExperimentalCoroutinesApi::class)
@Singleton
class SquadRepository @Inject constructor(
    private val firestore: FirebaseFirestore,
    private val auth: AuthDataSource,
    private val localPreferences: LocalPreferences,
) {
    private val users = firestore.collection(FirestorePaths.USERS)
    private val squads = firestore.collection(FirestorePaths.SQUADS)
    private val locations = firestore.collection(FirestorePaths.LOCATIONS)

    fun profileFlow(uid: String): Flow<UserProfile?> = callbackFlow {
        val registration = users.document(uid).addSnapshotListener { snapshot, error ->
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(snapshot?.toUserProfile())
        }
        awaitClose { registration.remove() }
    }.distinctUntilChanged()

    fun squadFlow(squadId: String): Flow<Squad?> = callbackFlow {
        val registration = squads.document(squadId).addSnapshotListener { snapshot, error ->
            if (error != null) {
                // A missing squad, a leave in progress or a rules denial must
                // not tear down the rest of the map. Treat it as "not visible".
                trySend(null)
                return@addSnapshotListener
            }
            trySend(snapshot?.toSquad())
        }
        awaitClose { registration.remove() }
    }.distinctUntilChanged()

    fun locationFlow(uid: String): Flow<LocationFix?> = callbackFlow {
        val registration = locations.document(uid).addSnapshotListener { snapshot, error ->
            if (error != null) {
                // Rules hide a member's location while that member is paused.
                // Publish null so the UI shows "pausiert" instead of an error.
                trySend(null)
                return@addSnapshotListener
            }
            trySend(snapshot?.toLocationFix())
        }
        awaitClose { registration.remove() }
    }.distinctUntilChanged()

    fun squadsFlow(uid: String): Flow<List<Squad>> =
        profileFlow(uid)
            .map { it?.activeSquadIds ?: emptyList() }
            .distinctUntilChanged()
            .flatMapLatest { ids ->
                if (ids.isEmpty()) {
                    flowOf(emptyList())
                } else {
                    combine(ids.map { squadFlow(it) }) { result ->
                        result.filterNotNull().sortedBy { it.name.lowercase() }
                    }
                }
            }
            .distinctUntilChanged()

    private fun memberFlow(uid: String): Flow<MemberSnapshot?> = combine(
        profileFlow(uid).catch { emit(null) },
        locationFlow(uid),
    ) { user, location ->
        user?.let { MemberStatusResolver.toSnapshot(it, location) }
    }

    fun membersFlow(squadId: String): Flow<List<MemberSnapshot>> =
        squadFlow(squadId)
            .flatMapLatest { squad ->
                if (squad == null) {
                    flowOf(emptyList())
                } else {
                    combine(squad.memberUids.map { memberFlow(it) }) { result ->
                        result.filterNotNull()
                    }.map { snapshots ->
                        val now = System.currentTimeMillis()
                        snapshots.map { MemberStatusResolver.toSnapshot(it.user, it.location, now) }
                    }
                }
            }
            .combine(ticker()) { members, _ ->
                val now = System.currentTimeMillis()
                members.map { MemberStatusResolver.toSnapshot(it.user, it.location, now) }
            }
            .distinctUntilChanged()

    private fun ticker(): Flow<Unit> = flow {
        while (true) {
            emit(Unit)
            delay(30_000L)
        }
    }

    suspend fun fetchProfile(uid: String = auth.requireUid()): UserProfile? =
        users.document(uid).get().await().toUserProfile()

    suspend fun fetchSquad(squadId: String): Squad? =
        squads.document(squadId).get().await().toSquad()

    suspend fun fetchMembers(squad: Squad): List<MemberSnapshot> = coroutineScope {
        squad.memberUids.map { memberUid ->
            async {
                val user = runCatching { users.document(memberUid).get().await().toUserProfile() }.getOrNull()
                    ?: return@async null
                val location = runCatching { locations.document(memberUid).get().await().toLocationFix() }.getOrNull()
                MemberStatusResolver.toSnapshot(user, location)
            }
        }.awaitAll().filterNotNull()
    }

    suspend fun createSquad(rawName: String): Squad {
        val uid = auth.requireUid()
        val name = rawName.trim()
        require(name.length in 1..60) { "Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein." }
        val profile = fetchProfile(uid) ?: throw IllegalStateException("Dein Profil konnte nicht geladen werden.")
        require(profile.activeSquadIds.size < 30) { "Du bist bereits in zu vielen Squads." }

        var lastError: Throwable? = null
        repeat(6) {
            val code = InviteCodes.generate()
            val now = System.currentTimeMillis()
            val batch = firestore.batch()
            batch.set(
                squads.document(code),
                mapOf(
                    "squadId" to code,
                    "name" to name,
                    "inviteCode" to code,
                    "ownerUid" to uid,
                    "memberUids" to listOf(uid),
                    "createdAt" to FieldValue.serverTimestamp(),
                ),
            )
            batch.update(
                users.document(uid),
                mapOf(
                    "activeSquadIds" to FieldValue.arrayUnion(code),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
            )
            try {
                batch.commit().await()
                return Squad(
                    squadId = code,
                    name = name,
                    inviteCode = code,
                    ownerUid = uid,
                    memberUids = listOf(uid),
                    createdAt = now,
                )
            } catch (error: Throwable) {
                // A collision with an existing invite code is rejected by the
                // create-only rule. Retry with a fresh random code.
                lastError = error
                delay(120)
            }
        }
        throw lastError ?: IllegalStateException("Squad konnte nicht erstellt werden.")
    }

    suspend fun joinSquad(rawCode: String): Squad {
        val uid = auth.requireUid()
        val code = InviteCodes.normalize(rawCode)
        require(InviteCodes.isValid(code)) { "Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9)." }

        val squad = fetchSquad(code) ?: throw IllegalArgumentException("Kein Squad mit diesem Code gefunden.")
        val profile = fetchProfile(uid) ?: throw IllegalStateException("Dein Profil konnte nicht geladen werden.")
        require(profile.activeSquadIds.size < 30 || code in profile.activeSquadIds) {
            "Du bist bereits in zu vielen Squads."
        }

        val batch = firestore.batch()
        if (uid !in squad.memberUids) {
            batch.update(squads.document(code), mapOf("memberUids" to FieldValue.arrayUnion(uid)))
        }
        if (code !in profile.activeSquadIds) {
            batch.update(
                users.document(uid),
                mapOf(
                    "activeSquadIds" to FieldValue.arrayUnion(code),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
            )
        }
        if (uid in squad.memberUids && code in profile.activeSquadIds) {
            return squad
        }
        batch.commit().await()
        return squad
    }

    suspend fun leaveSquad(squadId: String) {
        val uid = auth.requireUid()
        val profile = fetchProfile(uid) ?: return
        val squad = fetchSquad(squadId)
        val batch = firestore.batch()

        if (squad != null && uid in squad.memberUids) {
            val remaining = squad.memberUids.filterNot { it == uid }
            when {
                remaining.isEmpty() && squad.ownerUid == uid -> {
                    batch.delete(squads.document(squadId))
                }

                squad.ownerUid == uid -> {
                    val newOwner = remaining.sorted().first()
                    batch.update(
                        squads.document(squadId),
                        mapOf(
                            "memberUids" to remaining,
                            "ownerUid" to newOwner,
                        ),
                    )
                }

                else -> {
                    batch.update(squads.document(squadId), mapOf("memberUids" to FieldValue.arrayRemove(uid)))
                }
            }
        }

        if (squadId in profile.activeSquadIds) {
            batch.update(
                users.document(uid),
                mapOf(
                    "activeSquadIds" to FieldValue.arrayRemove(squadId),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ),
            )
        }
        batch.commit().await()
    }

    suspend fun leaveAllSquads() {
        repeat(40) {
            val profile = fetchProfile() ?: return
            val squadId = profile.activeSquadIds.firstOrNull() ?: return
            leaveSquad(squadId)
        }
        val profile = fetchProfile()
        if (profile != null && profile.activeSquadIds.isNotEmpty()) {
            updateUser(profile.uid, mapOf("activeSquadIds" to emptyList<String>()))
        }
    }

    suspend fun setSharingMode(mode: SharingMode, pausedUntil: Long? = null) {
        val uid = auth.requireUid()
        if (mode == SharingMode.TIMED && pausedUntil == null) {
            throw IllegalArgumentException("Für den Timer ist ein Endzeitpunkt nötig.")
        }
        updateUser(
            uid,
            mapOf(
                "sharingMode" to mode.wire,
                "sharingPausedUntil" to if (mode == SharingMode.TIMED) Timestamp(Date(pausedUntil!!)) else null,
            ),
        )
    }

    suspend fun setSharingPrecision(precision: SharingPrecision) {
        updateUser(auth.requireUid(), mapOf("sharingPrecision" to precision.wire))
    }

    suspend fun syncFcmToken(token: String) {
        val uid = auth.currentUid ?: return
        val profile = fetchProfile(uid) ?: return
        val previousLocalToken = localPreferences.fcmTokenOnce()
        val nextTokens = (profile.fcmTokens.filterNot { it == token || it == previousLocalToken } + token).takeLast(10)
        if (nextTokens != profile.fcmTokens) {
            updateUser(uid, mapOf("fcmTokens" to nextTokens))
        }
        localPreferences.setFcmToken(token)
    }

    suspend fun removeStoredFcmToken() {
        val uid = auth.currentUid ?: return
        val token = localPreferences.fcmTokenOnce() ?: return
        val profile = fetchProfile(uid) ?: return
        if (token in profile.fcmTokens) {
            updateUser(uid, mapOf("fcmTokens" to profile.fcmTokens.filterNot { it == token }))
        }
        localPreferences.setFcmToken(null)
    }

    suspend fun clearTokensAndSquadsForDeletion() {
        val uid = auth.requireUid()
        updateUser(uid, mapOf("activeSquadIds" to emptyList<String>(), "fcmTokens" to emptyList<String>()))
    }

    private suspend fun updateUser(uid: String, fields: Map<String, Any?>) {
        users.document(uid)
            .update(fields + ("updatedAt" to FieldValue.serverTimestamp()))
            .await()
    }

    /**
     * Builds a fresh profile document map for e-mail/password registration.
     * Kept here so AuthRepository and tests share the exact field names.
     */
    fun newProfileFields(uid: String, displayName: String, email: String): Map<String, Any?> = mapOf(
        "uid" to uid,
        "displayName" to displayName,
        "initials" to Initials.fromDisplayName(displayName),
        "email" to email,
        "fcmTokens" to emptyList<String>(),
        "sharingMode" to SharingMode.LIVE.wire,
        "sharingPrecision" to SharingPrecision.PRECISE.wire,
        "sharingPausedUntil" to null,
        "activeSquadIds" to emptyList<String>(),
        "createdAt" to FieldValue.serverTimestamp(),
        "updatedAt" to FieldValue.serverTimestamp(),
    )

    companion object {
        const val MAX_SQUAD_MEMBERS = 50
    }
}
