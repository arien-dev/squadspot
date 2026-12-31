package de.ariendev.squadspot.widget

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.GlanceTheme
import androidx.glance.action.Action
import androidx.glance.action.ActionParameters
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontFamily
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import de.ariendev.squadspot.MainActivity
import de.ariendev.squadspot.data.model.DeepLinks
import de.ariendev.squadspot.data.model.WidgetMember
import de.ariendev.squadspot.data.model.WidgetSquadSnapshot
import de.ariendev.squadspot.data.repository.LocalPreferences
import de.ariendev.squadspot.data.repository.WidgetRefresher
import de.ariendev.squadspot.data.repository.WidgetSnapshotCodec
import de.ariendev.squadspot.domain.usecase.Formatters
import kotlinx.coroutines.flow.first

@EntryPoint
@InstallIn(SingletonComponent::class)
interface WidgetEntryPoint {
    fun widgetRefresher(): WidgetRefresher
    fun localPreferences(): LocalPreferences
}

class RefreshWidgetAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val entryPoint = EntryPointAccessors.fromApplication(
            context.applicationContext,
            WidgetEntryPoint::class.java,
        )
        runCatching { entryPoint.widgetRefresher().refresh() }
    }
}

class SquadSpotWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val entryPoint = EntryPointAccessors.fromApplication(
            context.applicationContext,
            WidgetEntryPoint::class.java,
        )
        val raw = entryPoint.localPreferences().widgetSnapshot.first()
        val snapshot = WidgetSnapshotCodec.decode(raw)
        provideContent {
            GlanceTheme {
                WidgetContent(snapshot = snapshot, context = context.applicationContext)
            }
        }
    }
}

private val DayBackground = Color(0xFFF7F7F5)
private val NightBackground = Color(0xFF0A0A0A)
private val DaySurface = Color(0xFFFFFFFF)
private val NightSurface = Color(0xFF141414)
private val DayText = Color(0xFF0A0A0A)
private val NightText = Color(0xFFF5F5F5)
private val DaySecondary = Color(0xFF666666)
private val NightSecondary = Color(0xFF999999)
private val DayLive = Color(0xFF00C853)
private val NightLive = Color(0xFF00E676)
private val DayBorder = Color(0x1A111111)
private val NightBorder = Color(0x1FFFFFFF)
private val PausedColor = Color(0xFF8A8A8A)

private val Background = ColorProvider(day = DayBackground, night = NightBackground)
private val Surface = ColorProvider(day = DaySurface, night = NightSurface)
private val PrimaryText = ColorProvider(day = DayText, night = NightText)
private val SecondaryText = ColorProvider(day = DaySecondary, night = NightSecondary)
private val LiveAccent = ColorProvider(day = DayLive, night = NightLive)
private val PausedProvider = ColorProvider(day = PausedColor, night = PausedColor)

/**
 * Opens MainActivity through the real URI deep link squadspot://squad/{squadId}.
 * The explicit component keeps the intent allowed as a widget PendingIntent;
 * MainActivity parses intent.data exactly like an external deep link.
 */
private fun openSquadAction(context: Context, squadId: String?): Action {
    val intent = (
        if (squadId != null) {
            Intent(Intent.ACTION_VIEW, Uri.parse(DeepLinks.squadUri(squadId))).apply {
                setClass(context, MainActivity::class.java)
            }
        } else {
            Intent(context, MainActivity::class.java)
        }
    ).apply {
        addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP,
        )
    }
    return actionStartActivity(intent)
}

@Composable
private fun WidgetContent(snapshot: WidgetSquadSnapshot?, context: Context) {
    val openAction = openSquadAction(context, snapshot?.squadId)

    Column(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(Background)
            .cornerRadius(24.dp)
            .clickable(openAction)
            .padding(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = GlanceModifier.defaultWeight()) {
                Text(
                    text = "SQUADSPOT",
                    style = TextStyle(
                        color = SecondaryText,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                    maxLines = 1,
                )
                Text(
                    text = snapshot?.squadName ?: "Kein Squad",
                    style = TextStyle(
                        color = PrimaryText,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                    maxLines = 1,
                )
            }
            Box(
                modifier = GlanceModifier
                    .size(28.dp)
                    .background(Surface)
                    .cornerRadius(14.dp)
                    .clickable(actionRunCallback<RefreshWidgetAction>()),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = "↻",
                    style = TextStyle(
                        color = PrimaryText,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                )
            }
        }

        Spacer(modifier = GlanceModifier.height(8.dp))

        val members = snapshot?.members.orEmpty().take(4)
        if (members.isEmpty()) {
            Column(
                modifier = GlanceModifier.fillMaxWidth().defaultWeight(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Noch keine Standorte",
                    style = TextStyle(color = PrimaryText, fontSize = 13.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                Spacer(modifier = GlanceModifier.height(2.dp))
                Text(
                    text = "Squad öffnen und teilen.",
                    style = TextStyle(color = SecondaryText, fontSize = 11.sp),
                    maxLines = 2,
                )
            }
        } else {
            Column(
                modifier = GlanceModifier.fillMaxWidth().defaultWeight(),
            ) {
                members.forEach { member ->
                    WidgetMemberRow(member = member, openAction = openAction)
                }
            }
        }
    }
}

@Composable
private fun WidgetMemberRow(member: WidgetMember, openAction: Action) {
    val now = System.currentTimeMillis()
    val statusColor = when (member.status) {
        "live" -> LiveAccent
        "paused" -> PausedProvider
        else -> SecondaryText
    }
    val detail = buildString {
        append(Formatters.distance(member.distanceMeters))
        append(" · ")
        if (member.status == "paused") append("pausiert") else append(Formatters.shortRelativeTime(member.updatedAt, now))
    }

    Row(
        modifier = GlanceModifier
            .fillMaxWidth()
            .padding(vertical = 2.dp)
            .clickable(openAction),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = GlanceModifier
                .size(24.dp)
                .background(Surface)
                .cornerRadius(12.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = member.initials.ifBlank { "?" },
                style = TextStyle(
                    color = PrimaryText,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                ),
                maxLines = 1,
            )
        }
        Spacer(modifier = GlanceModifier.width(6.dp))
        Box(
            modifier = GlanceModifier
                .size(7.dp)
                .background(statusColor)
                .cornerRadius(4.dp),
        ) {}
        Spacer(modifier = GlanceModifier.width(6.dp))
        Text(
            text = detail,
            style = TextStyle(
                color = if (member.status == "live") PrimaryText else SecondaryText,
                fontSize = 12.sp,
                fontWeight = if (member.status == "live") FontWeight.Medium else FontWeight.Normal,
            ),
            maxLines = 1,
            modifier = GlanceModifier.defaultWeight(),
        )
    }
}
