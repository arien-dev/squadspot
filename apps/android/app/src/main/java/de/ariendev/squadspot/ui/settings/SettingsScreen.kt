package de.ariendev.squadspot.ui.settings

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.ariendev.squadspot.data.model.MemberStatus
import de.ariendev.squadspot.data.model.SharingMode
import de.ariendev.squadspot.data.model.SharingPrecision
import de.ariendev.squadspot.data.model.UserProfile
import de.ariendev.squadspot.ui.components.ChoiceRow
import de.ariendev.squadspot.ui.components.ErrorBanner
import de.ariendev.squadspot.ui.components.GlassCard
import de.ariendev.squadspot.ui.components.InfoBanner
import de.ariendev.squadspot.ui.components.InitialsAvatar
import de.ariendev.squadspot.ui.components.PillSelector
import de.ariendev.squadspot.ui.components.PrimaryButton
import de.ariendev.squadspot.ui.components.ScreenTitle
import de.ariendev.squadspot.ui.components.SecondaryButton
import de.ariendev.squadspot.ui.components.SectionLabel
import de.ariendev.squadspot.ui.components.SquadTextField
import de.ariendev.squadspot.ui.components.StatusBadge
import de.ariendev.squadspot.ui.theme.LocalSquadColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun SettingsScreen(
    onSignOut: () -> Unit,
    viewModel: SettingsViewModel = hiltViewModel(),
) {
    val profile by viewModel.profile.collectAsStateWithLifecycle()
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalSquadColors.current
    val context = LocalContext.current
    var showDeleteDialog by remember { mutableStateOf(false) }
    var deletePassword by remember { mutableStateOf("") }

    val user = profile
    if (user == null) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(colors.background),
            contentAlignment = Alignment.Center,
        ) {
            CircularProgressIndicator(color = colors.textPrimary, strokeWidth = 2.dp)
        }
        return
    }

    val busy = state.isSaving || state.isDeleting
    val requiresPassword = viewModel.requiresPassword
    val pausedNow = user.isPausedAt()
    val modeChoice = ModeChoice.entries.first { it.forProfile(user) == it }
    val status = when {
        pausedNow -> MemberStatus.PAUSED
        else -> MemberStatus.LIVE
    }
    val statusLabel = when {
        pausedNow && user.sharingMode == SharingMode.TIMED -> "Timer pausiert"
        pausedNow -> "Pausiert"
        user.sharingMode == SharingMode.TIMED && user.sharingPausedUntil != null ->
            "Live · Timer bis ${formatClock(user.sharingPausedUntil)}"
        else -> "Live"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenTitle(
            title = "Einstellungen",
            subtitle = "Modus, Präzision und Konto.",
        )

        if (state.error != null) ErrorBanner(state.error.orEmpty())
        if (state.info != null) InfoBanner(state.info.orEmpty())

        GlassCard(contentPadding = 18.dp) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                InitialsAvatar(initials = user.initials, size = 56.dp)
                Spacer(Modifier.padding(horizontal = 7.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = user.displayName,
                        style = MaterialTheme.typography.titleLarge,
                        color = colors.textPrimary,
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = user.email,
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.textSecondary,
                        maxLines = 1,
                    )
                }
                StatusBadge(status = status, text = statusLabel)
            }
        }

        GlassCard(contentPadding = 18.dp) {
            SectionLabel("SCHNELLER STOPP")
            Spacer(Modifier.height(8.dp))
            Text(
                text = if (pausedNow) "Teilen ist gestoppt" else "Alle teilen stoppen",
                style = MaterialTheme.typography.titleLarge,
                color = colors.textPrimary,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = if (pausedNow) {
                    "Dein Standort ist für andere entfernt. Setze das Teilen fort, wenn du wieder sichtbar sein willst."
                } else {
                    "Ein Tipp beendet das Teilen für alle Squads. Dein Standort-Dokument wird sofort gelöscht."
                },
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (pausedNow) "Teilen fortsetzen" else "Alle teilen stoppen",
                onClick = viewModel::togglePanic,
                loading = state.isSaving,
                enabled = !busy,
            )
        }

        GlassCard(contentPadding = 18.dp) {
            SectionLabel("TEILEN")
            Spacer(Modifier.height(10.dp))
            PillSelector(
                options = ModeChoice.entries,
                selected = modeChoice,
                label = { it.label },
                onSelect = { choice ->
                    when (choice) {
                        ModeChoice.LIVE -> if (modeChoice != ModeChoice.LIVE) viewModel.resumeSharing()
                        ModeChoice.PAUSED -> if (modeChoice != ModeChoice.PAUSED) viewModel.pauseAll()
                        ModeChoice.TIMER -> viewModel.startOneHourTimer()
                    }
                },
                enabled = !busy,
            )
            Spacer(Modifier.height(10.dp))
            Text(
                text = modeDescription(user),
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
        }

        GlassCard(contentPadding = 18.dp) {
            SectionLabel("PRÄZISION")
            Spacer(Modifier.height(10.dp))
            ChoiceRow(
                title = "Präzise",
                description = "Exakter Standort für deinen Squad.",
                selected = user.sharingPrecision == SharingPrecision.PRECISE,
                onClick = { viewModel.setPrecision(SharingPrecision.PRECISE) },
                enabled = !busy,
            )
            Spacer(Modifier.height(8.dp))
            ChoiceRow(
                title = "Grob",
                description = "Auf zwei Nachkommastellen gerundet (ca. 1 km). Dein Standort wird vor dem Upload gerundet.",
                selected = user.sharingPrecision == SharingPrecision.COARSE,
                onClick = { viewModel.setPrecision(SharingPrecision.COARSE) },
                enabled = !busy,
            )
        }

        GlassCard(contentPadding = 18.dp) {
            SectionLabel("AKKU & HINTERGRUND")
            Spacer(Modifier.height(8.dp))
            Text(
                text = "Immer erreichbar",
                style = MaterialTheme.typography.titleLarge,
                color = colors.textPrimary,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Android kann die Standortverfolgung im Hintergrund stoppen. Wenn dein Squad dich auch bei geschlossener App sehen soll, erlaube SquadSpot, die Akku-Optimierung zu umgehen, und aktiviere „Im Hintergrund zulassen“.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
            Spacer(Modifier.height(14.dp))
            SecondaryButton(
                text = "Akku-Einstellungen öffnen",
                onClick = { openBatterySettings(context) },
                enabled = true,
            )
        }

        GlassCard(contentPadding = 18.dp) {
            SectionLabel("DATENSCHUTZ")
            Spacer(Modifier.height(8.dp))
            Text(
                text = "Dein Standort wird nur mit Mitgliedern deiner Squads geteilt. Pausieren entfernt ihn sofort. Ohne Update wird er nach 24 Stunden unsichtbar und automatisch gelöscht. Es gibt keine Werbung und keinen Verkauf von Standortdaten.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
        }

        GlassCard(contentPadding = 18.dp) {
            SectionLabel("KONTO")
            Spacer(Modifier.height(10.dp))
            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("E-Mail", style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
                    Text(user.email, style = MaterialTheme.typography.labelLarge, color = colors.textPrimary)
                }
            }
            Spacer(Modifier.height(14.dp))
            SecondaryButton(
                text = "Abmelden",
                onClick = onSignOut,
                enabled = !busy,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(6.dp))
            TextButton(
                onClick = {
                    deletePassword = ""
                    showDeleteDialog = true
                },
                enabled = !busy,
            ) {
                Text(
                    text = "Account löschen",
                    color = colors.error,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                )
            }
        }

        Spacer(Modifier.height(8.dp))
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { if (!state.isDeleting) showDeleteDialog = false },
            containerColor = colors.surface,
            titleContentColor = colors.textPrimary,
            textContentColor = colors.textSecondary,
            title = { Text("Account löschen?", style = MaterialTheme.typography.titleLarge) },
            text = {
                Column {
                    Text(
                        text = "Dein Profil, dein Standort und deine Squad-Mitgliedschaften werden dauerhaft gelöscht. Bei Squads mit weiteren Mitgliedern geht die Owner-Rolle über. Das kann nicht rückgängig gemacht werden.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.textSecondary,
                    )
                    Spacer(Modifier.height(14.dp))
                    if (requiresPassword) {
                        SquadTextField(
                            value = deletePassword,
                            onValueChange = { deletePassword = it },
                            label = "Passwort bestätigen",
                            enabled = !state.isDeleting,
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                                keyboardType = KeyboardType.Password,
                                imeAction = ImeAction.Done,
                            ),
                        )
                    } else {
                        Text(
                            text = "Dein Konto ist mit Google verknüpft. Beim Löschen wird die Verbindung zu Google getrennt.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = colors.textSecondary,
                        )
                    }
                    if (state.error != null) {
                        Spacer(Modifier.height(10.dp))
                        ErrorBanner(state.error.orEmpty())
                    }
                }
            },
            confirmButton = {
                TextButton(
                    onClick = { viewModel.deleteAccount(deletePassword) },
                    enabled = !state.isDeleting && (!requiresPassword || deletePassword.isNotEmpty()),
                ) {
                    Text(
                        text = if (state.isDeleting) "Löscht …" else "Endgültig löschen",
                        color = colors.error,
                        fontWeight = FontWeight.Bold,
                    )
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { showDeleteDialog = false },
                    enabled = !state.isDeleting,
                ) {
                    Text("Abbrechen", color = colors.textSecondary)
                }
            },
        )
    }
}

private fun modeDescription(user: UserProfile): String {
    val now = System.currentTimeMillis()
    return when (user.sharingMode) {
        SharingMode.LIVE -> "Dein Standort wird live geteilt, solange du nicht pausierst."
        SharingMode.PAUSED -> "Du teilst nichts. Andere sehen nur, dass du pausiert hast."
        SharingMode.TIMED -> {
            val until = user.sharingPausedUntil
            if (until != null && until > now) {
                "Der Timer läuft bis ${formatClock(until)}. Bis dahin ist dein Standort entfernt, danach teilst du wieder live."
            } else {
                "Der Timer ist abgelaufen. Du teilst wieder live – wähle „1 Stunde“, um erneut zu pausieren."
            }
        }
    }
}

private fun formatClock(timestampMs: Long): String =
    SimpleDateFormat("HH:mm", Locale.GERMANY).format(Date(timestampMs))

private fun openBatterySettings(context: Context) {
    runCatching {
        context.startActivity(
            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
    }.onFailure {
        runCatching {
            context.startActivity(
                Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:${context.packageName}"),
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            )
        }
    }
}
