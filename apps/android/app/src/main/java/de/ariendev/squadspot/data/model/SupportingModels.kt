package de.ariendev.squadspot.data.model

/** Platform-neutral reading built from an Android [android.location.Location]. */
data class RawLocationReading(
    val lat: Double,
    val lng: Double,
    val accuracyMeters: Double,
    val speedMps: Double?,
    val heading: Double?,
    val capturedAt: Long,
)

data class BatteryState(
    val level: Int,
    val isCharging: Boolean,
)

object DeepLinks {
    const val EXTRA_SQUAD_ID = "de.ariendev.squadspot.extra.SQUAD_ID"
    const val SCHEME = "squadspot"
    const val HOST_SQUAD = "squad"

    fun squadUri(squadId: String): String = "$SCHEME://$HOST_SQUAD/$squadId"
}
