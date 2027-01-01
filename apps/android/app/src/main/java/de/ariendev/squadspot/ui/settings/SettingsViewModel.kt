package de.ariendev.squadspot.ui.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.remote.toUserMessage
import de.ariendev.squadspot.data.repository.AuthRepository
import de.ariendev.squadspot.data.repository.LocationRepository
import de.ariendev.squadspot.data.repository.SquadRepository
import de.ariendev.squadspot.data.repository.WidgetRefresher
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class ModeChoice(val label: String) {
    LIVE("Live"),
    PAUSED("Pausiert"),
    TIMER("1 Stunde"),
}

data class SettingsUiState(
    val isSaving: Boolean = false,
    val isDeleting: Boolean = false,
    val error: String? = null,
    val info: String? = null,
)

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class SettingsViewModel @Inject constructor(
    private val auth: AuthDataSource,
    private val authRepository: AuthRepository,
    private val squadRepository: SquadRepository,
    private val locationRepository: LocationRepository,
    private val widgetRefresher: WidgetRefresher,
) : ViewModel() {

    /** Google-only accounts have no password for re-authentication. */
    val requiresPassword: Boolean
        get() = auth.hasEmailIdentity

    val profile: StateFlow<UserProfile?> = auth.authStateFlow()
        .flatMapLatest { uid ->
            if (uid == null) flowOf(null) else squadRepository.profileFlow(uid)
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    private val _uiState = MutableStateFlow(SettingsUiState())
    val uiState: StateFlow<SettingsUiState> = _uiState.asStateFlow()

    fun togglePanic() {
        val profile = profile.value ?: return
        if (profile.isPausedAt()) resumeSharing() else pauseAll()
    }

    fun pauseAll() = runSettingAction("Teilen gestoppt. Dein Standort ist für andere entfernt.") {
        squadRepository.setSharingMode(SharingMode.PAUSED, null)
        locationRepository.deleteOwnLocation()
    }

    fun resumeSharing() = runSettingAction("Teilen ist wieder live.") {
        squadRepository.setSharingMode(SharingMode.LIVE, null)
    }

    fun startOneHourTimer() = runSettingAction("Timer gestartet: 1 Stunde.") {
        val until = System.currentTimeMillis() + 60 * 60 * 1000L
        squadRepository.setSharingMode(SharingMode.TIMED, until)
        locationRepository.deleteOwnLocation()
    }

    fun setPrecision(precision: SharingPrecision) {
        val current = profile.value
        if (current?.sharingPrecision == precision) return
        runSettingAction(
            if (precision == SharingPrecision.COARSE) {
                "Grobe Präzision aktiv. Neue Standorte werden auf zwei Nachkommastellen gerundet."
            } else {
                "Präzise Standorte aktiv."
            },
        ) {
            squadRepository.setSharingPrecision(precision)
        }
    }

    fun deleteAccount(password: String) {
        if (_uiState.value.isDeleting) return
        if (requiresPassword && password.isEmpty()) {
            _uiState.update { it.copy(error = "Bitte gib dein Passwort ein.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isDeleting = true, error = null, info = null) }
            runCatching { authRepository.deleteAccount(password) }
                .onFailure { throwable ->
                    _uiState.update { it.copy(isDeleting = false, error = throwable.toUserMessage()) }
                }
        }
    }

    private fun runSettingAction(successMessage: String, block: suspend () -> Unit) {
        val state = _uiState.value
        if (state.isSaving || state.isDeleting) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSaving = true, error = null, info = null) }
            runCatching {
                block()
                // Re-publish with the new mode/precision/squad IDs. While
                // paused this removes the document; a stale fix older than two
                // minutes is never uploaded as fresh.
                runCatching { locationRepository.refreshPublishedState() }
                runCatching { widgetRefresher.refresh() }
            }.onSuccess {
                _uiState.update { it.copy(isSaving = false, info = successMessage) }
            }.onFailure { throwable ->
                _uiState.update { it.copy(isSaving = false, error = throwable.toUserMessage()) }
            }
        }
    }
}

fun ModeChoice.forProfile(profile: UserProfile): ModeChoice = when (profile.sharingMode) {
    SharingMode.LIVE -> ModeChoice.LIVE
    SharingMode.PAUSED -> ModeChoice.PAUSED
    SharingMode.TIMED -> ModeChoice.TIMER
}
