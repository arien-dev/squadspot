package de.ariendev.squadspot.service

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import dagger.hilt.android.qualifiers.ApplicationContext
import de.ariendev.squadspot.MainActivity
import de.ariendev.squadspot.R
import de.ariendev.squadspot.data.model.DeepLinks
import de.ariendev.squadspot.data.model.LocationFix
import de.ariendev.squadspot.data.model.Squad
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.domain.usecase.MemberStatusResolver
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Local notifications while the app / location service is running. There is
 * no remote push: the directory reload compares new members and stale
 * locations and posts a deduplicated notification with the squad deep link.
 */
@Singleton
class SquadUpdateNotifier @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val lock = Any()
    private var ownUid: String? = null
    private val knownMembers = mutableMapOf<String, Set<String>>()
    private val staleNotified = mutableSetOf<String>()

    fun onDirectoryChanged(
        uid: String,
        squads: List<Squad>,
        profiles: Map<String, UserProfile>,
        locations: Map<String, LocationFix>,
        now: Long = System.currentTimeMillis(),
    ) {
        synchronized(lock) {
            if (ownUid != uid) {
                ownUid = uid
                knownMembers.clear()
                staleNotified.clear()
            }

            val squadIds = squads.map { it.squadId }.toSet()
            knownMembers.keys.retainAll(squadIds)

            // New members: the first observation of a squad is the baseline
            // (no notification for members that were already there).
            squads.forEach { squad ->
                val members = squad.memberUids.toSet()
                val previous = knownMembers[squad.squadId]
                if (previous == null) {
                    knownMembers[squad.squadId] = members
                } else {
                    members.filter { it != uid && it !in previous }.forEach { newUid ->
                        val name = profiles[newUid]?.displayName ?: "Jemand"
                        post(
                            tag = "joined:${squad.squadId}:$newUid",
                            squadId = squad.squadId,
                            title = "Neues Mitglied",
                            body = "$name ist Squad „${squad.name}“ beigetreten.",
                        )
                    }
                    knownMembers[squad.squadId] = members
                }
            }

            // Stale locations: one notification per stale phase and member.
            val otherMemberUids = squads.flatMap { it.memberUids }.filter { it != uid }.toSet()
            staleNotified.retainAll(otherMemberUids)
            otherMemberUids.forEach { memberUid ->
                val profile = profiles[memberUid]
                val sharing = profile != null && MemberStatusResolver.isSharingActive(profile, now)
                val location = locations[memberUid]
                val stale = sharing && location != null &&
                    (location.expiresAt <= now || now - location.updatedAt > STALE_AFTER_MS)
                if (!stale) {
                    staleNotified.remove(memberUid)
                    return@forEach
                }
                if (profile != null && staleNotified.add(memberUid)) {
                    val squad = squads.firstOrNull { memberUid in it.memberUids }
                    post(
                        tag = "stale:$memberUid",
                        squadId = squad?.squadId,
                        title = "Standort veraltet",
                        body = "${profile.displayName} hat seit über 10 Minuten keinen Standort geteilt.",
                    )
                }
            }
        }
    }

    fun reset() {
        synchronized(lock) {
            ownUid = null
            knownMembers.clear()
            staleNotified.clear()
        }
    }

    private fun post(tag: String, squadId: String?, title: String, body: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        runCatching {
            NotificationChannels.ensureUpdatesChannel(context)
            val intent = if (!squadId.isNullOrBlank()) {
                Intent(Intent.ACTION_VIEW, Uri.parse(DeepLinks.squadUri(squadId))).apply {
                    setClass(context, MainActivity::class.java)
                }
            } else {
                Intent(context, MainActivity::class.java)
            }.apply {
                addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                tag.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val notification = NotificationCompat.Builder(context, NotificationChannels.UPDATES_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_location)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setContentIntent(pendingIntent)
                .build()
            NotificationManagerCompat.from(context).notify(tag.hashCode(), notification)
        }
    }

    companion object {
        private const val STALE_AFTER_MS = 10 * 60 * 1000L
    }
}
