package de.ariendev.squadspot.ui.squads

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import de.ariendev.squadspot.data.model.Squad
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.remote.toUserMessage
import de.ariendev.squadspot.data.repository.LocalPreferences
import de.ariendev.squadspot.data.repository.LocationRepository
import de.ariendev.squadspot.data.repository.SquadRepository
import de.ariendev.squadspot.data.repository.WidgetRefresher
import de.ariendev.squadspot.domain.usecase.InviteCodes
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.Locale
import javax.inject.Inject

enum class SquadAction { CREATE, JOIN, LEAVE }

data class SquadsUiState(
    val newSquadName: String = "",
    val inviteCodeInput: String = "",
    val pending: SquadAction? = null,
    val error: String? = null,
    val info: String? = null,
)

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class SquadsViewModel @Inject constructor(
    private val auth: AuthDataSource,
    private val squadRepository: SquadRepository,
    private val locationRepository: LocationRepository,
    private val widgetRefresher: WidgetRefresher,
    private val localPreferences: LocalPreferences,
) : ViewModel() {

    val currentUid: StateFlow<String?> = auth.authStateFlow()
        .stateIn(viewModelScope, SharingStarted.Eagerly, auth.currentUid)

    val squads: StateFlow<List<Squad>> = auth.authStateFlow()
        .flatMapLatest { uid ->
            if (uid == null) flowOf(emptyList()) else squadRepository.squadsFlow(uid)
        }
        .catch { emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _uiState = MutableStateFlow(SquadsUiState())
    val uiState: StateFlow<SquadsUiState> = _uiState.asStateFlow()

    fun onNewSquadNameChange(value: String) {
        _uiState.update { it.copy(newSquadName = value.take(60), error = null, info = null) }
    }

    fun onInviteCodeChange(raw: String) {
        val filtered = InviteCodes.normalize(raw)
            .filter { it.isLetterOrDigit() }
            .take(6)
        _uiState.update { it.copy(inviteCodeInput = filtered, error = null, info = null) }
    }

    fun createSquad() {
        if (_uiState.value.pending != null) return
        val name = _uiState.value.newSquadName.trim()
        if (name.isEmpty()) {
            _uiState.update { it.copy(error = "Gib deinem Squad einen Namen.", info = null) }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(pending = SquadAction.CREATE, error = null, info = null) }
            runCatching { squadRepository.createSquad(name) }
                .onSuccess { squad ->
                    localPreferences.setSelectedSquadId(squad.squadId)
                    runCatching { locationRepository.refreshPublishedState(allowStaleLastKnown = true) }
                    runCatching { widgetRefresher.refresh() }
                    _uiState.update {
                        it.copy(
                            pending = null,
                            newSquadName = "",
                            info = "Squad „${squad.name}“ erstellt. Teile den Code ${squad.inviteCode}.",
                        )
                    }
                }
                .onFailure { throwable ->
                    _uiState.update { it.copy(pending = null, error = throwable.toUserMessage()) }
                }
        }
    }

    fun joinSquad() {
        if (_uiState.value.pending != null) return
        val code = _uiState.value.inviteCodeInput
        if (!InviteCodes.isValid(code)) {
            _uiState.update { it.copy(error = "Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).", info = null) }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(pending = SquadAction.JOIN, error = null, info = null) }
            runCatching { squadRepository.joinSquad(code) }
                .onSuccess { squad ->
                    localPreferences.setSelectedSquadId(squad.squadId)
                    runCatching { locationRepository.refreshPublishedState(allowStaleLastKnown = true) }
                    runCatching { widgetRefresher.refresh() }
                    _uiState.update {
                        it.copy(
                            pending = null,
                            inviteCodeInput = "",
                            info = "Du bist Squad „${squad.name}“ beigetreten.",
                        )
                    }
                }
                .onFailure { throwable ->
                    _uiState.update { it.copy(pending = null, error = throwable.toUserMessage()) }
                }
        }
    }

    fun leaveSquad(squadId: String) {
        if (_uiState.value.pending != null) return
        viewModelScope.launch {
            _uiState.update { it.copy(pending = SquadAction.LEAVE, error = null, info = null) }
            runCatching { squadRepository.leaveSquad(squadId) }
                .onSuccess {
                    if (localPreferences.selectedSquadIdOnce() == squadId) {
                        localPreferences.setSelectedSquadId(null)
                    }
                    runCatching { locationRepository.refreshPublishedState(allowStaleLastKnown = true) }
                    runCatching { widgetRefresher.refresh() }
                    _uiState.update {
                        it.copy(
                            pending = null,
                            info = "Squad verlassen.",
                        )
                    }
                }
                .onFailure { throwable ->
                    _uiState.update { it.copy(pending = null, error = throwable.toUserMessage()) }
                }
        }
    }
}

fun formatInviteCodeForInput(raw: String): String =
    raw.uppercase(Locale.ROOT).filter { it.isLetterOrDigit() }.take(6)
