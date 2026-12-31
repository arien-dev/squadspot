package de.ariendev.squadspot.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import de.ariendev.squadspot.R

/**
 * Notification channels are created once at app start so both local
 * notifications and system-displayed FCM notifications use the same channel.
 */
object NotificationChannels {
    const val UPDATES_CHANNEL_ID = "squadspot_updates"

    fun ensureUpdatesChannel(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(UPDATES_CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            UPDATES_CHANNEL_ID,
            context.getString(R.string.updates_channel_name),
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = context.getString(R.string.updates_channel_description)
        }
        manager.createNotificationChannel(channel)
    }
}
