import Foundation
import Observation

enum ShareModeChoice: String, CaseIterable, Identifiable {
    case live
    case paused

    var id: String { rawValue }

    var label: String {
        switch self {
        case .live: return "Live"
        case .paused: return "Pausiert"
        }
    }
}

enum TimerChoice: String, CaseIterable, Identifiable {
    case oneHour
    case fourHours
    case untilTomorrow

    var id: String { rawValue }

    var title: String {
        switch self {
        case .oneHour: return "1 Stunde"
        case .fourHours: return "4 Stunden"
        case .untilTomorrow: return "Bis morgen"
        }
    }

    func endDate(from now: Date = Date()) -> Date {
        switch self {
        case .oneHour:
            return now.addingTimeInterval(60 * 60)
        case .fourHours:
            return now.addingTimeInterval(4 * 60 * 60)
        case .untilTomorrow:
            let calendar = Calendar.current
            let tomorrow = calendar.date(byAdding: .day, value: 1, to: now) ?? now
            let startOfTomorrow = calendar.startOfDay(for: tomorrow)
            return calendar.date(byAdding: .hour, value: 9, to: startOfTomorrow) ?? startOfTomorrow
        }
    }
}

@MainActor
@Observable
final class SettingsViewModel {
    private(set) var isSaving = false
    private(set) var isDeleting = false
    var errorMessage: String?
    var infoMessage: String?

    private let directory: SquadDirectory
    private let supabase: SupabaseService
    private let authService: AuthService
    private let widgetRefresher: WidgetRefresher
    private let trackingCoordinator: TrackingCoordinator

    init(container: AppContainer) {
        self.directory = container.squadDirectory
        self.supabase = container.supabaseService
        self.authService = container.authService
        self.widgetRefresher = container.widgetRefresher
        self.trackingCoordinator = container.trackingCoordinator
    }

    var profile: UserProfile? {
        directory.profile
    }

    var isBusy: Bool {
        isSaving || isDeleting
    }

    // MARK: - Sharing controls

    func togglePanic() async {
        guard let profile else { return }
        if profile.isPaused() {
            await resumeSharing()
        } else {
            await pauseAll()
        }
    }

    func pauseAll() async {
        await performSettingAction(
            successMessage: "Teilen gestoppt. Dein Standort ist für andere entfernt."
        ) { uid in
            try await self.supabase.updateSharingMode(uid: uid, mode: .paused, pausedUntil: nil)
            // Remove the document immediately. The profile listener also stops
            // all location updates and removes it while paused.
            try? await self.supabase.deleteLocation(uid: uid)
        }
    }

    func resumeSharing() async {
        await performSettingAction(successMessage: "Teilen ist wieder live.") { uid in
            try await self.supabase.updateSharingMode(uid: uid, mode: .live, pausedUntil: nil)
        }
    }

    func startTimer(_ choice: TimerChoice) async {
        let until = choice.endDate()
        await performSettingAction(successMessage: "Timer gestartet: \(choice.title).") { uid in
            try await self.supabase.updateSharingMode(uid: uid, mode: .timed, pausedUntil: until)
            try? await self.supabase.deleteLocation(uid: uid)
        }
    }

    func setPrecision(_ precision: SharingPrecision) async {
        guard profile?.sharingPrecision != precision else { return }
        let message = precision == .coarse
            ? "Grobe Präzision aktiv. Neue Standorte werden auf zwei Nachkommastellen gerundet."
            : "Präzise Standorte aktiv."
        await performSettingAction(successMessage: message) { uid in
            try await self.supabase.setSharingPrecision(uid: uid, precision: precision)
        }
    }

    // MARK: - Account

    func signOut() {
        Task { await authService.signOut() }
    }

    func deleteAccount(password: String) async {
        guard !isDeleting else { return }
        guard !password.isEmpty else {
            errorMessage = "Bitte gib dein Passwort ein."
            return
        }
        isDeleting = true
        errorMessage = nil
        infoMessage = nil
        defer { isDeleting = false }
        do {
            try await authService.deleteAccount(password: password)
        } catch {
            errorMessage = error.userMessage
        }
    }

    private func performSettingAction(
        successMessage: String,
        block: @escaping (String) async throws -> Void
    ) async {
        guard !isBusy else { return }
        guard let uid = authService.currentUid else {
            errorMessage = AppError.notAuthenticated.userMessage
            return
        }
        isSaving = true
        errorMessage = nil
        infoMessage = nil
        defer { isSaving = false }
        do {
            try await block(uid)
            infoMessage = successMessage
            trackingCoordinator.permissionsChanged()
            await widgetRefresher.refresh()
        } catch {
            errorMessage = error.userMessage
        }
    }
}
