package de.ariendev.squadspot.data.model

enum class SharingMode(val wire: String, val label: String) {
    LIVE("live", "Live"),
    PAUSED("paused", "Pausiert"),
    TIMED("timed", "Timer");

    companion object {
        fun fromWire(value: String?): SharingMode =
            entries.firstOrNull { it.wire == value } ?: LIVE
    }
}

enum class SharingPrecision(val wire: String, val label: String) {
    PRECISE("precise", "Präzise"),
    COARSE("coarse", "Grob");

    companion object {
        fun fromWire(value: String?): SharingPrecision =
            entries.firstOrNull { it.wire == value } ?: PRECISE
    }
}

data class UserProfile(
    val uid: String,
    val displayName: String,
    val initials: String,
    val email: String,
    val fcmTokens: List<String> = emptyList(),
    val sharingMode: SharingMode = SharingMode.LIVE,
    val sharingPrecision: SharingPrecision = SharingPrecision.PRECISE,
    val sharingPausedUntil: Long? = null,
    val activeSquadIds: List<String> = emptyList(),
    val createdAt: Long = 0L,
    val updatedAt: Long = 0L,
) {
    fun isPausedAt(now: Long = System.currentTimeMillis()): Boolean = when (sharingMode) {
        SharingMode.LIVE -> false
        SharingMode.PAUSED -> true
        SharingMode.TIMED -> sharingPausedUntil != null && sharingPausedUntil > now
    }
}

data class Squad(
    val squadId: String,
    val name: String,
    val inviteCode: String,
    val ownerUid: String,
    val memberUids: List<String> = emptyList(),
    val createdAt: Long = 0L,
)

data class LocationFix(
    val uid: String,
    val lat: Double,
    val lng: Double,
    val accuracyMeters: Double,
    val speedMps: Double?,
    val heading: Double?,
    val batteryLevel: Int,
    val isCharging: Boolean,
    val precision: SharingPrecision,
    val sharingMode: SharingMode,
    val updatedAt: Long,
    val expiresAt: Long,
    val squadIds: List<String> = emptyList(),
)

enum class MemberStatus(val wire: String, val label: String) {
    LIVE("live", "Live"),
    STALE("stale", "Alt"),
    PAUSED("paused", "Pausiert"),
}

data class MemberSnapshot(
    val user: UserProfile,
    val location: LocationFix?,
    val status: MemberStatus,
)

data class WidgetMember(
    val uid: String,
    val displayName: String,
    val initials: String,
    val distanceMeters: Double?,
    val updatedAt: Long?,
    val batteryLevel: Int?,
    val isCharging: Boolean,
    val status: String,
)

data class WidgetSquadSnapshot(
    val generatedAt: Long,
    val squadId: String?,
    val squadName: String,
    val members: List<WidgetMember> = emptyList(),
)
