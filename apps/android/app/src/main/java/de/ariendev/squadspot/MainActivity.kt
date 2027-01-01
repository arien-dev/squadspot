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
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.handleDeeplinks
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    @Inject
    lateinit var supabase: SupabaseClient

    private val appViewModel: AppViewModel by viewModels()
    private val deepLinkRequests = MutableStateFlow<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        handleAuthRedirect(intent)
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
        handleAuthRedirect(intent)
        handleDeepLink(intent)
    }

    /** Completes the Supabase OAuth login ("Mit Google anmelden"). */
    private fun handleAuthRedirect(intent: Intent?) {
        val data = intent?.data ?: return
        if (data.scheme == "squadspot" && data.host == "login-callback") {
            supabase.handleDeeplinks(intent)
        }
    }

    private fun handleDeepLink(intent: Intent?) {
        if (intent == null) return
        val fromUri = intent.data
            ?.takeIf { it.scheme == DeepLinks.SCHEME && it.host == DeepLinks.HOST_SQUAD }
            ?.lastPathSegment
        val direct = intent.getStringExtra(DeepLinks.EXTRA_SQUAD_ID)
        val squadId = fromUri?.takeIf { it.isNotBlank() }
            ?: direct?.takeIf { it.isNotBlank() }
        if (squadId != null) deepLinkRequests.value = squadId
    }
}
