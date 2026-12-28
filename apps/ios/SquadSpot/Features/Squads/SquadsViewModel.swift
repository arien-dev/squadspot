import Foundation
import Observation

enum SquadAction: Equatable {
    case create
    case join
    case leave
}

@MainActor
@Observable
final class SquadsViewModel {
    var newSquadName: String = ""
    var inviteCodeInput: String = ""
    private(set) var pendingAction: SquadAction?
    var errorMessage: String?
    var infoMessage: String?

    private let directory: SquadDirectory
    private let firestore: FirestoreService
    private let auth: AuthService
    private let sharedStore: SharedStore
    private let widgetRefresher: WidgetRefresher

    init(container: AppContainer) {
        self.directory = container.squadDirectory
        self.firestore = container.firestoreService
        self.auth = container.authService
        self.sharedStore = container.sharedStore
        self.widgetRefresher = container.widgetRefresher
    }

    var squads: [Squad] {
        directory.squads
    }

    var currentUid: String? {
        directory.profile?.uid ?? auth.currentUid
    }

    var isBusy: Bool {
        pendingAction != nil
    }

    func onNewSquadNameChange(_ value: String) {
        newSquadName = String(value.prefix(60))
        errorMessage = nil
        infoMessage = nil
    }

    func onInviteCodeChange(_ raw: String) {
        let filtered = raw.uppercased().filter { $0.isLetter || $0.isNumber }
        inviteCodeInput = String(filtered.prefix(LiveConfig.inviteCodeLength))
        errorMessage = nil
        infoMessage = nil
    }

    func createSquad() async {
        guard pendingAction == nil else { return }
        let name = newSquadName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else {
            errorMessage = "Gib deinem Squad einen Namen."
            infoMessage = nil
            return
        }
        guard let uid = auth.currentUid else {
            errorMessage = AppError.notAuthenticated.userMessage
            return
        }

        pendingAction = .create
        errorMessage = nil
        infoMessage = nil
        defer { pendingAction = nil }

        do {
            let squad = try await firestore.createSquad(name: name, uid: uid)
            sharedStore.selectedSquadId = squad.squadId
            newSquadName = ""
            infoMessage = "Squad „\(squad.name)“ erstellt. Teile den Code \(squad.inviteCode)."
            await widgetRefresher.refresh()
        } catch {
            errorMessage = error.userMessage
        }
    }

    func joinSquad() async {
        guard pendingAction == nil else { return }
        let code = inviteCodeInput
        guard InviteCode.isValid(code) else {
            errorMessage = "Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9)."
            infoMessage = nil
            return
        }
        guard let uid = auth.currentUid else {
            errorMessage = AppError.notAuthenticated.userMessage
            return
        }

        pendingAction = .join
        errorMessage = nil
        infoMessage = nil
        defer { pendingAction = nil }

        do {
            let squad = try await firestore.joinSquad(rawCode: code, uid: uid)
            sharedStore.selectedSquadId = squad.squadId
            inviteCodeInput = ""
            infoMessage = "Du bist Squad „\(squad.name)“ beigetreten."
            await widgetRefresher.refresh()
        } catch {
            errorMessage = error.userMessage
        }
    }

    func leaveSquad(_ squadId: String) async {
        guard pendingAction == nil else { return }
        guard let uid = auth.currentUid else {
            errorMessage = AppError.notAuthenticated.userMessage
            return
        }

        pendingAction = .leave
        errorMessage = nil
        infoMessage = nil
        defer { pendingAction = nil }

        do {
            try await firestore.leaveSquad(squadId: squadId, uid: uid)
            if sharedStore.selectedSquadId == squadId {
                sharedStore.selectedSquadId = nil
            }
            infoMessage = "Squad verlassen."
            await widgetRefresher.refresh()
        } catch {
            errorMessage = error.userMessage
        }
    }
}
