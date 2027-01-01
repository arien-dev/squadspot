package de.ariendev.squadspot.ui.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusManager
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.ariendev.squadspot.ui.components.ErrorBanner
import de.ariendev.squadspot.ui.components.GlassCard
import de.ariendev.squadspot.ui.components.InfoBanner
import de.ariendev.squadspot.ui.components.PillSelector
import de.ariendev.squadspot.ui.components.PrimaryButton
import de.ariendev.squadspot.ui.components.SecondaryButton
import de.ariendev.squadspot.ui.components.SquadTextField
import de.ariendev.squadspot.ui.theme.LocalSquadColors

@Composable
fun AuthScreen(viewModel: AuthViewModel = hiltViewModel()) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalSquadColors.current
    val focusManager = LocalFocusManager.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .systemBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 28.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(10.dp)
                    .clip(CircleShape)
                    .background(colors.liveAccent),
            )
            Spacer(Modifier.size(8.dp))
            Text(
                text = "SQUADSPOT",
                style = MaterialTheme.typography.labelSmall,
                color = colors.textPrimary,
                fontWeight = FontWeight.Bold,
            )
        }

        Spacer(Modifier.height(48.dp))
        Text(
            text = "Wo ist\ndein Squad?",
            style = MaterialTheme.typography.displaySmall,
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(12.dp))
        Text(
            text = "Live-Standorte für deine Leute. Präzise, pausierbar und ohne Lärm.",
            style = MaterialTheme.typography.bodyLarge,
            color = colors.textSecondary,
        )

        Spacer(Modifier.height(32.dp))
        PillSelector(
            options = AuthMode.entries,
            selected = state.mode,
            label = { if (it == AuthMode.LOGIN) "Anmelden" else "Registrieren" },
            onSelect = viewModel::setMode,
            enabled = !state.isLoading,
        )

        Spacer(Modifier.height(16.dp))
        GlassCard(contentPadding = 20.dp) {
            SecondaryButton(
                text = "Mit Google anmelden",
                onClick = viewModel::signInWithGoogle,
                enabled = !state.isLoading,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(10.dp))
            Text(
                text = "ODER MIT E-MAIL",
                style = MaterialTheme.typography.labelSmall,
                color = colors.textTertiary,
                fontWeight = FontWeight.Bold,
            )
            Spacer(Modifier.height(10.dp))
            if (state.mode == AuthMode.REGISTER) {
                SquadTextField(
                    value = state.displayName,
                    onValueChange = viewModel::onDisplayNameChange,
                    label = "Anzeigename",
                    enabled = !state.isLoading,
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.Words,
                        imeAction = ImeAction.Next,
                    ),
                )
                Spacer(Modifier.height(12.dp))
            }
            SquadTextField(
                value = state.email,
                onValueChange = viewModel::onEmailChange,
                label = "E-Mail",
                enabled = !state.isLoading,
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Email,
                    imeAction = ImeAction.Next,
                ),
            )
            Spacer(Modifier.height(12.dp))
            SquadTextField(
                value = state.password,
                onValueChange = viewModel::onPasswordChange,
                label = if (state.mode == AuthMode.REGISTER) "Passwort (mind. 8 Zeichen)" else "Passwort",
                enabled = !state.isLoading,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Password,
                    imeAction = ImeAction.Done,
                ),
                keyboardActions = KeyboardActions(
                    onDone = {
                        focusManager.clearFocus()
                        viewModel.submit()
                    },
                ),
            )

            if (state.error != null) {
                Spacer(Modifier.height(14.dp))
                ErrorBanner(state.error.orEmpty())
            }
            if (state.info != null) {
                Spacer(Modifier.height(14.dp))
                InfoBanner(state.info.orEmpty())
            }

            Spacer(Modifier.height(18.dp))
            PrimaryButton(
                text = if (state.mode == AuthMode.LOGIN) "Anmelden" else "Konto erstellen",
                onClick = {
                    focusManager.clearFocus()
                    viewModel.submit()
                },
                loading = state.isLoading,
            )

            if (state.mode == AuthMode.LOGIN) {
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                ) {
                    TextButton(
                        onClick = viewModel::sendPasswordReset,
                        enabled = !state.isLoading,
                        colors = ButtonDefaults.textButtonColors(contentColor = colors.textSecondary),
                    ) {
                        Text("Passwort vergessen?", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }

        Spacer(Modifier.height(24.dp))
        Text(
            text = "Dein Standort wird nur mit deinen Squads geteilt. Pausieren stoppt das Teilen sofort. Ohne Update verschwindet dein Standort nach 24 Stunden.",
            style = MaterialTheme.typography.bodyMedium,
            color = colors.textSecondary,
        )
    }
}
