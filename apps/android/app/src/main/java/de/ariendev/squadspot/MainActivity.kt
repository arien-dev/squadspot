package de.ariendev.squadspot

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import dagger.hilt.android.AndroidEntryPoint
import de.ariendev.squadspot.data.model.DeepLinks
import de.ariendev.squadspot.ui.AppViewModel
import de.ariendev.squadspot.ui.SquadSpotRoot
import de.ariendev.squadspot.ui.theme.SquadSpotTheme
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    private val appViewModel: AppViewModel by viewModels()
    private val deepLinkRequests = MutableStateFlow<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        handleDeepLink(intent)
        setContent {
            SquadSpotTheme {
                SquadSpotRoot(
                    appViewModel = appViewModel,
                    deepLinkRequests = deepLinkRequests.asStateFlow(),
                    onDeepLinkConsumed = { deepLinkRequests.value = null },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleDeepLink(intent)
    }

    private fun handleDeepLink(intent: Intent?) {
        if (intent == null) return
        val fromUri = intent.data
            ?.takeIf { it.scheme == DeepLinks.SCHEME && it.host == DeepLinks.HOST_SQUAD }
            ?.lastPathSegment
        // FCM system notifications put the data payload into the launch extras.
        val fromFcm = intent.getStringExtra("squadId") ?: intent.getStringExtra("squad_id")
        val direct = intent.getStringExtra(DeepLinks.EXTRA_SQUAD_ID)
        val squadId = fromUri?.takeIf { it.isNotBlank() }
            ?: direct?.takeIf { it.isNotBlank() }
            ?: fromFcm?.takeIf { it.isNotBlank() }
        if (squadId != null) deepLinkRequests.value = squadId
    }
}
