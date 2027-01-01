import Foundation
import Observation

enum AuthMode: String, CaseIterable, Identifiable {
    case login
    case register

    var id: String { rawValue }

    var label: String {
        switch self {
        case .login: return "Anmelden"
        case .register: return "Registrieren"
        }
    }
}

@MainActor
@Observable
final class AuthViewModel {
    var mode: AuthMode = .login {
        didSet {
            if oldValue != mode {
                errorMessage = nil
                infoMessage = nil
            }
        }
    }
    var displayName: String = ""
    var email: String = ""
    var password: String = ""
    var isLoading: Bool = false
    var errorMessage: String?
    var infoMessage: String?

    private let authService: AuthService

    init(authService: AuthService) {
        self.authService = authService
    }

    func submit() async {
        guard !isLoading else { return }
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmedName = displayName.trimmingCharacters(in: .whitespacesAndNewlines)

        let validationError: String?
        if trimmedEmail.isEmpty || !trimmedEmail.contains("@") || !trimmedEmail.contains(".") {
            validationError = "Bitte gib eine gültige E-Mail-Adresse ein."
        } else if mode == .register && trimmedName.count < 2 {
            validationError = "Der Anzeigename braucht mindestens 2 Zeichen."
        } else if mode == .register && password.count < 8 {
            validationError = "Das Passwort braucht mindestens 8 Zeichen."
        } else if mode == .login && password.isEmpty {
            validationError = "Bitte gib dein Passwort ein."
        } else {
            validationError = nil
        }

        if let validationError {
            errorMessage = validationError
            infoMessage = nil
            return
        }

        isLoading = true
        errorMessage = nil
        infoMessage = nil
        defer { isLoading = false }

        do {
            if mode == .login {
                try await authService.signIn(email: trimmedEmail, password: password)
            } else {
                try await authService.register(displayName: trimmedName, email: trimmedEmail, password: password)
            }
        } catch {
            errorMessage = error.userMessage
        }
    }

    func signInWithGoogle() async {
        guard !isLoading else { return }
        isLoading = true
        errorMessage = nil
        infoMessage = nil
        defer { isLoading = false }

        do {
            try await authService.signInWithGoogle()
        } catch is CancellationError {
            // The user closed the Google sheet; no error banner needed.
        } catch {
            errorMessage = error.userMessage
        }
    }

    func sendPasswordReset() async {
        guard !isLoading else { return }
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmedEmail.contains("@"), trimmedEmail.contains(".") else {
            errorMessage = "Gib zuerst deine E-Mail-Adresse ein."
            infoMessage = nil
            return
        }
        isLoading = true
        errorMessage = nil
        infoMessage = nil
        defer { isLoading = false }
        do {
            try await authService.sendPasswordReset(email: trimmedEmail)
            infoMessage = "Wenn die Adresse existiert, ist eine Mail zum Zurücksetzen unterwegs."
        } catch {
            errorMessage = error.userMessage
        }
    }
}
