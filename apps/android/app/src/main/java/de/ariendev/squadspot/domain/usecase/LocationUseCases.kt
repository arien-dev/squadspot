package de.ariendev.squadspot.domain.usecase

import de.ariendev.squadspot.data.model.BatteryState
import de.ariendev.squadspot.data.model.LocationFix
import de.ariendev.squadspot.data.model.MemberSnapshot
import de.ariendev.squadspot.data.model.MemberStatus
import de.ariendev.squadspot.data.model.RawLocationReading
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import de.ariendev.squadspot.data.model.UserProfile
import java.util.Locale
import java.util.Random
import java.security.SecureRandom
import javax.inject.Inject
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.round
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

object LiveConfig {
    const val FRESH_PULSE_WINDOW_MS = 2 * 60 * 1000L
    const val LIVE_STATUS_WINDOW_MS = 5 * 60 * 1000L
    const val LOCATION_TTL_MS = 24 * 60 * 60 * 1000L
    const val MAX_INITIALS_LENGTH = 2
    const val INVITE_CODE_LENGTH = 6
    const val INVITE_CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    const val SQUAD_INVITE_REGEX = "^[A-Z0-9]{6}$"
}

object InviteCodes {
    private val regex = Regex(LiveConfig.SQUAD_INVITE_REGEX)

    fun generate(random: Random = SecureRandom()): String = buildString(LiveConfig.INVITE_CODE_LENGTH) {
        repeat(LiveConfig.INVITE_CODE_LENGTH) {
            append(LiveConfig.INVITE_CODE_ALPHABET[random.nextInt(LiveConfig.INVITE_CODE_ALPHABET.length)])
        }
    }

    fun normalize(raw: String): String = raw.trim().uppercase(Locale.ROOT)

    fun isValid(code: String): Boolean = regex.matches(code)
}

object Initials {
    fun fromDisplayName(displayName: String): String {
        val words = displayName.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
        if (words.isEmpty()) return "?"
        val raw = if (words.size == 1) {
            words.first().take(LiveConfig.MAX_INITIALS_LENGTH)
        } else {
            words.take(LiveConfig.MAX_INITIALS_LENGTH).map { it.first() }.joinToString("")
        }
        return raw.uppercase(Locale.ROOT).take(LiveConfig.MAX_INITIALS_LENGTH)
    }
}

object Distance {
    private const val EARTH_RADIUS_METERS = 6_371_000.0

    fun between(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
        val phi1 = Math.toRadians(lat1)
        val phi2 = Math.toRadians(lat2)
        val dPhi = Math.toRadians(lat2 - lat1)
        val dLambda = Math.toRadians(lng2 - lng1)
        val a = sin(dPhi / 2).pow(2) + cos(phi1) * cos(phi2) * sin(dLambda / 2).pow(2)
        return 2 * EARTH_RADIUS_METERS * asin(sqrt(a.coerceIn(0.0, 1.0)))
    }
}

class BuildLocationFixUseCase @Inject constructor() {
    operator fun invoke(
        reading: RawLocationReading,
        battery: BatteryState,
        profile: UserProfile,
        now: Long = System.currentTimeMillis(),
    ): LocationFix {
        val coarse = profile.sharingPrecision == SharingPrecision.COARSE
        val lat = if (coarse) roundToTwoDecimals(reading.lat) else reading.lat
        val lng = if (coarse) roundToTwoDecimals(reading.lng) else reading.lng
        return LocationFix(
            uid = profile.uid,
            lat = lat,
            lng = lng,
            accuracyMeters = reading.accuracyMeters.coerceAtLeast(0.0),
            speedMps = reading.speedMps?.takeIf { it >= 0.0 },
            heading = reading.heading?.takeIf { it >= 0.0 }?.mod(360.0),
            batteryLevel = battery.level.coerceIn(0, 100),
            isCharging = battery.isCharging,
            precision = profile.sharingPrecision,
            sharingMode = profile.sharingMode,
            updatedAt = now,
            expiresAt = now + LiveConfig.LOCATION_TTL_MS,
            squadIds = profile.activeSquadIds,
        )
    }

    private fun roundToTwoDecimals(value: Double): Double = round(value * 100.0) / 100.0
}

object MemberStatusResolver {
    fun isSharingActive(user: UserProfile, now: Long = System.currentTimeMillis()): Boolean = when (user.sharingMode) {
        SharingMode.LIVE -> true
        SharingMode.PAUSED -> false
        SharingMode.TIMED -> user.sharingPausedUntil == null || user.sharingPausedUntil <= now
    }

    fun resolve(
        user: UserProfile,
        location: LocationFix?,
        now: Long = System.currentTimeMillis(),
    ): MemberStatus {
        if (!isSharingActive(user, now)) return MemberStatus.PAUSED
        if (location == null) return MemberStatus.STALE
        if (location.expiresAt <= now) return MemberStatus.STALE
        if (location.sharingMode == SharingMode.PAUSED) return MemberStatus.PAUSED
        if (now - location.updatedAt > LiveConfig.LIVE_STATUS_WINDOW_MS) return MemberStatus.STALE
        return MemberStatus.LIVE
    }

    fun toSnapshot(user: UserProfile, location: LocationFix?, now: Long = System.currentTimeMillis()): MemberSnapshot =
        MemberSnapshot(user = user, location = location, status = resolve(user, location, now))

    fun isFresh(location: LocationFix?, now: Long = System.currentTimeMillis()): Boolean =
        location != null && now - location.updatedAt in 0..LiveConfig.FRESH_PULSE_WINDOW_MS
}

object Formatters {
    fun relativeTime(timestampMs: Long?, now: Long = System.currentTimeMillis()): String {
        if (timestampMs == null || timestampMs <= 0L) return "keine Daten"
        val diff = (now - timestampMs).coerceAtLeast(0L)
        val minutes = diff / 60_000L
        return when {
            minutes < 1 -> "gerade eben"
            minutes < 60 -> "vor $minutes Min."
            minutes < 24 * 60 -> "vor ${minutes / 60} Std."
            else -> "vor ${minutes / (24 * 60)} T."
        }
    }

    fun distance(meters: Double?): String {
        if (meters == null) return "–"
        return if (meters < 1000.0) {
            "${meters.roundToInt()} m"
        } else {
            String.format(Locale.GERMANY, "%.1f km", meters / 1000.0)
        }
    }

    fun battery(level: Int?, isCharging: Boolean): String {
        if (level == null) return "–"
        return if (isCharging) "$level % · lädt" else "$level %"
    }

    fun shortRelativeTime(timestampMs: Long?, now: Long = System.currentTimeMillis()): String {
        if (timestampMs == null || timestampMs <= 0L) return "–"
        val diff = (now - timestampMs).coerceAtLeast(0L)
        val minutes = diff / 60_000L
        return when {
            minutes < 1 -> "<1 Min."
            minutes < 60 -> "$minutes Min."
            minutes < 24 * 60 -> "${minutes / 60} Std."
            else -> "${minutes / (24 * 60)} T."
        }
    }
}
