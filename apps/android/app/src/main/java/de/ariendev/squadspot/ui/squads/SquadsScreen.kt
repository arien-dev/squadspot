package de.ariendev.squadspot.ui.squads

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.ariendev.squadspot.data.model.DeepLinks
import de.ariendev.squadspot.data.model.Squad
import de.ariendev.squadspot.ui.components.ErrorBanner
import de.ariendev.squadspot.ui.components.GlassCard
import de.ariendev.squadspot.ui.components.InfoBanner
import de.ariendev.squadspot.ui.components.PrimaryButton
import de.ariendev.squadspot.ui.components.ScreenTitle
import de.ariendev.squadspot.ui.components.SecondaryButton
import de.ariendev.squadspot.ui.components.SectionLabel
import de.ariendev.squadspot.ui.components.SquadTextField
import de.ariendev.squadspot.ui.theme.LocalSquadColors

@Composable
fun SquadsScreen(viewModel: SquadsViewModel = hiltViewModel()) {
    val squads by viewModel.squads.collectAsStateWithLifecycle()
    val currentUid by viewModel.currentUid.collectAsStateWithLifecycle()
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalSquadColors.current
    val context = LocalContext.current
    var squadToLeave by remember { mutableStateOf<Squad?>(null) }
    val busy = state.pending != null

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
            title = "Squads",
            subtitle = "Erstelle einen Kreis oder tritt mit einem sechsstelligen Code bei.",
        )

        if (state.error != null) ErrorBanner(state.error.orEmpty())
        if (state.info != null) InfoBanner(state.info.orEmpty())

        GlassCard(contentPadding = 18.dp) {
            SectionLabel("NEUES SQUAD")
            Spacer(Modifier.height(10.dp))
            SquadTextField(
                value = state.newSquadName,
                onValueChange = viewModel::onNewSquadNameChange,
                label = "Squad-Name",
                placeholder = "z. B. Berlin Crew",
                enabled = !busy,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Words,
                    imeAction = ImeAction.Done,
                ),
            )
            Spacer(Modifier.height(12.dp))
            PrimaryButton(
                text = "Squad erstellen",
                onClick = viewModel::createSquad,
                loading = state.pending == SquadAction.CREATE,
                enabled = !busy,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = "Wir generieren einen zufälligen Invite-Code. Du bleibst Owner und kannst den Code jederzeit teilen.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
        }

        GlassCard(contentPadding = 18.dp) {
            SectionLabel("MIT CODE BEITRETEN")
            Spacer(Modifier.height(10.dp))
            SquadTextField(
                value = state.inviteCodeInput,
                onValueChange = viewModel::onInviteCodeChange,
                label = "Invite-Code",
                placeholder = "ABC123",
                enabled = !busy,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Characters,
                    imeAction = ImeAction.Done,
                ),
                textStyle = TextStyle(
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    fontSize = 20.sp,
                    letterSpacing = 4.sp,
                ),
            )
            Spacer(Modifier.height(12.dp))
            PrimaryButton(
                text = "Beitreten",
                onClick = viewModel::joinSquad,
                loading = state.pending == SquadAction.JOIN,
                enabled = !busy && state.inviteCodeInput.length == 6,
            )
        }

        SectionLabel("DEINE SQUADS", modifier = Modifier.padding(top = 4.dp))
        if (squads.isEmpty()) {
            GlassCard(contentPadding = 18.dp) {
                Text(
                    text = "Noch kein Squad",
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Erstelle oben dein erstes Squad. Den Code teilst du danach mit deinen Freunden – sobald jemand beitritt, erscheint ihr auf der Karte.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
            }
        } else {
            squads.forEach { squad ->
                SquadCard(
                    squad = squad,
                    isOwner = squad.ownerUid == currentUid,
                    busy = busy,
                    onShare = { shareInvite(context, squad) },
                    onLeave = { squadToLeave = squad },
                )
            }
        }
        Spacer(Modifier.height(8.dp))
    }

    val pendingSquad = squadToLeave
    if (pendingSquad != null) {
        val ownerRemaining = pendingSquad.ownerUid == currentUid && pendingSquad.memberUids.size > 1
        AlertDialog(
            onDismissRequest = { if (!busy) squadToLeave = null },
            containerColor = colors.surface,
            titleContentColor = colors.textPrimary,
            textContentColor = colors.textSecondary,
            title = { Text("Squad verlassen?", style = MaterialTheme.typography.titleLarge) },
            text = {
                Text(
                    text = when {
                        pendingSquad.memberUids.size == 1 && pendingSquad.ownerUid.isNotEmpty() ->
                            "Du bist das letzte Mitglied. „${pendingSquad.name}“ wird gelöscht und der Invite-Code wird ungültig."
                        ownerRemaining ->
                            "Du bist Owner. Die Owner-Rolle geht an ein anderes Mitglied über. „${pendingSquad.name}“ bleibt für die anderen bestehen."
                        else ->
                            "Du siehst die Standorte der Mitglieder von „${pendingSquad.name}“ danach nicht mehr."
                    },
                    style = MaterialTheme.typography.bodyMedium,
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        squadToLeave = null
                        viewModel.leaveSquad(pendingSquad.squadId)
                    },
                    enabled = !busy,
                ) {
                    Text("Verlassen", color = colors.error, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { squadToLeave = null }, enabled = !busy) {
                    Text("Abbrechen", color = colors.textSecondary)
                }
            },
        )
    }
}

@Composable
private fun SquadCard(
    squad: Squad,
    isOwner: Boolean,
    busy: Boolean,
    onShare: () -> Unit,
    onLeave: () -> Unit,
) {
    val colors = LocalSquadColors.current
    GlassCard(contentPadding = 18.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = squad.name,
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = "${squad.memberUids.size} Mitglieder · ${if (isOwner) "Du bist Owner" else "Mitglied"}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
            }
            Text(
                text = if (isOwner) "OWNER" else "MITGLIED",
                style = MaterialTheme.typography.labelSmall,
                color = colors.textSecondary,
                modifier = Modifier
                    .clip(CircleShape)
                    .border(1.dp, colors.borderStrong, CircleShape)
                    .padding(horizontal = 10.dp, vertical = 5.dp),
            )
        }
        Spacer(Modifier.height(14.dp))
        SectionLabel("INVITE-CODE")
        Spacer(Modifier.height(4.dp))
        Text(
            text = squad.inviteCode,
            style = MaterialTheme.typography.headlineMedium.copy(
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 6.sp,
            ),
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(14.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            SecondaryButton(
                text = "Code teilen",
                onClick = onShare,
                enabled = !busy,
                modifier = Modifier.weight(1f),
            )
            SecondaryButton(
                text = "Verlassen",
                onClick = onLeave,
                enabled = !busy,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

private fun shareInvite(context: Context, squad: Squad) {
    val text = buildString {
        append("Komm in meinen SquadSpot-Squad „${squad.name}“!\n")
        append("Invite-Code: ${squad.inviteCode}\n")
        append("Öffne in SquadSpot: ${DeepLinks.squadUri(squad.squadId)}")
    }
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_SUBJECT, "SquadSpot-Einladung: ${squad.name}")
        putExtra(Intent.EXTRA_TEXT, text)
    }
    context.startActivity(Intent.createChooser(intent, "Invite-Code teilen"))
}
