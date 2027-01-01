package de.ariendev.squadspot.data.remote

import de.ariendev.squadspot.data.model.LocationFix
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import de.ariendev.squadspot.data.model.Squad
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.domain.usecase.Initials
import io.github.jan.supabase.postgrest.result.PostgrestResult
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.OffsetDateTime
import kotlin.math.roundToInt

/** Table names of the Supabase schema (shared/supabase/migrations/0001_init.sql). */
object SupabaseTables {
    const val PROFILES = "profiles"
    const val SQUADS = "squads"
    const val LOCATIONS = "locations"
}

/** RPC names of the Supabase schema. */
object SupabaseRpc {
    const val CREATE_SQUAD = "create_squad"
    const val JOIN_SQUAD = "join_squad"
    const val LEAVE_SQUAD = "leave_squad"
    const val RENAME_SQUAD = "rename_squad"
    const val PUBLISH_LOCATION = "publish_location"
    const val DELETE_MY_ACCOUNT = "delete_my_account"
    const val GET_SQUAD_MEMBERS = "get_squad_members"
}

@Serializable
data class ProfileRow(
    val id: String,
    @SerialName("display_name") val displayName: String = "Unbekannt",
    val initials: String = "",
    @SerialName("avatar_path") val avatarPath: String? = null,
    val email: String = "",
    @SerialName("sharing_mode") val sharingMode: String = "live",
    @SerialName("sharing_precision") val sharingPrecision: String = "precise",
    @SerialName("sharing_paused_until") val sharingPausedUntil: String? = null,
    @SerialName("active_squad_ids") val activeSquadIds: List<String> = emptyList(),
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("updated_at") val updatedAt: String? = null,
)

@Serializable
data class SquadRow(
    val id: String,
    val name: String = "",
    @SerialName("owner_uid") val ownerUid: String = "",
    @SerialName("member_uids") val memberUids: List<String> = emptyList(),
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class LocationRow(
    val uid: String,
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    @SerialName("accuracy_meters") val accuracyMeters: Double = 0.0,
    @SerialName("speed_mps") val speedMps: Double? = null,
    val heading: Double? = null,
    @SerialName("battery_level") val batteryLevel: Double = 0.0,
    @SerialName("is_charging") val isCharging: Boolean = false,
    val precision: String = "precise",
    @SerialName("sharing_mode") val sharingMode: String = "live",
    @SerialName("updated_at") val updatedAt: String? = null,
    @SerialName("expires_at") val expiresAt: String? = null,
    @SerialName("squad_ids") val squadIds: List<String> = emptyList(),
)

/** Parses Postgres timestamptz strings (ISO-8601 with offset) to epoch milliseconds. */
fun parseTimestampMillis(value: String?): Long? {
    if (value.isNullOrBlank()) return null
    return runCatching { OffsetDateTime.parse(value).toInstant().toEpochMilli() }
        .recoverCatching { Instant.parse(value).toEpochMilli() }
        .getOrNull()
}

/**
 * Decodes a PostgREST response into rows. Select queries return an array;
 * single-row RPCs return an object; array-returning RPCs return an array;
 * void RPCs return an empty body.
 */
inline fun <reified T : Any> PostgrestResult.decodeRows(): List<T> {
    val raw = data.trim()
    if (raw.isEmpty() || raw == "null") return emptyList()
    return if (raw.startsWith("[")) decodeList<T>() else listOf(decodeAs<T>())
}

fun ProfileRow.toUserProfile(): UserProfile {
    val name = displayName.trim().ifBlank { "Unbekannt" }
    return UserProfile(
        uid = id,
        displayName = name,
        initials = initials.take(2).ifBlank { Initials.fromDisplayName(name) },
        email = email,
        sharingMode = SharingMode.fromWire(sharingMode),
        sharingPrecision = SharingPrecision.fromWire(sharingPrecision),
        sharingPausedUntil = parseTimestampMillis(sharingPausedUntil),
        activeSquadIds = activeSquadIds,
        createdAt = parseTimestampMillis(createdAt) ?: 0L,
        updatedAt = parseTimestampMillis(updatedAt) ?: System.currentTimeMillis(),
    )
}

fun SquadRow.toSquad(): Squad = Squad(
    squadId = id,
    name = name,
    inviteCode = id,
    ownerUid = ownerUid,
    memberUids = memberUids,
    createdAt = parseTimestampMillis(createdAt) ?: 0L,
)

fun LocationRow.toLocationFix(): LocationFix = LocationFix(
    uid = uid,
    lat = lat,
    lng = lng,
    accuracyMeters = accuracyMeters,
    speedMps = speedMps,
    heading = heading,
    batteryLevel = batteryLevel.roundToInt().coerceIn(0, 100),
    isCharging = isCharging,
    precision = SharingPrecision.fromWire(precision),
    sharingMode = SharingMode.fromWire(sharingMode),
    updatedAt = parseTimestampMillis(updatedAt) ?: System.currentTimeMillis(),
    expiresAt = parseTimestampMillis(expiresAt) ?: 0L,
    squadIds = squadIds,
)

/** Parameters for the publish_location RPC. The server sets precision, squad IDs and expiry. */
fun LocationFix.toPublishParams(): JsonObject = buildJsonObject {
    put("p_lat", JsonPrimitive(lat))
    put("p_lng", JsonPrimitive(lng))
    put("p_accuracy_meters", JsonPrimitive(accuracyMeters.coerceIn(0.0, 10_000.0)))
    if (speedMps == null) {
        put("p_speed_mps", JsonNull)
    } else {
        put("p_speed_mps", JsonPrimitive(speedMps.coerceIn(0.0, 150.0)))
    }
    if (heading == null) {
        put("p_heading", JsonNull)
    } else {
        put("p_heading", JsonPrimitive(heading.mod(360.0)))
    }
    put("p_battery_level", JsonPrimitive(batteryLevel.coerceIn(0, 100).toDouble()))
    put("p_is_charging", JsonPrimitive(isCharging))
}
