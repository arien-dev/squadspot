package de.ariendev.squadspot.data.remote

import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import de.ariendev.squadspot.data.model.LocationFix
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import de.ariendev.squadspot.data.model.Squad
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.domain.usecase.Initials
import java.util.Date

object FirestorePaths {
    const val USERS = "users"
    const val SQUADS = "squads"
    const val LOCATIONS = "locations"
}

fun DocumentSnapshot.toUserProfile(): UserProfile? {
    if (!exists()) return null
    val displayName = getString("displayName")?.takeIf { it.isNotBlank() } ?: "Unbekannt"
    val createdAt = getTimestamp("createdAt")?.toDate()?.time ?: 0L
    val updatedAt = getTimestamp("updatedAt")?.toDate()?.time ?: System.currentTimeMillis()
    return UserProfile(
        uid = getString("uid") ?: id,
        displayName = displayName,
        initials = getString("initials")?.take(2) ?: Initials.fromDisplayName(displayName),
        email = getString("email").orEmpty(),
        fcmTokens = (get("fcmTokens") as? List<*>)?.filterIsInstance<String>() ?: emptyList(),
        sharingMode = SharingMode.fromWire(getString("sharingMode")),
        sharingPrecision = SharingPrecision.fromWire(getString("sharingPrecision")),
        sharingPausedUntil = getTimestamp("sharingPausedUntil")?.toDate()?.time,
        activeSquadIds = (get("activeSquadIds") as? List<*>)?.filterIsInstance<String>() ?: emptyList(),
        createdAt = createdAt,
        updatedAt = updatedAt,
    )
}

fun DocumentSnapshot.toSquad(): Squad? {
    if (!exists()) return null
    return Squad(
        squadId = getString("squadId") ?: id,
        name = getString("name").orEmpty(),
        inviteCode = getString("inviteCode") ?: id,
        ownerUid = getString("ownerUid").orEmpty(),
        memberUids = (get("memberUids") as? List<*>)?.filterIsInstance<String>() ?: emptyList(),
        createdAt = getTimestamp("createdAt")?.toDate()?.time ?: 0L,
    )
}

fun DocumentSnapshot.toLocationFix(): LocationFix? {
    if (!exists()) return null
    return LocationFix(
        uid = getString("uid") ?: id,
        lat = (get("lat") as? Number)?.toDouble() ?: 0.0,
        lng = (get("lng") as? Number)?.toDouble() ?: 0.0,
        accuracyMeters = (get("accuracyMeters") as? Number)?.toDouble() ?: 0.0,
        speedMps = (get("speedMps") as? Number)?.toDouble(),
        heading = (get("heading") as? Number)?.toDouble(),
        batteryLevel = ((get("batteryLevel") as? Number)?.toInt() ?: 0).coerceIn(0, 100),
        isCharging = getBoolean("isCharging") ?: false,
        precision = SharingPrecision.fromWire(getString("precision")),
        sharingMode = SharingMode.fromWire(getString("sharingMode")),
        updatedAt = getTimestamp("updatedAt")?.toDate()?.time ?: System.currentTimeMillis(),
        expiresAt = getTimestamp("expiresAt")?.toDate()?.time ?: 0L,
        squadIds = (get("squadIds") as? List<*>)?.filterIsInstance<String>() ?: emptyList(),
    )
}

fun LocationFix.toFirestoreMap(now: Long = System.currentTimeMillis()): Map<String, Any?> = mapOf(
    "uid" to uid,
    "lat" to lat,
    "lng" to lng,
    "accuracyMeters" to accuracyMeters,
    "speedMps" to speedMps,
    "heading" to heading,
    "batteryLevel" to batteryLevel.toDouble(),
    "isCharging" to isCharging,
    "precision" to precision.wire,
    "sharingMode" to sharingMode.wire,
    "updatedAt" to FieldValue.serverTimestamp(),
    "expiresAt" to Timestamp(Date(now + de.ariendev.squadspot.domain.usecase.LiveConfig.LOCATION_TTL_MS)),
    "squadIds" to squadIds,
)
