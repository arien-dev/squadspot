package de.ariendev.squadspot.data.repository

import android.content.Context
import de.ariendev.squadspot.data.model.WidgetMember
import de.ariendev.squadspot.data.model.WidgetSquadSnapshot
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.domain.usecase.Distance
import de.ariendev.squadspot.domain.usecase.MemberStatusResolver
import de.ariendev.squadspot.widget.SquadSpotWidget
import androidx.glance.appwidget.updateAll
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class WidgetRefresher @Inject constructor(
    @ApplicationContext private val context: Context,
    private val auth: AuthDataSource,
    private val squadRepository: SquadRepository,
    private val localPreferences: LocalPreferences,
) {
    /**
     * Fetches one consistent snapshot for the selected squad, stores it in
     * DataStore and asks Glance to redraw every widget instance.
     */
    suspend fun refresh() {
        val snapshot = runCatching { buildSnapshot() }
            .getOrElse { emptySnapshot(it.message ?: "Widget-Daten nicht verfügbar") }
        localPreferences.setWidgetSnapshot(WidgetSnapshotCodec.encode(snapshot))
        runCatching { SquadSpotWidget().updateAll(context) }
    }

    private suspend fun buildSnapshot(): WidgetSquadSnapshot {
        // WorkManager may start a fresh process; wait for the stored Supabase
        // session to be restored before reading the uid.
        auth.awaitReady()
        val uid = auth.currentUid ?: return emptySnapshot("Nicht angemeldet")
        val profile = squadRepository.fetchProfile(uid) ?: return emptySnapshot("Profil nicht verfügbar")
        val squads = profile.activeSquadIds.mapNotNull { squadId ->
            runCatching { squadRepository.fetchSquad(squadId) }.getOrNull()
        }
        val preferredId = localPreferences.selectedSquadIdOnce()
        val squad = squads.firstOrNull { it.squadId == preferredId }
            ?: squads.firstOrNull()
            ?: return emptySnapshot("Noch kein Squad")

        val members = squadRepository.fetchMembers(squad)
        val selfLocation = members.firstOrNull { it.user.uid == uid }?.location
        val now = System.currentTimeMillis()

        val widgetMembers = members.map { member ->
            val location = member.location
            val distance = if (member.user.uid == uid) {
                null
            } else if (location != null && selfLocation != null) {
                Distance.between(selfLocation.lat, selfLocation.lng, location.lat, location.lng)
            } else {
                null
            }
            WidgetMember(
                uid = member.user.uid,
                displayName = member.user.displayName,
                initials = member.user.initials,
                distanceMeters = distance,
                updatedAt = location?.updatedAt,
                batteryLevel = location?.batteryLevel,
                isCharging = location?.isCharging ?: false,
                status = member.status.wire,
            )
        }.sortedWith(
            compareBy<WidgetMember>(
                { it.status == "paused" },
                { it.distanceMeters ?: Double.MAX_VALUE },
                { it.displayName.lowercase() },
            ),
        ).take(4)

        return WidgetSquadSnapshot(
            generatedAt = now,
            squadId = squad.squadId,
            squadName = squad.name,
            members = widgetMembers,
        )
    }

    private fun emptySnapshot(reason: String): WidgetSquadSnapshot = WidgetSquadSnapshot(
        generatedAt = System.currentTimeMillis(),
        squadId = null,
        squadName = reason,
        members = emptyList(),
    )
}
