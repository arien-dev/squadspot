package de.ariendev.squadspot.data.repository

import android.util.Log
import de.ariendev.squadspot.data.model.LocationFix
import de.ariendev.squadspot.data.model.MemberSnapshot
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import de.ariendev.squadspot.data.model.Squad
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.remote.LocationRow
import de.ariendev.squadspot.data.remote.ProfileRow
import de.ariendev.squadspot.data.remote.SquadRow
import de.ariendev.squadspot.data.remote.SupabaseRpc
import de.ariendev.squadspot.data.remote.SupabaseTables
import de.ariendev.squadspot.data.remote.UserFacingException
import de.ariendev.squadspot.data.remote.decodeRows
import de.ariendev.squadspot.data.remote.toLocationFix
import de.ariendev.squadspot.data.remote.toSquad
import de.ariendev.squadspot.data.remote.toUserProfile
import de.ariendev.squadspot.domain.usecase.InviteCodes
import de.ariendev.squadspot.domain.usecase.MemberStatusResolver
import de.ariendev.squadspot.service.SquadUpdateNotifier
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.postgrest
import io.github.jan.supabase.realtime.PostgresAction
import io.github.jan.supabase.realtime.channel
import io.github.jan.supabase.realtime.postgresChangeFlow
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Directory store backed by Supabase (PostgREST reads, RPC writes, Realtime
 * change hints). One sync job per signed-in user keeps a snapshot of own
 * profile, squads, member profiles and visible locations up to date. Realtime
 * events and a periodic fallback reload the snapshot; the public flows map the
 * snapshot to the shapes the UI already consumes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@Singleton
class SquadRepository @Inject constructor(
    private val supabase: SupabaseClient,
    private val auth: AuthDataSource,
    private val updateNotifier: SquadUpdateNotifier,
) {
    private data class DirectorySnapshot(
        val profiles: Map<String, UserProfile> = emptyMap(),
        val squads: Map<String, Squad> = emptyMap(),
        val locations: Map<String, LocationFix> = emptyMap(),
    )

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val snapshot = MutableStateFlow(DirectorySnapshot())
    private val refreshRequests = MutableSharedFlow<Unit>(extraBufferCapacity = 32)
    private val syncLock = Any()
    private var activeUid: String? = null
    private var syncJob: Job? = null

    init {
        scope.launch {
            auth.authStateFlow().collect { uid -> onAuthStateChanged(uid) }
        }
        scope.launch {
            refreshRequests.collectLatest {
                delay(REFRESH_DEBOUNCE_MS)
                reload()
            }
        }
    }

    // -----------------------------------------------------------------------
    // Public flows (same shapes as before)
    // -----------------------------------------------------------------------

    fun profileFlow(uid: String): Flow<UserProfile?> =
        snapshot.map { it.profiles[uid] }.distinctUntilChanged()

    fun squadFlow(squadId: String): Flow<Squad?> =
        snapshot.map { it.squads[squadId] }.distinctUntilChanged()

    fun locationFlow(uid: String): Flow<LocationFix?> =
        snapshot.map { it.locations[uid] }.distinctUntilChanged()

    fun squadsFlow(uid: String): Flow<List<Squad>> = snapshot.map { snap ->
        val ids = snap.profiles[uid]?.activeSquadIds ?: emptyList()
        ids.mapNotNull { snap.squads[it] }.sortedBy { it.name.lowercase() }
    }.distinctUntilChanged()

    fun membersFlow(squadId: String): Flow<List<MemberSnapshot>> =
        combine(snapshot, ticker()) { snap, _ ->
            val squad = snap.squads[squadId] ?: return@combine emptyList()
            val now = System.currentTimeMillis()
            squad.memberUids.mapNotNull { memberUid ->
                val user = snap.profiles[memberUid] ?: return@mapNotNull null
                MemberStatusResolver.toSnapshot(user, snap.locations[memberUid], now)
            }
        }.distinctUntilChanged()

    private fun ticker(): Flow<Unit> = flow {
        while (true) {
            emit(Unit)
            delay(TICK_MS)
        }
    }

    // -----------------------------------------------------------------------
    // Direct fetches (used by the widget refresher)
    // -----------------------------------------------------------------------

    suspend fun fetchProfile(uid: String = auth.requireUid()): UserProfile? =
        supabase.from(SupabaseTables.PROFILES)
            .select { filter { eq("id", uid) } }
            .decodeRows<ProfileRow>()
            .firstOrNull()
            ?.toUserProfile()

    suspend fun fetchSquad(squadId: String): Squad? =
        supabase.from(SupabaseTables.SQUADS)
            .select { filter { eq("id", squadId) } }
            .decodeRows<SquadRow>()
            .firstOrNull()
            ?.toSquad()

    suspend fun fetchMembers(squad: Squad): List<MemberSnapshot> {
        if (squad.memberUids.isEmpty()) return emptyList()
        // Profile rows are readable only by their owner; squad-mates (public
        // fields only) come from get_squad_members().
        val profiles = fetchSquadMembers()
            .associateBy { it.uid }
        val locations = runCatching {
            supabase.from(SupabaseTables.LOCATIONS)
                .select { filter { isIn("uid", squad.memberUids) } }
                .decodeRows<LocationRow>()
                .map { it.toLocationFix() }
                .associateBy { it.uid }
        }.getOrDefault(emptyMap())
        val now = System.currentTimeMillis()
        return squad.memberUids.mapNotNull { memberUid ->
            val user = profiles[memberUid] ?: return@mapNotNull null
            MemberStatusResolver.toSnapshot(user, locations[memberUid], now)
        }
    }

    // -----------------------------------------------------------------------
    // Writes
    // -----------------------------------------------------------------------

    suspend fun createSquad(rawName: String): Squad {
        val name = rawName.trim()
        require(name.length in 1..60) { "Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein." }
        val result = supabase.postgrest.rpc(
            SupabaseRpc.CREATE_SQUAD,
            buildJsonObject { put("p_name", JsonPrimitive(name)) },
        )
        val squad = result.decodeRows<SquadRow>().firstOrNull()?.toSquad()
            ?: throw UserFacingException("Squad konnte nicht erstellt werden.")
        requestRefresh()
        return squad
    }

    suspend fun joinSquad(rawCode: String): Squad {
        val code = InviteCodes.normalize(rawCode)
        require(InviteCodes.isValid(code)) { "Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9)." }
        val result = supabase.postgrest.rpc(
            SupabaseRpc.JOIN_SQUAD,
            buildJsonObject { put("p_code", JsonPrimitive(code)) },
        )
        val squad = result.decodeRows<SquadRow>().firstOrNull()?.toSquad()
            ?: throw UserFacingException("Kein Squad mit diesem Code gefunden.")
        requestRefresh()
        return squad
    }

    suspend fun leaveSquad(squadId: String) {
        supabase.postgrest.rpc(
            SupabaseRpc.LEAVE_SQUAD,
            buildJsonObject { put("p_squad_id", JsonPrimitive(squadId)) },
        )
        requestRefresh()
    }

    suspend fun renameSquad(squadId: String, rawName: String): Squad {
        val name = rawName.trim()
        require(name.length in 1..60) { "Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein." }
        val result = supabase.postgrest.rpc(
            SupabaseRpc.RENAME_SQUAD,
            buildJsonObject {
                put("p_squad_id", JsonPrimitive(squadId))
                put("p_name", JsonPrimitive(name))
            },
        )
        val squad = result.decodeRows<SquadRow>().firstOrNull()?.toSquad()
            ?: throw UserFacingException("Squad konnte nicht umbenannt werden.")
        requestRefresh()
        return squad
    }

    suspend fun setSharingMode(mode: SharingMode, pausedUntil: Long? = null) {
        val uid = auth.requireUid()
        if (mode == SharingMode.TIMED && pausedUntil == null) {
            throw IllegalArgumentException("Für den Timer ist ein Endzeitpunkt nötig.")
        }
        val untilIso = if (mode == SharingMode.TIMED) Instant.ofEpochMilli(pausedUntil!!).toString() else null
        supabase.from(SupabaseTables.PROFILES).update({
            set("sharing_mode", mode.wire)
            if (untilIso != null) set("sharing_paused_until", untilIso) else setToNull("sharing_paused_until")
        }) {
            filter { eq("id", uid) }
        }
        requestRefresh()
    }

    suspend fun setSharingPrecision(precision: SharingPrecision) {
        val uid = auth.requireUid()
        supabase.from(SupabaseTables.PROFILES).update({
            set("sharing_precision", precision.wire)
        }) {
            filter { eq("id", uid) }
        }
        requestRefresh()
    }

    /**
     * Deletes the signed-in account on the server. The caller must have
     * re-authenticated with the password first (see AuthRepository).
     */
    suspend fun deleteAccount() {
        supabase.postgrest.rpc(SupabaseRpc.DELETE_MY_ACCOUNT)
    }

    // -----------------------------------------------------------------------
    // Synchronisation
    // -----------------------------------------------------------------------

    fun requestRefresh() {
        refreshRequests.tryEmit(Unit)
    }

    private fun onAuthStateChanged(uid: String?) {
        var jobToCancel: Job? = null
        var changed = false
        synchronized(syncLock) {
            if (uid != activeUid) {
                changed = true
                activeUid = uid
                jobToCancel = syncJob
                snapshot.value = DirectorySnapshot()
                syncJob = if (uid == null) null else startSync(uid)
            }
        }
        if (!changed) return
        jobToCancel?.cancel()
        if (uid == null) updateNotifier.reset()
    }

    private fun startSync(uid: String): Job = scope.launch {
        val channel = supabase.channel("squadspot-directory-$uid")
        try {
            val changes = merge(
                channel.postgresChangeFlow<PostgresAction>(schema = "public") {
                    table = SupabaseTables.PROFILES
                },
                channel.postgresChangeFlow<PostgresAction>(schema = "public") {
                    table = SupabaseTables.SQUADS
                },
                channel.postgresChangeFlow<PostgresAction>(schema = "public") {
                    table = SupabaseTables.LOCATIONS
                },
            )
            launch {
                changes.collect { refreshRequests.tryEmit(Unit) }
            }
            launch {
                runCatching { channel.subscribe(blockUntilSubscribed = false) }
                    .onFailure { Log.w(TAG, "Realtime subscribe failed", it) }
            }
            reload(uid)
            // Fallback polling in case a Realtime event is missed or the
            // socket is offline.
            while (isActive) {
                delay(FALLBACK_REFRESH_MS)
                refreshRequests.tryEmit(Unit)
            }
        } finally {
            withContext(NonCancellable) {
                runCatching { channel.unsubscribe() }
            }
        }
    }

    private suspend fun fetchSquadMembers(): List<UserProfile> =
        supabase.postgrest.rpc(SupabaseRpc.GET_SQUAD_MEMBERS)
            .decodeRows<ProfileRow>()
            .map { it.toUserProfile() }

    private suspend fun reload() {
        val uid = activeUid ?: return
        reload(uid)
    }

    private suspend fun reload(uid: String) {
        try {
            val ownProfile = supabase.from(SupabaseTables.PROFILES)
                .select { filter { eq("id", uid) } }
                .decodeRows<ProfileRow>()
                .firstOrNull()
                ?.toUserProfile()
            if (activeUid != uid) return
            if (ownProfile == null) {
                snapshot.value = DirectorySnapshot()
                return
            }

            val squadIds = ownProfile.activeSquadIds
            val squads = if (squadIds.isEmpty()) {
                emptyList()
            } else {
                supabase.from(SupabaseTables.SQUADS)
                    .select { filter { isIn("id", squadIds) } }
                    .decodeRows<SquadRow>()
                    .map { it.toSquad() }
            }

            val memberIds = (squads.flatMap { it.memberUids } + uid).distinct()
            val profiles = fetchSquadMembers().filter { it.uid != uid }
            val locations = supabase.from(SupabaseTables.LOCATIONS)
                .select { filter { isIn("uid", memberIds) } }
                .decodeRows<LocationRow>()
                .map { it.toLocationFix() }

            if (activeUid != uid) return
            val next = DirectorySnapshot(
                profiles = (profiles + ownProfile).associateBy { it.uid },
                squads = squads.associateBy { it.squadId },
                locations = locations.associateBy { it.uid },
            )
            snapshot.value = next
            runCatching {
                updateNotifier.onDirectoryChanged(
                    uid = uid,
                    squads = squads,
                    profiles = next.profiles,
                    locations = next.locations,
                )
            }
        } catch (error: CancellationException) {
            throw error
        } catch (error: Throwable) {
            // Keep the last snapshot; the next Realtime event or the fallback
            // refresh retries automatically.
            Log.w(TAG, "Directory reload failed", error)
        }
    }

    companion object {
        private const val TAG = "SquadSpotDirectory"
        private const val REFRESH_DEBOUNCE_MS = 300L
        private const val FALLBACK_REFRESH_MS = 45_000L
        private const val TICK_MS = 30_000L
    }
}
