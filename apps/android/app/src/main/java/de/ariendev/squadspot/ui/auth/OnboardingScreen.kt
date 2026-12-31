package de.ariendev.squadspot.ui.auth

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import de.ariendev.squadspot.ui.components.DividerLine
import de.ariendev.squadspot.ui.components.GlassCard
import de.ariendev.squadspot.ui.components.PrimaryButton
import de.ariendev.squadspot.ui.components.SectionLabel
import de.ariendev.squadspot.ui.components.SecondaryButton
import de.ariendev.squadspot.ui.theme.LocalSquadColors

@Composable
fun OnboardingScreen(onDone: () -> Unit) {
    val context = LocalContext.current
    val colors = LocalSquadColors.current

    var hasForeground by remember { mutableStateOf(hasForegroundLocation(context)) }
    var hasBackground by remember { mutableStateOf(hasBackgroundLocation(context)) }
    var hasNotifications by remember { mutableStateOf(hasNotificationPermission(context)) }

    val foregroundLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) {
        hasForeground = hasForegroundLocation(context)
        hasBackground = hasBackgroundLocation(context)
    }
    val backgroundLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) {
        hasForeground = hasForegroundLocation(context)
        hasBackground = hasBackgroundLocation(context)
    }
    val notificationLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) {
        hasNotifications = hasNotificationPermission(context)
    }

    LifecycleResumeEffect(Unit) {
        hasForeground = hasForegroundLocation(context)
        hasBackground = hasBackgroundLocation(context)
        hasNotifications = hasNotificationPermission(context)
        onPauseOrDispose { }
    }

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

        Spacer(Modifier.height(36.dp))
        Text(
            text = "Dein Squad.\nDein Standort.\nDeine Regeln.",
            style = MaterialTheme.typography.displaySmall,
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(12.dp))
        Text(
            text = "SquadSpot zeigt deinen Freunden, wo du gerade bist – nur solange du es willst. Standorte werden nie an Dritte verkauft und nie für Werbung genutzt.",
            style = MaterialTheme.typography.bodyLarge,
            color = colors.textSecondary,
        )

        Spacer(Modifier.height(24.dp))
        GlassCard(contentPadding = 20.dp) {
            SectionLabel("SO FUNKTIONIERT'S")
            Spacer(Modifier.height(12.dp))
            PrincipleRow("01", "Squad wählen", "Du teilst nur mit Mitgliedern deiner Squads. Jeder Squad hat einen sechsstelligen Invite-Code.")
            Spacer(Modifier.height(12.dp))
            PrincipleRow("02", "Modus bestimmen", "Live, pausiert oder mit Timer. „Alle teilen stoppen“ löscht deinen Standort sofort.")
            Spacer(Modifier.height(12.dp))
            PrincipleRow("03", "Präzision wählen", "Präzise oder grob (auf zwei Nachkommastellen gerundet, etwa 1 km).")
        }

        Spacer(Modifier.height(16.dp))
        GlassCard(contentPadding = 20.dp) {
            SectionLabel("BERECHTIGUNGEN")
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Wir fragen Schritt für Schritt. Du entscheidest, ob du Hintergrund-Zugriff erlaubst.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
            Spacer(Modifier.height(16.dp))

            PermissionStep(
                number = "1",
                title = "Standort (während der Nutzung)",
                description = "Nötig, um deinen Standort zu ermitteln und mit deinen Squads zu teilen.",
                granted = hasForeground,
                buttonLabel = if (hasForeground) "Erteilt" else "Erlauben",
                buttonEnabled = !hasForeground,
                onRequest = {
                    foregroundLauncher.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                        ),
                    )
                },
            )
            Spacer(Modifier.height(12.dp))
            DividerLine()
            Spacer(Modifier.height(12.dp))
            PermissionStep(
                number = "2",
                title = "Standort im Hintergrund",
                description = "Optional: Damit dein Squad dich auch bei geschlossener App sieht. Wähle im Systemdialog „Immer zulassen“.",
                granted = hasBackground,
                buttonLabel = if (hasBackground) "Erteilt" else "Immer zulassen",
                buttonEnabled = hasForeground && !hasBackground,
                onRequest = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        backgroundLauncher.launch(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                    }
                },
            )
            Spacer(Modifier.height(12.dp))
            DividerLine()
            Spacer(Modifier.height(12.dp))
            PermissionStep(
                number = "3",
                title = "Benachrichtigungen",
                description = "Für den dezenten, dauerhaften Hinweis „Standort wird geteilt“ und Squad-Updates.",
                granted = hasNotifications,
                buttonLabel = if (hasNotifications) "Erteilt" else "Erlauben",
                buttonEnabled = !hasNotifications && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU,
                onRequest = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                },
            )
        }

        Spacer(Modifier.height(24.dp))
        PrimaryButton(text = "Weiter", onClick = onDone)
        Spacer(Modifier.height(4.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.Center,
        ) {
            TextButton(
                onClick = onDone,
                colors = ButtonDefaults.textButtonColors(contentColor = colors.textSecondary),
            ) {
                Text(
                    text = if (hasForeground) "Später einrichten" else "Ohne Standortberechtigung fortfahren",
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
    }
}

@Composable
private fun PrincipleRow(number: String, title: String, body: String) {
    val colors = LocalSquadColors.current
    Row(verticalAlignment = Alignment.Top) {
        Text(
            text = number,
            style = MaterialTheme.typography.labelMedium,
            color = colors.textSecondary,
            modifier = Modifier.padding(top = 2.dp),
        )
        Spacer(Modifier.size(12.dp))
        Column {
            Text(text = title, style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
            Spacer(Modifier.height(2.dp))
            Text(text = body, style = MaterialTheme.typography.bodyMedium, color = colors.textSecondary)
        }
    }
}

@Composable
private fun PermissionStep(
    number: String,
    title: String,
    description: String,
    granted: Boolean,
    buttonLabel: String,
    buttonEnabled: Boolean,
    onRequest: () -> Unit,
) {
    val colors = LocalSquadColors.current
    Column {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = number,
                style = MaterialTheme.typography.labelMedium,
                color = colors.textSecondary,
            )
            Spacer(Modifier.size(10.dp))
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = colors.textPrimary,
                modifier = Modifier.weight(1f),
            )
            if (granted) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(colors.liveAccent),
                )
            }
        }
        Spacer(Modifier.height(4.dp))
        Text(
            text = description,
            style = MaterialTheme.typography.bodyMedium,
            color = colors.textSecondary,
        )
        Spacer(Modifier.height(10.dp))
        SecondaryButton(
            text = buttonLabel,
            onClick = onRequest,
            enabled = buttonEnabled,
        )
    }
}

private fun hasForegroundLocation(context: Context): Boolean {
    val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
    val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION)
    return fine == PackageManager.PERMISSION_GRANTED || coarse == PackageManager.PERMISSION_GRANTED
}

private fun hasBackgroundLocation(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true
    return ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION) ==
        PackageManager.PERMISSION_GRANTED
}

private fun hasNotificationPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
        PackageManager.PERMISSION_GRANTED
}
