package de.ariendev.squadspot.data.remote

import de.ariendev.squadspot.data.model.LocationFix
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SupabaseMappersTest {

    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun profileRow_mapsSnakeCaseColumnsAndIsoTimestamps() {
        val row = json.decodeFromString<ProfileRow>(
            """
            {
              "id": "11111111-1111-4111-8111-111111111111",
              "display_name": "Anna Adler",
              "initials": "AA",
              "email": "anna@example.com",
              "sharing_mode": "timed",
              "sharing_precision": "coarse",
              "sharing_paused_until": "2026-12-31T12:30:00.123+00:00",
              "active_squad_ids": ["ABC123", "XYZ789"],
              "created_at": "2026-12-30T10:00:00+00:00",
              "updated_at": "2026-12-31T11:59:00.000Z",
              "unknown_future_column": true
            }
            """.trimIndent(),
        )
        val profile = row.toUserProfile()

        assertEquals("11111111-1111-4111-8111-111111111111", profile.uid)
        assertEquals("Anna Adler", profile.displayName)
        assertEquals("AA", profile.initials)
        assertEquals("anna@example.com", profile.email)
        assertEquals(SharingMode.TIMED, profile.sharingMode)
        assertEquals(SharingPrecision.COARSE, profile.sharingPrecision)
        assertEquals(1_798_720_200_123L, profile.sharingPausedUntil)
        assertEquals(listOf("ABC123", "XYZ789"), profile.activeSquadIds)
        assertEquals(1_798_624_800_000L, profile.createdAt)
        assertEquals(1_798_718_340_000L, profile.updatedAt)
    }

    @Test
    fun profileRow_fallsBackForMissingInitialsAndPausedUntil() {
        val profile = ProfileRow(
            id = "u1",
            displayName = "ben",
            initials = "",
            sharingMode = "live",
            sharingPrecision = "precise",
            sharingPausedUntil = null,
        ).toUserProfile()

        assertEquals("BE", profile.initials)
        assertNull(profile.sharingPausedUntil)
        assertEquals(SharingMode.LIVE, profile.sharingMode)
        assertEquals(SharingPrecision.PRECISE, profile.sharingPrecision)
    }

    @Test
    fun profileRow_fromSquadMembersRpc_hasNoEmailOrSquadIds() {
        val profile = json.decodeFromString<ProfileRow>(
            """
            {
              "id": "22222222-2222-4222-8222-222222222222",
              "display_name": "Ben Berg",
              "initials": "BB",
              "sharing_mode": "paused",
              "sharing_precision": "precise",
              "sharing_paused_until": null,
              "created_at": "2026-12-30T10:00:00+00:00",
              "updated_at": "2026-12-31T12:00:00+00:00"
            }
            """.trimIndent(),
        ).toUserProfile()

        assertEquals("Ben Berg", profile.displayName)
        assertEquals("", profile.email)
        assertTrue(profile.activeSquadIds.isEmpty())
        assertEquals(SharingMode.PAUSED, profile.sharingMode)
        assertNull(profile.sharingPausedUntil)
    }

    @Test
    fun squadRow_usesCodeAsSquadIdAndInviteCode() {
        val squad = json.decodeFromString<SquadRow>(
            """
            {
              "id": "AB12CD",
              "name": "Abendrunde",
              "owner_uid": "owner-1",
              "member_uids": ["owner-1", "member-2"],
              "created_at": "2026-12-30T10:00:00+00:00"
            }
            """.trimIndent(),
        ).toSquad()

        assertEquals("AB12CD", squad.squadId)
        assertEquals("AB12CD", squad.inviteCode)
        assertEquals("Abendrunde", squad.name)
        assertEquals("owner-1", squad.ownerUid)
        assertEquals(listOf("owner-1", "member-2"), squad.memberUids)
        assertEquals(1_798_624_800_000L, squad.createdAt)
    }

    @Test
    fun locationRow_mapsColumnsAndRoundsBattery() {
        val location = json.decodeFromString<LocationRow>(
            """
            {
              "uid": "u1",
              "lat": 52.52,
              "lng": 13.4,
              "accuracy_meters": 12.5,
              "speed_mps": null,
              "heading": 90.0,
              "battery_level": 87.6,
              "is_charging": true,
              "precision": "coarse",
              "sharing_mode": "live",
              "updated_at": "2026-12-31T12:00:00+00:00",
              "expires_at": "2027-01-01T12:00:00+00:00",
              "squad_ids": ["AB12CD"]
            }
            """.trimIndent(),
        ).toLocationFix()

        assertEquals("u1", location.uid)
        assertEquals(52.52, location.lat, 0.0)
        assertEquals(13.4, location.lng, 0.0)
        assertEquals(12.5, location.accuracyMeters, 0.0)
        assertNull(location.speedMps)
        assertEquals(90.0, location.heading!!, 0.0)
        assertEquals(88, location.batteryLevel)
        assertTrue(location.isCharging)
        assertEquals(SharingPrecision.COARSE, location.precision)
        assertEquals(SharingMode.LIVE, location.sharingMode)
        assertEquals(1_798_718_400_000L, location.updatedAt)
        assertEquals(1_798_804_800_000L, location.expiresAt)
        assertEquals(listOf("AB12CD"), location.squadIds)
    }

    @Test
    fun publishParams_includeAllRpcArgumentsAndClampValues() {
        val fix = LocationFix(
            uid = "u1",
            lat = 52.52003,
            lng = 13.40495,
            accuracyMeters = 25_000.0,
            speedMps = 220.0,
            heading = 405.0,
            batteryLevel = 150,
            isCharging = true,
            precision = SharingPrecision.PRECISE,
            sharingMode = SharingMode.LIVE,
            updatedAt = 1L,
            expiresAt = 2L,
        )

        val params = fix.toPublishParams()
        assertEquals(52.52003, params["p_lat"]!!.jsonPrimitive.content.toDouble(), 0.0)
        assertEquals(13.40495, params["p_lng"]!!.jsonPrimitive.content.toDouble(), 0.0)
        assertEquals(10_000.0, params["p_accuracy_meters"]!!.jsonPrimitive.content.toDouble(), 0.0)
        assertEquals(150.0, params["p_speed_mps"]!!.jsonPrimitive.content.toDouble(), 0.0)
        assertEquals(45.0, params["p_heading"]!!.jsonPrimitive.content.toDouble(), 0.0)
        assertEquals(100.0, params["p_battery_level"]!!.jsonPrimitive.content.toDouble(), 0.0)
        assertTrue(params["p_is_charging"]!!.jsonPrimitive.content.toBoolean())
        assertEquals(
            setOf(
                "p_lat", "p_lng", "p_accuracy_meters", "p_speed_mps", "p_heading",
                "p_battery_level", "p_is_charging",
            ),
            params.jsonObject.keys,
        )
        assertFalse(params.containsKey("uid"))
    }

    @Test
    fun publishParams_useJsonNullForOptionalValues() {
        val fix = LocationFix(
            uid = "u1",
            lat = 1.0,
            lng = 2.0,
            accuracyMeters = 5.0,
            speedMps = null,
            heading = null,
            batteryLevel = 50,
            isCharging = false,
            precision = SharingPrecision.COARSE,
            sharingMode = SharingMode.LIVE,
            updatedAt = 1L,
            expiresAt = 2L,
        )

        val params = fix.toPublishParams()
        assertEquals(JsonNull, params["p_speed_mps"])
        assertEquals(JsonNull, params["p_heading"])
        assertEquals(50.0, params["p_battery_level"]!!.jsonPrimitive.content.toDouble(), 0.0)
        assertFalse(params["p_is_charging"]!!.jsonPrimitive.content.toBoolean())
    }

    @Test
    fun parseTimestampMillis_handlesOffsetsZuluAndInvalidInput() {
        assertEquals(1_798_718_400_000L, parseTimestampMillis("2026-12-31T12:00:00+00:00"))
        assertEquals(1_798_718_400_000L, parseTimestampMillis("2026-12-31T12:00:00Z"))
        assertEquals(1_798_718_400_000L, parseTimestampMillis("2026-12-31T13:00:00+01:00"))
        assertEquals(1_798_718_400_000L, parseTimestampMillis("2026-12-31T12:00:00.000000+00:00"))
        assertNull(parseTimestampMillis(null))
        assertNull(parseTimestampMillis(""))
        assertNull(parseTimestampMillis("not a timestamp"))
    }
}
