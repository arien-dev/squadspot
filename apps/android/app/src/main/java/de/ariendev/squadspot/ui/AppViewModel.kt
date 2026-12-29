package de.ariendev.squadspot.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.data.repository.AuthRepository
import de.ariendev.squadspot.data.repository.LocalPreferences
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class MainTab(val label: String) {
    MAP("Karte"),
    SQUADS("Squads"),
    SETTINGS("Einstellungen"),
}

sealed interface AppState {
    data object Loading : AppState
    data object SignedOut : AppState
    data class SignedIn(val profile: UserProfile) : AppState
}

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class AppViewModel @Inject constructor(
    private val authRepository: AuthRepository,
    private val localPreferences: LocalPreferences,
) : ViewModel() {

    val appState: StateFlow<AppState> = authRepository.observeAuthState()
        .flatMapLatest { uid ->
            if (uid == null) {
                flowOf(AppState.SignedOut)
            } else {
                authRepository.observeProfile(uid)
                    .map<UserProfile?, AppState> { profile ->
                        if (profile == null) AppState.Loading else AppState.SignedIn(profile)
                    }
                    .onStart { emit(AppState.Loading) }
            }
        }
        .catch { emit(AppState.Loading) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, AppState.Loading)

    val onboardingCompleted: StateFlow<Boolean?> = localPreferences.onboardingCompleted
        .map { it as Boolean? }
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    init {
        // Keep the FCM token on the profile for users who were already signed
        // in when the app process started.
        viewModelScope.launch {
            authRepository.observeAuthState().collect { uid ->
                if (uid != null) authRepository.syncCurrentFcmToken()
            }
        }
    }

    private val _selectedTab = MutableStateFlow(MainTab.MAP)
    val selectedTab: StateFlow<MainTab> = _selectedTab.asStateFlow()

    fun selectTab(tab: MainTab) {
        _selectedTab.value = tab
    }

    fun completeOnboarding() {
        viewModelScope.launch { localPreferences.setOnboardingCompleted(true) }
    }

    fun openDeepLink(squadId: String) {
        if (squadId.isBlank()) return
        viewModelScope.launch {
            localPreferences.setSelectedSquadId(squadId)
            _selectedTab.value = MainTab.MAP
        }
    }

    fun signOut() {
        viewModelScope.launch { runCatching { authRepository.signOut() } }
    }
}
