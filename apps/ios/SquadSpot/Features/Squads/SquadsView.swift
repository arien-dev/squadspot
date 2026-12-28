import SwiftUI

struct SquadsView: View {
    let container: AppContainer

    @State private var model: SquadsViewModel
    @State private var squadToLeave: Squad?
    @Environment(\.colorScheme) private var scheme

    init(container: AppContainer) {
        self.container = container
        _model = State(initialValue: SquadsViewModel(container: container))
    }

    var body: some View {
        @Bindable var model = model
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ScreenHeaderView(
                    title: "Squads",
                    subtitle: "Erstelle einen Kreis oder tritt mit einem sechsstelligen Code bei."
                )

                if let error = model.errorMessage {
                    ErrorBanner(message: error)
                }
                if let info = model.infoMessage {
                    InfoBanner(message: info)
                }

                createCard(model: model)
                joinCard(model: model)

                SectionLabel("Deine Squads")
                    .padding(.top, 4)

                if model.squads.isEmpty {
                    GlassCard(padding: 18) {
                        EmptyStateView(
                            title: "Noch kein Squad",
                            bodyText: "Erstelle oben dein erstes Squad. Den Code teilst du danach mit deinen Freunden – sobald jemand beitritt, erscheint ihr auf der Karte."
                        )
                    }
                } else {
                    ForEach(model.squads) { squad in
                        SquadCardView(
                            squad: squad,
                            isOwner: squad.ownerUid == model.currentUid,
                            isBusy: model.isBusy,
                            onLeave: { squadToLeave = squad }
                        )
                    }
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 20)
            .padding(.bottom, 28)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(SquadTheme.background(scheme).ignoresSafeArea())
        .alert(
            "Squad verlassen?",
            isPresented: Binding(
                get: { squadToLeave != nil },
                set: { if !$0 { squadToLeave = nil } }
            ),
            presenting: squadToLeave
        ) { squad in
            Button("Verlassen", role: .destructive) {
                squadToLeave = nil
                Task { await model.leaveSquad(squad.squadId) }
            }
            Button("Abbrechen", role: .cancel) {
                squadToLeave = nil
            }
        } message: { squad in
            Text(leaveMessage(for: squad, currentUid: model.currentUid))
        }
    }

    private func createCard(model: SquadsViewModel) -> some View {
        let nameBinding = Binding<String>(
            get: { model.newSquadName },
            set: { model.onNewSquadNameChange($0) }
        )
        return GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 10) {
                SectionLabel("Neues Squad")
                SquadFieldLabel(text: "Squad-Name")
                TextField(
                    "",
                    text: nameBinding,
                    prompt: Text("z. B. Berlin Crew").foregroundStyle(SquadTheme.textTertiary(scheme))
                )
                .textInputAutocapitalization(.words)
                .autocorrectionDisabled()
                .submitLabel(.done)
                .onSubmit { Task { await model.createSquad() } }
                .squadField()
                .disabled(model.isBusy)

                SquadPrimaryButton(
                    title: "Squad erstellen",
                    isLoading: model.pendingAction == .create,
                    action: { Task { await model.createSquad() } }
                )
                .disabled(model.isBusy)

                Text("Wir generieren einen zufälligen Invite-Code. Du bleibst Owner und kannst den Code jederzeit teilen.")
                    .font(.squadBodyMedium)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
            }
        }
    }

    private func joinCard(model: SquadsViewModel) -> some View {
        let codeBinding = Binding<String>(
            get: { model.inviteCodeInput },
            set: { model.onInviteCodeChange($0) }
        )
        return GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 10) {
                SectionLabel("Mit Code beitreten")
                SquadFieldLabel(text: "Invite-Code")
                TextField(
                    "",
                    text: codeBinding,
                    prompt: Text("ABC123").foregroundStyle(SquadTheme.textTertiary(scheme))
                )
                .font(.squadMonoInput)
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
                .keyboardType(.asciiCapable)
                .submitLabel(.done)
                .onSubmit { Task { await model.joinSquad() } }
                .squadField()
                .disabled(model.isBusy)

                SquadPrimaryButton(
                    title: "Beitreten",
                    isLoading: model.pendingAction == .join,
                    action: { Task { await model.joinSquad() } }
                )
                .disabled(!model.isBusy ? !InviteCode.isValid(model.inviteCodeInput) : true)
            }
        }
    }

    private func leaveMessage(for squad: Squad, currentUid: String?) -> String {
        let isOwner = squad.ownerUid == currentUid
        if squad.memberUids.count == 1 && isOwner {
            return "Du bist das letzte Mitglied. „\(squad.name)“ wird gelöscht und der Invite-Code wird ungültig."
        }
        if isOwner {
            return "Du bist Owner. Die Owner-Rolle geht an ein anderes Mitglied über. „\(squad.name)“ bleibt für die anderen bestehen."
        }
        return "Du siehst die Standorte der Mitglieder von „\(squad.name)“ danach nicht mehr."
    }
}

private struct SquadCardView: View {
    let squad: Squad
    let isOwner: Bool
    let isBusy: Bool
    let onLeave: () -> Void

    @Environment(\.colorScheme) private var scheme

    private var shareMessage: String {
        var text = "Komm in meinen SquadSpot-Squad „\(squad.name)“!\n"
        text += "Invite-Code: \(squad.inviteCode)\n"
        if let url = DeepLink.url(for: squad.squadId) {
            text += "Öffne in SquadSpot: \(url.absoluteString)"
        }
        return text
    }

    var body: some View {
        GlassCard(padding: 18) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .center) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(squad.name)
                            .font(.squadHeadline)
                            .foregroundStyle(SquadTheme.textPrimary(scheme))
                            .lineLimit(1)
                        Text("\(squad.memberUids.count) Mitglieder · \(isOwner ? "Du bist Owner" : "Mitglied")")
                            .font(.squadBodyMedium)
                            .foregroundStyle(SquadTheme.textSecondary(scheme))
                    }
                    Spacer(minLength: 8)
                    Text(isOwner ? "OWNER" : "MITGLIED")
                        .font(.squadSection)
                        .tracking(1.0)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .overlay(Capsule().strokeBorder(SquadTheme.borderStrong(scheme), lineWidth: 1))
                }

                Spacer().frame(height: 14)
                SectionLabel("Invite-Code")
                Spacer().frame(height: 4)
                Text(squad.inviteCode)
                    .font(.squadMono)
                    .tracking(5)
                    .foregroundStyle(SquadTheme.textPrimary(scheme))

                Spacer().frame(height: 14)
                HStack(spacing: 8) {
                    ShareLink(item: shareMessage) {
                        pillLabel(title: "Code teilen")
                    }
                    .buttonStyle(.plain)
                    .disabled(isBusy)

                    Button(action: onLeave) {
                        pillLabel(title: "Verlassen")
                    }
                    .buttonStyle(.plain)
                    .disabled(isBusy)
                }
            }
        }
    }

    private func pillLabel(title: String) -> some View {
        Text(title)
            .font(.squadLabel)
            .foregroundStyle(SquadTheme.textPrimary(scheme).opacity(isBusy ? 0.4 : 1))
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
}
