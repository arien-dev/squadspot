package de.ariendev.squadspot

import android.app.Application
import dagger.hilt.android.HiltAndroidApp
import de.ariendev.squadspot.service.NotificationChannels
import de.ariendev.squadspot.widget.WidgetRefreshWorker

@HiltAndroidApp
class SquadSpotApp : Application() {
    override fun onCreate() {
        super.onCreate()
        NotificationChannels.ensureUpdatesChannel(this)
        WidgetRefreshWorker.schedule(this)
    }
}
