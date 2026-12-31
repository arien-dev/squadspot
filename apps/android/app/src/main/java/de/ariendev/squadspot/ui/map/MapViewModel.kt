package de.ariendev.squadspot.ui.map

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import de.ariendev.squadspot.data.model.MemberStatus
import de.ariendev.squadspot.data.model.Squad
import de.ariendev.squadspot.data.remote.AuthDataSource
import de.ariendev.squadspot.data.remote.toUserMessage
import de.ariendev.squadspot.data.repository.LocalPreferences
import de.ariendev.squadspot.data.repository.SquadRepository
import de.ariendev.squadspot.domain.usecase.Distance
import de.ariendev.squadspot.domain.usecase.MemberStatusResolver
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

data class MapMemberUi(
    val uid: String,
    val displayName: String,
    val initials: String,
    val lat: Double?,
    val lng: Double?,
    val hasLocation: Boolean,
    val status: MemberStatus,
    val updatedAt: Long?,
    val batteryLevel: Int?,
    val isCharging: Boolean,
    val accuracyMeters: Double?,
    val distanceMeters: Double?,
    val isFresh: Boolean,
    val isSelf: Boolean,
)

data class MapUiState(
    val squads: List<Squad> = emptyList(),
    val selectedSquadId: String? = null,
    val selectedSquadName: String? = null,
    val members: List<MapMemberUi> = emptyList(),
    val isLoading: Boolean = true,
    val error: String? = null,
)

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class MapViewModel @Inject constructor(
    private val auth: AuthDataSource,
    private val squadRepository: SquadRepository,
    private val localPreferences: LocalPreferences,
) : ViewModel() {

    private val selectedSquadId = localPreferences.selectedSquadId
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    private val profileFlow = auth.authStateFlow().flatMapLatest { uid ->
        if (uid == null) flowOf(null) else squadRepository.profileFlow(uid)
    }

    private val squadsFlow = auth.authStateFlow().flatMapLatest { uid ->
        if (uid == null) flowOf(emptyList()) else squadRepository.squadsFlow(uid)
    }

    private val selectedSquadFlow = combine(squadsFlow, selectedSquadId) { squads, storedSelectedId ->
        squads.firstOrNull { it.squadId == storedSelectedId } ?: squads.firstOrNull()
    }

    private val membersFlow = selectedSquadFlow.flatMapLatest { squad ->
        if (squad == null) flowOf(emptyList()) else squadRepository.membersFlow(squad.squadId)
    }

    val uiState: StateFlow<MapUiState> = combine(
        profileFlow,
        squadsFlow,
        selectedSquadFlow,
        membersFlow,
        selectedSquadId,
    ) { profile, squads, selectedSquad, members, _ ->
        val now = System.currentTimeMillis()
        val ownLocation = members.firstOrNull { it.user.uid == profile?.uid }?.location
        val memberUi = members.map { member ->
            val location = member.location
            val isSelf = member.user.uid == profile?.uid
            val distance = if (isSelf) {
                null
            } else if (location != null && ownLocation != null && member.status != MemberStatus.PAUSED) {
                Distance.between(ownLocation.lat, ownLocation.lng, location.lat, location.lng)
            } else {
                null
            }
            MapMemberUi(
                uid = member.user.uid,
                displayName = member.user.displayName,
                initials = member.user.initials,
                lat = location?.lat,
                lng = location?.lng,
                hasLocation = location != null,
                status = member.status,
                updatedAt = location?.updatedAt,
                batteryLevel = location?.batteryLevel,
                isCharging = location?.isCharging ?: false,
                accuracyMeters = location?.accuracyMeters,
                distanceMeters = distance,
                isFresh = member.status == MemberStatus.LIVE && MemberStatusResolver.isFresh(location, now),
                isSelf = isSelf,
            )
        }.sortedWith(
            compareBy<MapMemberUi>(
                { !it.isSelf },
                { it.status == MemberStatus.PAUSED },
                { it.status != MemberStatus.LIVE },
                { it.distanceMeters ?: Double.MAX_VALUE },
                { it.displayName.lowercase() },
            ),
        )
        MapUiState(
            squads = squads,
            selectedSquadId = selectedSquad?.squadId,
            selectedSquadName = selectedSquad?.name,
            members = memberUi,
            isLoading = false,
            error = null,
        )
    }.catch { throwable ->
        emit(MapUiState(isLoading = false, error = throwable.toUserMessage()))
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), MapUiState())

    fun selectSquad(squadId: String) {
        viewModelScope.launch { localPreferences.setSelectedSquadId(squadId) }
    }
}
