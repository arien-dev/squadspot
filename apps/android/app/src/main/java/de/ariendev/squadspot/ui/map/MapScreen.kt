package de.ariendev.squadspot.ui.map

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.MapStyleOptions
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.MarkerComposable
import com.google.maps.android.compose.rememberCameraPositionState
import com.google.maps.android.compose.rememberMarkerState
import de.ariendev.squadspot.R
import de.ariendev.squadspot.data.model.MemberStatus
import de.ariendev.squadspot.domain.usecase.Formatters
import de.ariendev.squadspot.service.LocationTrackingService
import de.ariendev.squadspot.ui.components.ErrorBanner
import de.ariendev.squadspot.ui.components.GlassCard
import de.ariendev.squadspot.ui.components.InitialsAvatar
import de.ariendev.squadspot.ui.components.PillSelector
import de.ariendev.squadspot.ui.components.PrimaryButton
import de.ariendev.squadspot.ui.components.ScreenTitle
import de.ariendev.squadspot.ui.components.SecondaryButton
import de.ariendev.squadspot.ui.components.StatusDot
import de.ariendev.squadspot.ui.theme.LocalSquadColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.math.roundToInt

private val DefaultMapCenter = LatLng(52.5200, 13.4050)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MapScreen(
    onOpenSquads: () -> Unit,
    viewModel: MapViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val colors = LocalSquadColors.current

    var hasForeground by remember { mutableStateOf(hasForegroundLocation(context)) }
    var hasBackground by remember { mutableStateOf(hasBackgroundLocation(context)) }

    val foregroundLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { result ->
        hasForeground = hasForegroundLocation(context)
        hasBackground = hasBackgroundLocation(context)
        if (result.values.any { it } || hasForeground) {
            LocationTrackingService.start(context)
        }
    }
    val backgroundLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) {
        hasForeground = hasForegroundLocation(context)
        hasBackground = hasBackgroundLocation(context)
    }

    LifecycleResumeEffect(Unit) {
        hasForeground = hasForegroundLocation(context)
        hasBackground = hasBackgroundLocation(context)
        onPauseOrDispose { }
    }

    if (!hasForeground) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(colors.background)
                .statusBarsPadding()
                .padding(horizontal = 20.dp, vertical = 20.dp),
        ) {
            Column {
                ScreenTitle(
                    title = "Karte",
                    subtitle = "Dein Squad sieht dich, sobald du das Teilen erlaubst.",
                )
                Spacer(Modifier.height(20.dp))
                GlassCard {
                    Text(
                        text = "Standort erlauben",
                        style = MaterialTheme.typography.titleLarge,
                        color = colors.textPrimary,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "SquadSpot braucht Zugriff auf deinen Standort, um Live-Pins auf der Karte zu zeigen. Zuerst fragen wir nur nach dem Zugriff während der Nutzung. Hintergrund-Zugriff ist optional und kommt im zweiten Schritt.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.textSecondary,
                    )
                    Spacer(Modifier.height(16.dp))
                    PrimaryButton(
                        text = "1 · Standort erlauben",
                        onClick = {
                            foregroundLauncher.launch(
                                arrayOf(
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION,
                                ),
                            )
                        },
                    )
                }
                if (state.error != null) {
                    Spacer(Modifier.height(14.dp))
                    ErrorBanner(state.error.orEmpty())
                }
            }
        }
        return
    }

    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (isActive) {
            delay(20_000L)
            now = System.currentTimeMillis()
        }
    }

    var selectedMemberId by rememberSaveable { mutableStateOf<String?>(null) }
    var centeredSquadId by rememberSaveable { mutableStateOf<String?>(null) }
    val cameraPositionState = rememberCameraPositionState {
        position = CameraPosition.fromLatLngZoom(DefaultMapCenter, 12f)
    }
    val mapStyle = remember(colors.isDark) {
        MapStyleOptions.loadRawResourceStyle(
            context,
            if (colors.isDark) R.raw.map_style_dark else R.raw.map_style_light,
        )
    }

    val locationSignature = state.members.joinToString("|") { "${it.uid}:${it.lat}:${it.lng}" }
    LaunchedEffect(state.selectedSquadId, locationSignature) {
        val squadId = state.selectedSquadId
        if (squadId == null || squadId == centeredSquadId) return@LaunchedEffect
        val target = state.members.firstOrNull { it.isSelf && it.hasLocation }
            ?: state.members.firstOrNull { it.hasLocation }
        if (target?.lat != null && target.lng != null) {
            cameraPositionState.animate(
                CameraUpdateFactory.newLatLngZoom(LatLng(target.lat, target.lng), 13.5f),
                650,
            )
            centeredSquadId = squadId
        }
    }

    val scaffoldState = androidx.compose.material3.rememberBottomSheetScaffoldState()

    androidx.compose.material3.BottomSheetScaffold(
        scaffoldState = scaffoldState,
        sheetPeekHeight = 148.dp,
        containerColor = colors.background,
        sheetContainerColor = colors.surface.copy(alpha = 0.95f),
        sheetContentColor = colors.textPrimary,
        sheetShape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        sheetDragHandle = {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp, bottom = 8.dp),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 40.dp, height = 4.dp)
                        .clip(CircleShape)
                        .background(colors.borderStrong),
                )
            }
        },
        sheetContent = {
            MembersSheet(
                state = state,
                now = now,
                selectedMemberId = selectedMemberId,
                onSelectMember = { selectedMemberId = it },
                onOpenSquads = onOpenSquads,
            )
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            GoogleMap(
                modifier = Modifier.fillMaxSize(),
                cameraPositionState = cameraPositionState,
                properties = MapProperties(mapStyleOptions = mapStyle),
                uiSettings = MapUiSettings(
                    zoomControlsEnabled = false,
                    myLocationButtonEnabled = false,
                    compassEnabled = false,
                    mapToolbarEnabled = false,
                    rotationGesturesEnabled = false,
                    tiltGesturesEnabled = false,
                ),
            ) {
                state.members
                    .filter { it.hasLocation && it.lat != null && it.lng != null }
                    .forEach { member ->
                        val lat = member.lat ?: return@forEach
                        val lng = member.lng ?: return@forEach
                        MarkerComposable(
                            state = rememberMarkerState(
                                key = "${member.uid}:$lat:$lng",
                                position = LatLng(lat, lng),
                            ),
                            onClick = {
                                selectedMemberId = member.uid
                                true
                            },
                        ) {
                            MemberMapPin(
                                member = member,
                                selected = selectedMemberId == member.uid,
                            )
                        }
                    }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
            ) {
                if (state.squads.isNotEmpty()) {
                    PillSelector(
                        options = state.squads.map { it.squadId },
                        selected = state.selectedSquadId.orEmpty(),
                        label = { id -> state.squads.firstOrNull { it.squadId == id }?.name ?: id },
                        onSelect = viewModel::selectSquad,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                if (!hasBackground && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    Spacer(Modifier.height(8.dp))
                    GlassCard(contentPadding = 12.dp) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "Teilen nur bei geöffneter App.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.textSecondary,
                                modifier = Modifier.weight(1f),
                            )
                            Spacer(Modifier.width(8.dp))
                            SecondaryButton(
                                text = if (hasForeground) "Im Hintergrund erlauben" else "Erlauben",
                                onClick = {
                                    if (hasForeground && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                                        backgroundLauncher.launch(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                                    } else {
                                        foregroundLauncher.launch(
                                            arrayOf(
                                                Manifest.permission.ACCESS_FINE_LOCATION,
                                                Manifest.permission.ACCESS_COARSE_LOCATION,
                                            ),
                                        )
                                    }
                                },
                            )
                        }
                    }
                }
                if (state.error != null) {
                    Spacer(Modifier.height(8.dp))
                    ErrorBanner(state.error.orEmpty())
                }
            }
        }
    }
}

@Composable
private fun MembersSheet(
    state: MapUiState,
    now: Long,
    selectedMemberId: String?,
    onSelectMember: (String) -> Unit,
    onOpenSquads: () -> Unit,
) {
    val colors = LocalSquadColors.current
    val liveCount = state.members.count { it.status == MemberStatus.LIVE }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp),
    ) {
        if (state.selectedSquadName == null) {
            Text(
                text = "Kein Squad ausgewählt",
                style = MaterialTheme.typography.titleLarge,
                color = colors.textPrimary,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Erstelle ein Squad oder tritt mit einem Invite-Code bei.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
            Spacer(Modifier.height(12.dp))
            PrimaryButton(text = "Zu den Squads", onClick = onOpenSquads)
            Spacer(Modifier.height(16.dp))
            return@Column
        }

        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = state.selectedSquadName,
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = "${state.members.size} Mitglieder · $liveCount live",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
            }
        }
        Spacer(Modifier.height(10.dp))

        if (state.members.isEmpty() && !state.isLoading) {
            Text(
                text = "Noch keine Mitglieder sichtbar. Sobald jemand beitritt, erscheint der Pin hier.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
                modifier = Modifier.padding(vertical = 12.dp),
            )
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 360.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(bottom = 18.dp),
            ) {
                items(state.members, key = { it.uid }) { member ->
                    MemberRow(
                        member = member,
                        now = now,
                        selected = selectedMemberId == member.uid,
                        onClick = { onSelectMember(member.uid) },
                    )
                }
            }
        }
    }
}

@Composable
private fun MemberRow(
    member: MapMemberUi,
    now: Long,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalSquadColors.current
    val subtitle = when (member.status) {
        MemberStatus.PAUSED -> "Teilen pausiert"
        MemberStatus.STALE -> if (member.updatedAt == null) "Kein Standort" else Formatters.relativeTime(member.updatedAt, now)
        MemberStatus.LIVE -> Formatters.relativeTime(member.updatedAt, now)
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) colors.textPrimary.copy(alpha = 0.06f) else colors.surfaceGlass)
            .border(
                width = 1.dp,
                color = if (selected) colors.textPrimary else colors.border,
                shape = RoundedCornerShape(16.dp),
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box {
            InitialsAvatar(
                initials = member.initials,
                size = 40.dp,
                muted = member.status == MemberStatus.PAUSED,
            )
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .size(13.dp)
                    .clip(CircleShape)
                    .background(colors.surface),
                contentAlignment = Alignment.Center,
            ) {
                StatusDot(member.status, size = 9.dp)
            }
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = if (member.isSelf) "${member.displayName} · Du" else member.displayName,
                    style = MaterialTheme.typography.titleMedium,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
            }
            Spacer(Modifier.height(2.dp))
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
                maxLines = 1,
            )
        }
        Spacer(Modifier.width(10.dp))
        Column(horizontalAlignment = Alignment.End) {
            Text(
                text = if (member.isSelf) "Du" else Formatters.distance(member.distanceMeters),
                style = MaterialTheme.typography.labelLarge,
                color = colors.textPrimary,
            )
            if (member.status != MemberStatus.PAUSED && member.batteryLevel != null) {
                Spacer(Modifier.height(2.dp))
                Text(
                    text = Formatters.battery(member.batteryLevel, member.isCharging),
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.textSecondary,
                    maxLines = 1,
                )
            } else if (member.status == MemberStatus.LIVE && member.accuracyMeters != null) {
                Spacer(Modifier.height(2.dp))
                Text(
                    text = "±${member.accuracyMeters.roundToInt()} m",
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.textSecondary,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun MemberMapPin(member: MapMemberUi, selected: Boolean) {
    val colors = LocalSquadColors.current
    val dotColor = when (member.status) {
        MemberStatus.LIVE -> colors.liveAccent
        MemberStatus.STALE -> colors.textSecondary
        MemberStatus.PAUSED -> colors.textTertiary
    }
    val transition = rememberInfiniteTransition(label = "live-pulse")
    val progress by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1400, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "live-pulse-progress",
    )

    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier.size(64.dp),
            contentAlignment = Alignment.Center,
        ) {
            if (member.isFresh) {
                Box(
                    modifier = Modifier
                        .size(46.dp)
                        .graphicsLayer {
                            val scale = 0.78f + 0.62f * progress
                            scaleX = scale
                            scaleY = scale
                            alpha = (1f - progress) * 0.85f
                        }
                        .border(2.dp, colors.liveAccent, CircleShape),
                )
            }
            Box(
                modifier = Modifier
                    .size(if (selected) 48.dp else 42.dp)
                    .clip(CircleShape)
                    .background(colors.surface.copy(alpha = 0.94f))
                    .border(
                        width = if (selected) 2.dp else 1.5.dp,
                        color = if (member.status == MemberStatus.LIVE) colors.liveAccent else colors.borderStrong,
                        shape = CircleShape,
                    ),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = member.initials.ifBlank { "?" },
                    color = colors.textPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                )
            }
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 7.dp, bottom = 7.dp)
                    .size(13.dp)
                    .clip(CircleShape)
                    .background(dotColor)
                    .border(2.dp, colors.surface, CircleShape),
            )
        }
        if (selected) {
            Box(
                modifier = Modifier
                    .clip(CircleShape)
                    .background(colors.textPrimary)
                    .padding(horizontal = 10.dp, vertical = 5.dp),
            ) {
                Text(
                    text = member.displayName,
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.background,
                    maxLines = 1,
                )
            }
        }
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
