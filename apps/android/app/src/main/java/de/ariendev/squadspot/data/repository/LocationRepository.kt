package de.ariendev.squadspot.data.repository

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.os.BatteryManager
import android.os.SystemClock
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import dagger.hilt.android.qualifiers.ApplicationContext
import de.ariendev.squadspot.data.model.BatteryState
import de.ariendev.squadspot.data.model.RawLocationReading
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.remote.LocationRow
import de.ariendev.squadspot.data.remote.ProfileRow
import de.ariendev.squadspot.data.remote.SupabaseRpc
import de.ariendev.squadspot.data.remote.SupabaseTables
import de.ariendev.squadspot.data.remote.UserFacingException
import de.ariendev.squadspot.data.remote.decodeRows
import de.ariendev.squadspot.data.remote.toPublishParams
import de.ariendev.squadspot.data.remote.toUserProfile
import de.ariendev.squadspot.domain.usecase.BuildLocationFixUseCase
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.postgrest
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class LocationRepository @Inject constructor(
    @ApplicationContext private val context: Context,
    private val supabase: SupabaseClient,
    private val auth: AuthDataSource,
    private val fusedLocationClient: FusedLocationProviderClient,
    private val buildLocationFix: BuildLocationFixUseCase,
) {

    /**
     * Rounds coordinates for "coarse" profiles, stamps server time and calls
     * the publish_location RPC. Returns false when sharing is paused, the
     * timer is running or the user has no squads (the server removes the old
     * row in that case).
     */
    suspend fun publishReading(reading: RawLocationReading, now: Long = System.currentTimeMillis()): Boolean {
        val uid = auth.requireUid()
        val profile = fetchOwnProfile(uid)
            ?: throw UserFacingException("Dein Profil konnte nicht geladen werden.")
        if (profile.isPausedAt(now) || profile.activeSquadIds.isEmpty()) return false

        val fix = buildLocationFix(
            reading = reading,
            battery = readBattery(),
            profile = profile,
            now = now,
        )
        val result = supabase.postgrest.rpc(SupabaseRpc.PUBLISH_LOCATION, fix.toPublishParams())
        return result.decodeRows<LocationRow>().isNotEmpty()
    }

    /**
     * Re-publishes the last fused fix after profile or squad changes. A fix
     * older than two minutes is never uploaded as if it were fresh: in that
     * case the old row is removed and the tracking service uploads the
     * next real fix. While paused, the row is always removed.
     */
    suspend fun refreshPublishedState(allowStaleLastKnown: Boolean = false): Boolean {
        val uid = auth.currentUid ?: return false
        val profile = fetchOwnProfile(uid) ?: return false

        if (profile.isPausedAt() || profile.activeSquadIds.isEmpty()) {
            deleteOwnLocation()
            return false
        }
        if (!hasForegroundLocationPermission(context)) return false

        val last = runCatching { fusedLocationClient.lastLocation.await() }.getOrNull()
        val ageNanos = last?.let { SystemClock.elapsedRealtimeNanos() - it.elapsedRealtimeNanos } ?: Long.MAX_VALUE
        val isFreshEnough = ageNanos in 0..FRESH_REPUBLISH_WINDOW_NANOS
        if (last != null && (allowStaleLastKnown || isFreshEnough)) {
            return publishReading(last.toReading())
        }

        // No trustworthy fix is available. Do not leave a stale precise or
        // paused-document artefact behind while the next real fix is pending.
        if (!allowStaleLastKnown) deleteOwnLocation()
        return false
    }

    suspend fun deleteOwnLocation() {
        val uid = auth.currentUid ?: return
        supabase.from(SupabaseTables.LOCATIONS).delete { filter { eq("uid", uid) } }
    }

    private suspend fun fetchOwnProfile(uid: String) =
        supabase.from(SupabaseTables.PROFILES)
            .select { filter { eq("id", uid) } }
            .decodeRows<ProfileRow>()
            .firstOrNull()
            ?.toUserProfile()

    private fun readBattery(): BatteryState {
        val batteryManager = context.getSystemService(BatteryManager::class.java)
        val level = batteryManager
            ?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
            ?.coerceIn(0, 100) ?: 0
        val charging = batteryManager?.isCharging ?: false
        return BatteryState(level = level, isCharging = charging)
    }

    private fun Location.toReading(): RawLocationReading = RawLocationReading(
        lat = latitude,
        lng = longitude,
        accuracyMeters = if (hasAccuracy()) accuracy.toDouble() else 0.0,
        speedMps = if (hasSpeed()) speed.toDouble() else null,
        heading = if (hasBearing()) bearing.toDouble() else null,
        capturedAt = System.currentTimeMillis(),
    )

    companion object {
        private const val FRESH_REPUBLISH_WINDOW_NANOS = 2 * 60 * 1_000_000_000L

        fun hasForegroundLocationPermission(context: Context): Boolean {
            val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
            val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION)
            return fine == PackageManager.PERMISSION_GRANTED || coarse == PackageManager.PERMISSION_GRANTED
        }
    }
}
