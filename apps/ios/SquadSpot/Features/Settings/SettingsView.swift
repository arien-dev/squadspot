import SwiftUI
import UIKit

struct SettingsView: View {
    let container: AppContainer

    @State private var model: SettingsViewModel
    @State private var showDeleteDialog = false
    @State private var deletePassword = ""
    @Environment(\.colorScheme) private var scheme
    @Environment(\.openURL) private var openURL

    init(container: AppContainer) {
        self.container = container
        _model = State(initialValue: SettingsViewModel(container: container))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ScreenHeaderView(
                    title: "Einstellungen",
                    subtitle: "Modus, Präzision und Konto."
                )

                if let error = model.errorMessage {
                    ErrorBanner(message: error)
                }
                if let info = model.infoMessage {
                    InfoBanner(message: info)
                }

                if let profile = model.profile {
                    profileCard(profile)
                    panicCard(profile)
                    modeCard(profile)
                    precisionCard(profile)
                    batteryCard
                    privacyCard
                    accountCard(profile)
                } else {
                    ProgressView()
                        .tint(SquadTheme.textPrimary(scheme))
                        .frame(maxWidth: .infinity)
                        .padding(.top, 48)
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 20)
            .padding(.bottom, 28)
        }
        .background(SquadTheme.background(scheme).ignoresSafeArea())
        .alert("Account löschen?", isPresented: $showDeleteDialog) {
            SecureField("Passwort bestätigen", text: $deletePassword)
            Button("Endgültig löschen", role: .destructive) {
                let password = deletePassword
                deletePassword = ""
                Task { await model.deleteAccount(password: password) }
            }
            Button("Abbrechen", role: .cancel) {
                deletePassword = ""
            }
        } message: {
            Text("Dein Profil, dein Standort und deine Squad-Mitgliedschaften werden dauerhaft gelöscht. Bei Squads mit weiteren Mitgliedern geht die Owner-Rolle über. Das kann nicht rückgängig gemacht werden.")
        }
    }

    // MARK: - Cards

    private func profileCard(_ profile: UserProfile) -> some View {
        let paused = profile.isPaused()
        let status: MemberStatus = paused ? .paused : .live
        let statusText: String
        if paused && profile.sharingMode == .timed {
            statusText = "Timer pausiert"
        } else if paused {
            statusText = "Pausiert"
        } else if profile.sharingMode == .timed, let until = profile.sharingPausedUntil {
            statusText = "Live · Timer bis \(Formatters.clock(until))"
        } else {
            statusText = "Live"
        }

        return GlassCard(padding: 18) {
            HStack(spacing: 14) {
                InitialsAvatar(initials: profile.initials, size: 56)
                VStack(alignment: .leading, spacing: 2) {
                    Text(profile.displayName)
                        .font(.squadHeadline)
                        .foregroundStyle(SquadTheme.textPrimary(scheme))
                        .lineLimit(1)
                    Text(profile.email)
                        .font(.squadBodyMedium)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                        .lineLimit(1)
                }
                Spacer(minLength: 4)
                StatusBadge(status: status, text: statusText)
            }
        }
    }

    private func panicCard(_ profile: UserProfile) -> some View {
        let paused = profile.isPaused()
        return GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 8) {
                SectionLabel("Schneller Stopp")
                Text(paused ? "Teilen ist gestoppt" : "Alle teilen stoppen")
                    .font(.squadHeadline)
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                Text(
                    paused
                        ? "Dein Standort ist für andere entfernt. Setze das Teilen fort, wenn du wieder sichtbar sein willst."
                        : "Ein Tipp beendet das Teilen für alle Squads. Dein Standort-Dokument wird sofort gelöscht."
                )
                .font(.squadBodyMedium)
                .foregroundStyle(SquadTheme.textSecondary(scheme))

                SquadPrimaryButton(
                    title: paused ? "Teilen fortsetzen" : "Alle teilen stoppen",
                    isLoading: model.isSaving,
                    action: { Task { await model.togglePanic() } }
                )
                .disabled(model.isBusy)
                .padding(.top, 6)
            }
        }
    }

    private func modeCard(_ profile: UserProfile) -> some View {
        let pausedNow = profile.isPaused()
        let modeBinding = Binding<ShareModeChoice>(
            get: { pausedNow ? .paused : .live },
            set: { choice in
                switch choice {
                case .live:
                    if pausedNow {
                        Task { await model.resumeSharing() }
                    }
                case .paused:
                    if !pausedNow {
                        Task { await model.pauseAll() }
                    }
                }
            }
        )

        return GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 10) {
                SectionLabel("Teilen")
                PillPicker(
                    options: ShareModeChoice.allCases,
                    selection: modeBinding,
                    isEnabled: !model.isBusy
                ) { choice in
                    choice.label
                }

                Text(modeDescription(profile))
                    .font(.squadBodyMedium)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))

                SectionLabel("Timer")
                    .padding(.top, 4)
                VStack(spacing: 8) {
                    ForEach(TimerChoice.allCases) { choice in
                        timerButton(choice)
                    }
                }
            }
        }
    }

    private func timerButton(_ choice: TimerChoice) -> some View {
        Button {
            Task { await model.startTimer(choice) }
        } label: {
            HStack {
                Text("Timer: \(choice.title)")
                    .font(.squadLabel)
                    .foregroundStyle(SquadTheme.textPrimary(scheme).opacity(model.isBusy ? 0.4 : 1))
                Spacer()
                Text(Formatters.clock(choice.endDate()))
                    .font(.squadCaption)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
            }
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, minHeight: 46)
            .background(
                Capsule(style: .continuous)
                    .fill(SquadTheme.surface(scheme).opacity(scheme == .dark ? 0.35 : 0.55))
            )
            .overlay(
                Capsule(style: .continuous)
                    .strokeBorder(SquadTheme.borderStrong(scheme), lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
        .disabled(model.isBusy)
    }

    private func precisionCard(_ profile: UserProfile) -> some View {
        GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 10) {
                SectionLabel("Präzision")
                ForEach(SharingPrecision.allCases) { precision in
                    ChoiceRow(
                        title: precision.label,
                        description: precision.explanation,
                        isSelected: profile.sharingPrecision == precision,
                        action: { Task { await model.setPrecision(precision) } }
                    )
                    .disabled(model.isBusy)
                }
            }
        }
    }

    private var batteryCard: some View {
        GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 8) {
                SectionLabel("Akku & Hintergrund")
                Text("Immer erreichbar")
                    .font(.squadHeadline)
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                Text("iOS verwaltet Hintergrund-Updates selbst. Erlaube „Immer“ für Standort und aktiviere die Hintergrund-App-Aktualisierung, damit dein Squad dich auch bei geschlossener App sieht. Im Stillstand senkt SquadSpot die Update-Frequenz automatisch.")
                    .font(.squadBodyMedium)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
                SquadSecondaryButton(title: "Einstellungen öffnen") {
                    if let url = URL(string: UIApplication.openSettingsURLString) {
                        openURL(url)
                    }
                }
                .padding(.top, 4)
            }
        }
    }

    private var privacyCard: some View {
        GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 8) {
                SectionLabel("Datenschutz")
                Text("Dein Standort wird nur mit Mitgliedern deiner Squads geteilt. Pausieren entfernt ihn sofort. Ohne Update wird er nach 24 Stunden unsichtbar und automatisch gelöscht. Es gibt keine Werbung und keinen Verkauf von Standortdaten.")
                    .font(.squadBodyMedium)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
            }
        }
    }

    private func accountCard(_ profile: UserProfile) -> some View {
        GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 10) {
                SectionLabel("Konto")
                VStack(alignment: .leading, spacing: 2) {
                    Text("E-Mail")
                        .font(.squadBodyMedium)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                    Text(profile.email)
                        .font(.squadLabel)
                        .foregroundStyle(SquadTheme.textPrimary(scheme))
                }

                SquadSecondaryButton(title: "Abmelden") {
                    model.signOut()
                }
                .disabled(model.isBusy)
                .padding(.top, 4)

                Button {
                    deletePassword = ""
                    showDeleteDialog = true
                } label: {
                    Text("Account löschen")
                        .font(.squadLabel.weight(.bold))
                        .foregroundStyle(SquadTheme.error(scheme).opacity(model.isBusy ? 0.4 : 1))
                        .padding(.vertical, 6)
                }
                .buttonStyle(.plain)
                .disabled(model.isBusy)
            }
        }
    }

    private func modeDescription(_ profile: UserProfile) -> String {
        let now = Date()
        switch profile.sharingMode {
        case .live:
            return "Dein Standort wird live geteilt, solange du nicht pausierst."
        case .paused:
            return "Du teilst nichts. Andere sehen nur, dass du pausiert hast."
        case .timed:
            if let until = profile.sharingPausedUntil, until > now {
                return "Der Timer läuft bis \(Formatters.clock(until)). Bis dahin ist dein Standort entfernt, danach teilst du wieder live."
            }
            return "Der Timer ist abgelaufen. Du teilst wieder live – wähle einen Timer, um erneut zu pausieren."
        }
    }
}
