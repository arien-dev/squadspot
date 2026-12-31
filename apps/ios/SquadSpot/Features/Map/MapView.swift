import CoreLocation
import MapKit
import SwiftUI

struct MapView: View {
    let container: AppContainer

    @State private var model: MapViewModel
    @State private var cameraPosition: MapCameraPosition = .region(
        MKCoordinateRegion(
            center: CLLocationCoordinate2D(latitude: 52.5200, longitude: 13.4050),
            span: MKCoordinateSpan(latitudeDelta: 0.14, longitudeDelta: 0.14)
        )
    )
    @State private var sheetDetent: PresentationDetent = .height(136)
    @State private var showSheet = true
    @State private var centeredSquadId: String?
    @State private var now = Date()

    @Environment(\.colorScheme) private var scheme

    private let router: AppRouter
    private var locationManager: LocationManager { container.locationManager }

    init(container: AppContainer) {
        self.container = container
        self.router = container.router
        _model = State(initialValue: MapViewModel(container: container))
    }

    var body: some View {
        @Bindable var model = model
        ZStack(alignment: .top) {
            mapLayer
            topOverlay
        }
        .background(SquadTheme.background(scheme).ignoresSafeArea())
        .sheet(isPresented: $showSheet) {
            MembersSheetView(
                model: model,
                now: now,
                selectedMemberId: model.selectedMemberId,
                onSelectMember: { member in
                    model.selectedMemberId = member.id
                },
                onOpenSquads: { router.selectedTab = .squads }
            )
            .presentationDetents([.height(136), .fraction(0.46), .large], selection: $sheetDetent)
            .presentationDragIndicator(.visible)
            .presentationCornerRadius(SquadTheme.sheetRadius)
            .presentationBackground(.ultraThinMaterial)
            .presentationBackgroundInteraction(.enabled(upThrough: .height(136)))
            .interactiveDismissDisabled(true)
        }
        .onAppear {
            consumePendingDeepLink()
            centerIfNeeded(force: true)
        }
        .onChange(of: router.pendingSquadId) { _, _ in
            consumePendingDeepLink()
        }
        .onChange(of: model.cameraKey) { _, _ in
            centerIfNeeded(force: false)
        }
        .task {
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 20_000_000_000)
                guard !Task.isCancelled else { return }
                now = Date()
            }
        }
    }

    // MARK: - Map

    @ViewBuilder
    private var mapLayer: some View {
        Map(position: $cameraPosition, interactionModes: [.pan, .zoom]) {
            ForEach(model.members) { member in
                if let coordinate = member.coordinate {
                    Annotation(member.displayName, coordinate: coordinate, anchor: .center) {
                        Button {
                            model.selectedMemberId = member.id
                        } label: {
                            MemberPinView(
                                member: member,
                                isSelected: model.selectedMemberId == member.id
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .mapStyle(
            .standard(
                elevation: .flat,
                emphasis: .muted,
                pointsOfInterest: .excludingAll,
                showsTraffic: false
            )
        )
        .ignoresSafeArea()
    }

    @ViewBuilder
    private var topOverlay: some View {
        VStack(alignment: .leading, spacing: 8) {
            if !model.squads.isEmpty {
                PillPicker(
                    options: model.squads.map { $0.squadId },
                    selection: Binding(
                        get: { model.selectedSquadId ?? "" },
                        set: { model.selectSquad($0) }
                    ),
                    label: { id in
                        model.squads.first(where: { $0.squadId == id })?.name ?? id
                    }
                )
            }

            if !locationManager.isAuthorized {
                GlassCard(padding: 12) {
                    HStack(spacing: 10) {
                        Text("Standort ist nicht erlaubt. Ohne Zugriff siehst du keine Live-Pins.")
                            .font(.squadCaption)
                            .foregroundStyle(SquadTheme.textSecondary(scheme))
                        Spacer(minLength: 0)
                        SquadSecondaryButton(title: "Erlauben") {
                            locationManager.requestWhenInUse()
                        }
                    }
                }
            } else if !locationManager.isAuthorizedAlways {
                GlassCard(padding: 12) {
                    HStack(spacing: 10) {
                        Text("Teilen nur bei geöffneter App.")
                            .font(.squadCaption)
                            .foregroundStyle(SquadTheme.textSecondary(scheme))
                        Spacer(minLength: 0)
                        SquadSecondaryButton(title: "Im Hintergrund erlauben") {
                            locationManager.requestAlways()
                        }
                    }
                }
            }
        }
        .padding(.horizontal, 14)
        .padding(.top, 8)
    }

    // MARK: - Actions

    private func consumePendingDeepLink() {
        if let squadId = router.consumePendingSquad() {
            model.selectSquad(squadId)
            centerIfNeeded(force: true)
        }
    }

    private func centerIfNeeded(force: Bool) {
        guard let squadId = model.selectedSquadId else { return }
        if !force && centeredSquadId == squadId { return }
        guard let target = model.cameraTarget() else { return }
        withAnimation(.easeInOut(duration: 0.6)) {
            cameraPosition = .region(
                MKCoordinateRegion(
                    center: target,
                    span: MKCoordinateSpan(latitudeDelta: 0.035, longitudeDelta: 0.035)
                )
            )
        }
        centeredSquadId = squadId
    }
}

// MARK: - Members sheet

private struct MembersSheetView: View {
    let model: MapViewModel
    let now: Date
    let selectedMemberId: String?
    let onSelectMember: (MapMember) -> Void
    let onOpenSquads: () -> Void

    @Environment(\.colorScheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let squadName = model.selectedSquadName {
                header(squadName: squadName)
                if model.members.isEmpty {
                    Text("Noch keine Mitglieder sichtbar. Sobald jemand beitritt, erscheint der Pin hier.")
                        .font(.squadBodyMedium)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                        .padding(.vertical, 12)
                } else {
                    ScrollView {
                        VStack(spacing: 8) {
                            ForEach(model.members) { member in
                                Button {
                                    onSelectMember(member)
                                } label: {
                                    MemberRowView(
                                        member: member,
                                        now: now,
                                        isSelected: selectedMemberId == member.id
                                    )
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.bottom, 18)
                    }
                }
            } else {
                emptyHeader
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 20)
        .padding(.top, 4)
    }

    private func header(squadName: String) -> some View {
        let liveCount = model.members.filter { $0.status == .live }.count
        return VStack(alignment: .leading, spacing: 2) {
            Text(squadName)
                .font(.squadHeadline)
                .foregroundStyle(SquadTheme.textPrimary(scheme))
                .lineLimit(1)
            Text("\(model.members.count) Mitglieder · \(liveCount) live")
                .font(.squadBodyMedium)
                .foregroundStyle(SquadTheme.textSecondary(scheme))
        }
    }

    private var emptyHeader: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Kein Squad ausgewählt")
                .font(.squadHeadline)
                .foregroundStyle(SquadTheme.textPrimary(scheme))
            Text("Erstelle ein Squad oder tritt mit einem Invite-Code bei.")
                .font(.squadBodyMedium)
                .foregroundStyle(SquadTheme.textSecondary(scheme))
            SquadPrimaryButton(title: "Zu den Squads", action: onOpenSquads)
                .padding(.top, 4)
        }
    }
}

private struct MemberRowView: View {
    let member: MapMember
    let now: Date
    let isSelected: Bool

    @Environment(\.colorScheme) private var scheme

    private var subtitle: String {
        switch member.status {
        case .paused:
            return "Teilen pausiert"
        case .stale:
            return member.updatedAt == nil ? "Kein Standort" : Formatters.relativeTime(member.updatedAt, now: now)
        case .live:
            return Formatters.relativeTime(member.updatedAt, now: now)
        }
    }

    var body: some View {
        HStack(spacing: 12) {
            ZStack(alignment: .bottomTrailing) {
                InitialsAvatar(
                    initials: member.initials,
                    size: 40,
                    muted: member.status == .paused
                )
                StatusDot(status: member.status, size: 9)
                    .padding(1)
                    .background(Circle().fill(SquadTheme.surface(scheme)))
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(member.isSelf ? "\(member.displayName) · Du" : member.displayName)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                    .lineLimit(1)
                Text(subtitle)
                    .font(.squadBodyMedium)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
                    .lineLimit(1)
            }

            Spacer(minLength: 0)

            VStack(alignment: .trailing, spacing: 2) {
                Text(member.isSelf ? "Du" : Formatters.distance(member.distanceMeters))
                    .font(.squadLabel)
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                if member.status != .paused, let battery = member.batteryLevel {
                    Text(Formatters.battery(level: battery, isCharging: member.isCharging))
                        .font(.squadCaption)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                        .lineLimit(1)
                } else if member.status == .live, let accuracy = member.accuracyMeters {
                    Text("±\(Int(accuracy.rounded())) m")
                        .font(.squadCaption)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .background(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .fill(
                    isSelected
                        ? SquadTheme.textPrimary(scheme).opacity(0.06)
                        : SquadTheme.surface(scheme).opacity(0.55)
                )
        )
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(
                    isSelected ? SquadTheme.textPrimary(scheme) : SquadTheme.border(scheme),
                    lineWidth: 1
                )
        )
    }
}
