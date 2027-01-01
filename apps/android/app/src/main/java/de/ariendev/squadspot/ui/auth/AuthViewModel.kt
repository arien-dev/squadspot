package de.ariendev.squadspot.ui.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import de.ariendev.squadspot.data.remote.toUserMessage
import de.ariendev.squadspot.data.repository.AuthRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class AuthMode { LOGIN, REGISTER }

data class AuthUiState(
    val mode: AuthMode = AuthMode.LOGIN,
    val displayName: String = "",
    val email: String = "",
    val password: String = "",
    val isLoading: Boolean = false,
    val error: String? = null,
    val info: String? = null,
)

@HiltViewModel
class AuthViewModel @Inject constructor(
    private val authRepository: AuthRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState = _uiState.asStateFlow()

    fun setMode(mode: AuthMode) {
        _uiState.update { it.copy(mode = mode, error = null, info = null) }
    }

    fun onDisplayNameChange(value: String) {
        _uiState.update { it.copy(displayName = value.take(60), error = null, info = null) }
    }

    fun onEmailChange(value: String) {
        _uiState.update { it.copy(email = value.trim(), error = null, info = null) }
    }

    fun onPasswordChange(value: String) {
        _uiState.update { it.copy(password = value, error = null, info = null) }
    }

    fun submit() {
        val state = _uiState.value
        if (state.isLoading) return
        val validationError = when {
            state.email.isBlank() || !state.email.contains("@") || !state.email.contains(".") ->
                "Bitte gib eine gültige E-Mail-Adresse ein."
            state.mode == AuthMode.REGISTER && state.displayName.trim().length < 2 ->
                "Der Anzeigename braucht mindestens 2 Zeichen."
            state.mode == AuthMode.REGISTER && state.password.length < 8 ->
                "Das Passwort braucht mindestens 8 Zeichen."
            state.mode == AuthMode.LOGIN && state.password.isEmpty() ->
                "Bitte gib dein Passwort ein."
            else -> null
        }
        if (validationError != null) {
            _uiState.update { it.copy(error = validationError) }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null, info = null) }
            runCatching {
                if (state.mode == AuthMode.LOGIN) {
                    authRepository.signIn(state.email, state.password)
                } else {
                    authRepository.register(state.displayName, state.email, state.password)
                }
            }.onFailure { throwable ->
                _uiState.update { it.copy(isLoading = false, error = throwable.toUserMessage()) }
            }
        }
    }

    fun signInWithGoogle() {
        if (_uiState.value.isLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null, info = null) }
            runCatching { authRepository.signInWithGoogle() }
                .onSuccess { _uiState.update { it.copy(isLoading = false) } }
                .onFailure { throwable ->
                    _uiState.update { it.copy(isLoading = false, error = throwable.toUserMessage()) }
                }
        }
    }

    fun sendPasswordReset() {
        val email = _uiState.value.email
        if (email.isBlank() || !email.contains("@")) {
            _uiState.update { it.copy(error = "Gib zuerst deine E-Mail-Adresse ein.", info = null) }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null, info = null) }
            runCatching { authRepository.sendPasswordReset(email) }
                .onSuccess {
                    _uiState.update {
                        it.copy(isLoading = false, info = "Wenn die Adresse existiert, ist eine Mail zum Zurücksetzen unterwegs.")
                    }
                }
                .onFailure { throwable ->
                    _uiState.update { it.copy(isLoading = false, error = throwable.toUserMessage()) }
                }
        }
    }
}
