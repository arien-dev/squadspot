package de.ariendev.squadspot.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.ariendev.squadspot.data.repository.LocationRepository
import de.ariendev.squadspot.service.LocationTrackingService
import de.ariendev.squadspot.ui.auth.AuthScreen
import de.ariendev.squadspot.ui.auth.OnboardingScreen
import de.ariendev.squadspot.ui.map.MapScreen
import de.ariendev.squadspot.ui.settings.SettingsScreen
import de.ariendev.squadspot.ui.squads.SquadsScreen
import de.ariendev.squadspot.ui.theme.LocalSquadColors
import kotlinx.coroutines.flow.StateFlow

@Composable
fun SquadSpotRoot(
    appViewModel: AppViewModel,
    deepLinkRequests: StateFlow<String?>,
    onDeepLinkConsumed: () -> Unit,
) {
    val appState by appViewModel.appState.collectAsStateWithLifecycle()
    val onboardingCompleted by appViewModel.onboardingCompleted.collectAsStateWithLifecycle()
    val pendingDeepLink by deepLinkRequests.collectAsStateWithLifecycle()
    val context = LocalContext.current

    LaunchedEffect(pendingDeepLink) {
        val squadId = pendingDeepLink
        if (squadId != null) {
            appViewModel.openDeepLink(squadId)
            onDeepLinkConsumed()
        }
    }

    val signedIn = appState is AppState.SignedIn
    LaunchedEffect(signedIn, onboardingCompleted) {
        val active = signedIn && onboardingCompleted == true &&
            LocationRepository.hasForegroundLocationPermission(context)
        if (active) {
            LocationTrackingService.start(context)
        } else {
            LocationTrackingService.stop(context)
        }
    }

    when {
        appState is AppState.Loading -> SplashScreen()
        appState is AppState.SignedOut -> AuthScreen()
        onboardingCompleted == null -> SplashScreen()
        onboardingCompleted == false -> OnboardingScreen(onDone = appViewModel::completeOnboarding)
        else -> MainScaffold(appViewModel = appViewModel)
    }
}

@Composable
private fun SplashScreen() {
    val colors = LocalSquadColors.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = "SQUADSPOT",
                style = MaterialTheme.typography.labelSmall,
                color = colors.textPrimary,
                fontWeight = FontWeight.ExtraBold,
            )
            Spacer(Modifier.height(20.dp))
            CircularProgressIndicator(
                modifier = Modifier.size(22.dp),
                strokeWidth = 2.dp,
                color = colors.textPrimary,
            )
        }
    }
}

private data class TabSpec(val tab: MainTab, val icon: ImageVector)

private val Tabs = listOf(
    TabSpec(MainTab.MAP, Icons.Outlined.Map),
    TabSpec(MainTab.SQUADS, Icons.Outlined.Groups),
    TabSpec(MainTab.SETTINGS, Icons.Outlined.Settings),
)

@Composable
private fun MainScaffold(appViewModel: AppViewModel) {
    val colors = LocalSquadColors.current
    val selectedTab by appViewModel.selectedTab.collectAsStateWithLifecycle()

    Scaffold(
        containerColor = colors.background,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = {
            NavigationBar(
                containerColor = colors.surfaceGlass,
                tonalElevation = 0.dp,
            ) {
                Tabs.forEach { spec ->
                    NavigationBarItem(
                        selected = selectedTab == spec.tab,
                        onClick = { appViewModel.selectTab(spec.tab) },
                        icon = { Icon(spec.icon, contentDescription = spec.tab.label) },
                        label = {
                            Text(
                                text = spec.tab.label,
                                style = MaterialTheme.typography.labelMedium,
                            )
                        },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = colors.textPrimary,
                            selectedTextColor = colors.textPrimary,
                            indicatorColor = colors.textPrimary.copy(alpha = 0.08f),
                            unselectedIconColor = colors.textSecondary,
                            unselectedTextColor = colors.textSecondary,
                        ),
                    )
                }
            }
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            when (selectedTab) {
                MainTab.MAP -> MapScreen(onOpenSquads = { appViewModel.selectTab(MainTab.SQUADS) })
                MainTab.SQUADS -> SquadsScreen()
                MainTab.SETTINGS -> SettingsScreen(onSignOut = appViewModel::signOut)
            }
        }
    }
}
