package de.ariendev.squadspot.service

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.Priority
import de.ariendev.squadspot.MainActivity
import de.ariendev.squadspot.R
import de.ariendev.squadspot.data.model.RawLocationReading
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.repository.LocationRepository
import de.ariendev.squadspot.data.repository.SquadRepository
import de.ariendev.squadspot.data.repository.WidgetRefresher
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import javax.inject.Inject

@OptIn(ExperimentalCoroutinesApi::class)
@AndroidEntryPoint
class LocationTrackingService : Service() {

    @Inject lateinit var locationRepository: LocationRepository
    @Inject lateinit var squadRepository: SquadRepository
    @Inject lateinit var authDataSource: AuthDataSource
    @Inject lateinit var widgetRefresher: WidgetRefresher
    @Inject lateinit var fusedLocationClient: FusedLocationProviderClient

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val notificationManager by lazy { getSystemService(NotificationManager::class.java) }

    private var currentProfile: UserProfile? = null
    private var trackingDesired: Boolean = false
    private var moving: Boolean = false
    private var lastLocation: Location? = null
    private var lastMovementAtElapsed: Long = 0L
    private var lastWidgetRefreshAt: Long = 0L

    private val locationCallback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            result.lastLocation?.let { handleLocation(it) }
        }
    }

    override fun onCreate() {
        super.onCreate()
        createChannel()
        val started = runCatching {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                buildNotification(currentProfile),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION,
            )
        }.isSuccess
        if (!started) {
            stopSelf()
            return
        }
        observeProfile()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_PAUSE -> serviceScope.launch {
                runCatching { squadRepository.setSharingMode(SharingMode.PAUSED, null) }
                    .onFailure { Log.w(TAG, "Pause from notification failed", it) }
            }

            ACTION_RESUME -> serviceScope.launch {
                runCatching { squadRepository.setSharingMode(SharingMode.LIVE, null) }
                    .onFailure { Log.w(TAG, "Resume from notification failed", it) }
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        trackingDesired = false
        runCatching { fusedLocationClient.removeLocationUpdates(locationCallback) }
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun observeProfile() {
        serviceScope.launch {
            authDataSource.authStateFlow()
                .flatMapLatest { uid ->
                    if (uid == null) {
                        flowOf(null)
                    } else {
                        squadRepository.profileFlow(uid).catch { emit(currentProfile) }
                    }
                }
                .collectLatest { profile ->
                    currentProfile = profile
                    if (profile == null) {
                        deactivateTracking()
                        stopSelf()
                        return@collectLatest
                    }
                    updateNotification(profile)

                    if (profile.isPausedAt()) {
                        deactivateTracking()
                        runCatching { locationRepository.deleteOwnLocation() }
                        refreshWidget(force = true)
                        val until = profile.sharingPausedUntil
                        if (profile.sharingMode == SharingMode.TIMED && until != null && until > System.currentTimeMillis()) {
                            delay(until - System.currentTimeMillis() + 300L)
                            // Timer elapsed: resume with a fresh fix from the fused provider.
                            if (currentProfile?.uid == profile.uid) {
                                updateNotification(profile)
                                if (currentProfile?.activeSquadIds?.isNotEmpty() == true) {
                                    activateTracking()
                                    runCatching { locationRepository.refreshPublishedState() }
                                }
                                refreshWidget(force = true)
                            }
                        }
                    } else if (profile.activeSquadIds.isEmpty()) {
                        // Nobody can see the location without a shared squad.
                        // Stop updates, remove the document and keep the
                        // foreground service ready for the next squad join.
                        deactivateTracking()
                        runCatching { locationRepository.deleteOwnLocation() }
                        refreshWidget(force = true)
                    } else {
                        activateTracking()
                        // A squad was just joined or the timer ended: publish a
                        // recent fix right away instead of waiting for the next
                        // fused update.
                        runCatching { locationRepository.refreshPublishedState() }
                    }
                }
        }
    }

    private fun activateTracking() {
        trackingDesired = true
        requestLocationUpdates()
    }

    private fun deactivateTracking() {
        trackingDesired = false
        moving = false
        runCatching { fusedLocationClient.removeLocationUpdates(locationCallback) }
    }

    private fun requestLocationUpdates() {
        if (!trackingDesired) return
        if (!hasLocationPermission()) {
            Log.w(TAG, "Location permission missing; tracking is idle")
            return
        }
        val interval = if (moving) MOVING_INTERVAL_MS else STATIONARY_INTERVAL_MS
        val priority = if (moving) Priority.PRIORITY_HIGH_ACCURACY else Priority.PRIORITY_BALANCED_POWER_ACCURACY
        val request = LocationRequest.Builder(priority, interval)
            .setMinUpdateDistanceMeters(if (moving) 15f else 100f)
            .setMinUpdateIntervalMillis(interval / 2)
            .setMaxUpdateDelayMillis(if (moving) 15_000L else STATIONARY_INTERVAL_MS * 2)
            .build()
        runCatching {
            fusedLocationClient.requestLocationUpdates(request, locationCallback, Looper.getMainLooper())
        }.onFailure { Log.w(TAG, "Could not request location updates", it) }
    }

    private fun handleLocation(location: Location) {
        val nowElapsed = SystemClock.elapsedRealtime()
        val speed = if (location.hasSpeed()) location.speed.toDouble() else 0.0
        val moved = lastLocation?.let { it.distanceTo(location) >= 25f } ?: false
        val movingNow = speed > 1.2 || moved
        val wasMoving = moving

        if (movingNow) {
            moving = true
            lastMovementAtElapsed = nowElapsed
        } else if (moving && nowElapsed - lastMovementAtElapsed > STATIONARY_TIMEOUT_MS) {
            moving = false
        }
        lastLocation = location
        if (moving != wasMoving) {
            requestLocationUpdates()
        }

        val reading = RawLocationReading(
            lat = location.latitude,
            lng = location.longitude,
            accuracyMeters = if (location.hasAccuracy()) location.accuracy.toDouble() else 0.0,
            speedMps = if (location.hasSpeed()) location.speed.toDouble() else null,
            heading = if (location.hasBearing()) location.bearing.toDouble() else null,
            capturedAt = System.currentTimeMillis(),
        )
        serviceScope.launch {
            runCatching { locationRepository.publishReading(reading) }
                .onSuccess { published -> if (published) refreshWidget(force = false) }
                .onFailure { Log.w(TAG, "Location upload failed", it) }
        }
    }

    private fun refreshWidget(force: Boolean) {
        val now = SystemClock.elapsedRealtime()
        if (!force && now - lastWidgetRefreshAt < WIDGET_REFRESH_THROTTLE_MS) return
        lastWidgetRefreshAt = now
        serviceScope.launch { runCatching { widgetRefresher.refresh() } }
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
        return fine == PackageManager.PERMISSION_GRANTED || coarse == PackageManager.PERMISSION_GRANTED
    }

    private fun createChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.location_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = getString(R.string.location_channel_description)
            setShowBadge(false)
            enableVibration(false)
            setSound(null, null)
            lockscreenVisibility = Notification.VISIBILITY_PRIVATE
        }
        notificationManager.createNotificationChannel(channel)
    }

    private fun updateNotification(profile: UserProfile) {
        runCatching { notificationManager.notify(NOTIFICATION_ID, buildNotification(profile)) }
    }

    private fun buildNotification(profile: UserProfile?): Notification {
        val paused = profile?.isPausedAt() ?: false
        val text = when {
            profile == null -> "Standort wird vorbereitet …"
            paused && profile.sharingMode == SharingMode.TIMED -> "Timer pausiert das Teilen. Tippe auf Fortsetzen."
            paused -> "Teilen ist pausiert. Tippe auf Fortsetzen."
            profile.sharingMode == SharingMode.TIMED -> "Timer aktiv. Dein Standort wird geteilt."
            else -> "Dein Standort wird mit deinen Squads geteilt."
        }
        val action = if (paused) ACTION_RESUME else ACTION_PAUSE
        val actionLabel = if (paused) "Fortsetzen" else "Pause"
        val actionIntent = Intent(this, LocationTrackingService::class.java).setAction(action)
        val actionPendingIntent = PendingIntent.getService(
            this,
            REQUEST_TOGGLE,
            actionIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val contentIntent = PendingIntent.getActivity(
            this,
            REQUEST_OPEN,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_location)
            .setContentTitle("SquadSpot")
            .setContentText(text)
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .addAction(0, actionLabel, actionPendingIntent)
            .build()
    }

    companion object {
        private const val TAG = "SquadSpotTracking"
        private const val CHANNEL_ID = "squadspot_location_tracking"
        private const val NOTIFICATION_ID = 4101
        private const val REQUEST_OPEN = 100
        private const val REQUEST_TOGGLE = 200
        private const val ACTION_START = "de.ariendev.squadspot.action.START_TRACKING"
        const val ACTION_PAUSE = "de.ariendev.squadspot.action.PAUSE_SHARING"
        const val ACTION_RESUME = "de.ariendev.squadspot.action.RESUME_SHARING"

        private const val MOVING_INTERVAL_MS = 10_000L
        private const val MOVING_MAX_DELAY_MS = 15_000L
        private const val STATIONARY_INTERVAL_MS = 120_000L
        private const val STATIONARY_TIMEOUT_MS = 5 * 60_000L
        private const val WIDGET_REFRESH_THROTTLE_MS = 45_000L

        fun start(context: Context) {
            runCatching {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, LocationTrackingService::class.java).setAction(ACTION_START),
                )
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, LocationTrackingService::class.java))
        }
    }
}
