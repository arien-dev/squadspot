package de.ariendev.squadspot.service

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import dagger.hilt.android.AndroidEntryPoint
import de.ariendev.squadspot.MainActivity
import de.ariendev.squadspot.R
import de.ariendev.squadspot.data.model.DeepLinks
import de.ariendev.squadspot.data.repository.AuthRepository
import de.ariendev.squadspot.data.repository.WidgetRefresher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class SquadFcmService : FirebaseMessagingService() {

    @Inject lateinit var authRepository: AuthRepository
    @Inject lateinit var widgetRefresher: WidgetRefresher

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        serviceScope.launch {
            runCatching {
                authRepository.syncFcmToken(token)
                widgetRefresher.refresh()
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        serviceScope.launch {
            runCatching { widgetRefresher.refresh() }
        }
        val type = message.data["type"] ?: return
        if (type !in NOTIFYING_TYPES) return
        showNotification(message)
    }

    private fun showNotification(message: RemoteMessage) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(
                UPDATES_CHANNEL_ID,
                getString(R.string.updates_channel_name),
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = getString(R.string.updates_channel_description)
            },
        )

        val data = message.data
        val body = data["body"] ?: message.notification?.body ?: when (data["type"]) {
            "squad_invite" -> "Du wurdest in einen Squad eingeladen."
            else -> "In deinem Squad hat sich etwas geändert."
        }
        val squadId = data["squadId"] ?: data["squad_id"]
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (!squadId.isNullOrBlank()) {
                setData(Uri.parse(DeepLinks.squadUri(squadId)))
                putExtra(DeepLinks.EXTRA_SQUAD_ID, squadId)
            }
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            squadId?.hashCode() ?: REQUEST_OPEN,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(this, UPDATES_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_location)
            .setContentTitle(data["title"] ?: "SquadSpot")
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pendingIntent)
            .build()
        runCatching {
            NotificationManagerCompat.from(this).notify((System.currentTimeMillis() % Int.MAX_VALUE).toInt(), notification)
        }
    }

    companion object {
        private const val UPDATES_CHANNEL_ID = "squadspot_updates"
        private const val REQUEST_OPEN = 300
        private val NOTIFYING_TYPES = setOf("squad_member_joined", "squad_invite", "squad_location_stale")
    }
}
