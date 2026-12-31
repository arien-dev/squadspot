package de.ariendev.squadspot.domain.usecase

import de.ariendev.squadspot.data.model.BatteryState
import de.ariendev.squadspot.data.model.MemberStatus
import de.ariendev.squadspot.data.model.RawLocationReading
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import de.ariendev.squadspot.data.model.UserProfile
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random

class LocationUseCasesTest {

    private fun profile(
        precision: SharingPrecision = SharingPrecision.PRECISE,
        mode: SharingMode = SharingMode.LIVE,
        pausedUntil: Long? = null,
    ) = UserProfile(
        uid = "alice",
        displayName = "Alice Example",
        initials = "AE",
        email = "alice@example.com",
        sharingPrecision = precision,
        sharingMode = mode,
        sharingPausedUntil = pausedUntil,
        activeSquadIds = listOf("ABC123"),
    )

    private fun reading(lat: Double = 52.520008, lng: Double = 13.404954) = RawLocationReading(
        lat = lat,
        lng = lng,
        accuracyMeters = 6.5,
        speedMps = 1.4,
        heading = 95.0,
        capturedAt = 1_000L,
    )

    @Test
    fun inviteCodes_areSixUppercaseAlphanumericCharacters() {
        val random = Random(42)
        val codes = (1..300).map { InviteCodes.generate(random) }
        assertTrue(codes.all { Regex("^[A-Z0-9]{6}$").matches(it) })
        assertTrue(codes.all { InviteCodes.isValid(it) })
        assertTrue(codes.toSet().size > 290)
    }

    @Test
    fun inviteCodeNormalization_trimsUppercasesAndRejectsBadInput() {
        assertEquals("AB12CD", InviteCodes.normalize("  ab12cd "))
        assertTrue(InviteCodes.isValid("AB12CD"))
        assertFalse(InviteCodes.isValid("AB12C"))
        assertFalse(InviteCodes.isValid("AB12C-"))
        assertFalse(InviteCodes.isValid("ab12cd"))
    }

    @Test
    fun initials_useTwoLettersAtMost() {
        assertEquals("AE", Initials.fromDisplayName("Alice Example"))
        assertEquals("AL", Initials.fromDisplayName("alice"))
        assertEquals("AB", Initials.fromDisplayName("  Anna   Berta  Clara "))
        assertEquals("?", Initials.fromDisplayName("   "))
    }

    @Test
    fun coarsePrecision_roundsCoordinatesToTwoDecimals() {
        val useCase = BuildLocationFixUseCase()
        val fix = useCase(
            reading = reading(52.520008, 13.404954),
            battery = BatteryState(level = 87, isCharging = true),
            profile = profile(precision = SharingPrecision.COARSE),
            now = 10_000L,
        )
        assertEquals(52.52, fix.lat, 0.0)
        assertEquals(13.4, fix.lng, 0.0)
        assertEquals(SharingPrecision.COARSE, fix.precision)
        assertEquals(10_000L + LiveConfig.LOCATION_TTL_MS, fix.expiresAt)
        assertEquals(listOf("ABC123"), fix.squadIds)
        assertEquals(87, fix.batteryLevel)
        assertTrue(fix.isCharging)
    }

    @Test
    fun preciseFix_keepsFullCoordinatesAndValidatesBattery() {
        val useCase = BuildLocationFixUseCase()
        val fix = useCase(
            reading = reading(),
            battery = BatteryState(level = 150, isCharging = false),
            profile = profile(precision = SharingPrecision.PRECISE),
            now = 20_000L,
        )
        assertEquals(52.520008, fix.lat, 0.0)
        assertEquals(13.404954, fix.lng, 0.0)
        assertEquals(100, fix.batteryLevel)
        assertEquals(1.4, fix.speedMps!!, 0.0)
        assertEquals(95.0, fix.heading!!, 0.0)
    }

    @Test
    fun statusResolver_handlesLiveStaleAndPaused() {
        val now = 1_000_000L
        val live = useCaseFix(updatedAt = now - 60_000L, expiresAt = now + 60_000L)
        assertEquals(MemberStatus.LIVE, MemberStatusResolver.resolve(profile(), live, now))
        assertTrue(MemberStatusResolver.isFresh(live, now))

        val stale = useCaseFix(updatedAt = now - 6 * 60_000L, expiresAt = now + 60_000L)
        assertEquals(MemberStatus.STALE, MemberStatusResolver.resolve(profile(), stale, now))
        assertFalse(MemberStatusResolver.isFresh(live, now + 5 * 60_000L))

        assertEquals(MemberStatus.PAUSED, MemberStatusResolver.resolve(profile(mode = SharingMode.PAUSED), live, now))
        assertEquals(
            MemberStatus.PAUSED,
            MemberStatusResolver.resolve(profile(mode = SharingMode.TIMED, pausedUntil = now + 60_000L), live, now),
        )
        assertEquals(
            MemberStatus.LIVE,
            MemberStatusResolver.resolve(profile(mode = SharingMode.TIMED, pausedUntil = now - 1L), live, now),
        )
        assertEquals(MemberStatus.STALE, MemberStatusResolver.resolve(profile(), null, now))
    }

    @Test
    fun distance_isCalculatedWithHaversine() {
        val oneDegree = Distance.between(0.0, 0.0, 0.0, 1.0)
        assertEquals(111_195.0, oneDegree, 150.0)
        assertEquals(0.0, Distance.between(52.52, 13.4, 52.52, 13.4), 0.0001)
    }

    @Test
    fun formatters_produceGermanLabels() {
        val now = 100_000_000L
        assertEquals("gerade eben", Formatters.relativeTime(now - 20_000L, now))
        assertEquals("vor 2 Min.", Formatters.relativeTime(now - 2 * 60_000L, now))
        assertEquals("vor 3 Std.", Formatters.relativeTime(now - 3 * 3_600_000L, now))
        assertEquals("keine Daten", Formatters.relativeTime(null, now))
        assertEquals("350 m", Formatters.distance(350.0))
        assertEquals("1,5 km", Formatters.distance(1_500.0))
        assertEquals("–", Formatters.distance(null))
        assertEquals("72 % · lädt", Formatters.battery(72, true))
        assertEquals("72 %", Formatters.battery(72, false))
    }

    private fun useCaseFix(updatedAt: Long, expiresAt: Long) = BuildLocationFixUseCase()(
        reading = reading(),
        battery = BatteryState(level = 50, isCharging = false),
        profile = profile(),
        now = updatedAt,
    ).copy(expiresAt = expiresAt)
}
