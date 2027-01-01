import SwiftUI

struct AuthView: View {
    @State private var model: AuthViewModel
    @Environment(\.colorScheme) private var scheme

    init(container: AppContainer) {
        _model = State(initialValue: AuthViewModel(authService: container.authService))
    }

    var body: some View {
        @Bindable var model = model
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                BrandMark()

                Spacer().frame(height: 46)
                Text("Wo ist\ndein Squad?")
                    .font(.squadDisplay)
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                    .fixedSize(horizontal: false, vertical: true)
                Spacer().frame(height: 12)
                Text("Live-Standorte für deine Leute. Präzise, pausierbar und ohne Lärm.")
                    .font(.squadBody)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))

                Spacer().frame(height: 30)
                PillPicker(
                    options: AuthMode.allCases,
                    selection: $model.mode,
                    isEnabled: !model.isLoading
                ) { option in
                    option.label
                }

                Spacer().frame(height: 16)
                GlassCard {
                    VStack(alignment: .leading, spacing: 12) {
                        if model.mode == .register {
                            labeledTextField(
                                "Anzeigename",
                                text: $model.displayName,
                                placeholder: "Wie sollen dich deine Leute sehen?",
                                capitalization: .words,
                                submitLabel: .next
                            )
                        }

                        labeledTextField(
                            "E-Mail",
                            text: $model.email,
                            placeholder: "du@example.com",
                            keyboardType: .emailAddress,
                            capitalization: .never,
                            submitLabel: .next
                        )
                        .textContentType(.emailAddress)

                        VStack(alignment: .leading, spacing: 6) {
                            SquadFieldLabel(
                                text: model.mode == .register
                                    ? "Passwort (mind. 8 Zeichen)"
                                    : "Passwort"
                            )
                            SecureField(
                                "",
                                text: $model.password,
                                prompt: Text("••••••••")
                                    .foregroundStyle(SquadTheme.textTertiary(scheme))
                            )
                            .textContentType(model.mode == .register ? .newPassword : .password)
                            .submitLabel(.done)
                            .onSubmit { submit() }
                            .squadField()
                        }
                        .disabled(model.isLoading)

                        if let error = model.errorMessage {
                            ErrorBanner(message: error)
                        }
                        if let info = model.infoMessage {
                            InfoBanner(message: info)
                        }

                        SquadPrimaryButton(
                            title: model.mode == .login ? "Anmelden" : "Konto erstellen",
                            isLoading: model.isLoading,
                            action: submit
                        )
                        .padding(.top, 4)

                        if model.mode == .login {
                            HStack {
                                Spacer()
                                Button("Passwort vergessen?") {
                                    Task { await model.sendPasswordReset() }
                                }
                                .font(.squadLabel)
                                .foregroundStyle(SquadTheme.textSecondary(scheme))
                                .disabled(model.isLoading)
                            }
                        }
                    }
                }

                Spacer().frame(height: 16)
                HStack(spacing: 12) {
                    Rectangle()
                        .fill(SquadTheme.border(scheme))
                        .frame(height: 1)
                    Text("oder")
                        .font(.squadCaption)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                    Rectangle()
                        .fill(SquadTheme.border(scheme))
                        .frame(height: 1)
                }

                Spacer().frame(height: 16)
                Button {
                    Task { await model.signInWithGoogle() }
                } label: {
                    HStack(spacing: 10) {
                        if model.isLoading {
                            ProgressView()
                                .tint(SquadTheme.textPrimary(scheme))
                                .scaleEffect(0.85)
                        } else {
                            Image(systemName: "globe")
                                .font(.system(size: 16, weight: .semibold))
                        }
                        Text("Mit Google anmelden")
                            .font(.squadLabel)
                    }
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .padding(.horizontal, 20)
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
                .disabled(model.isLoading)

                Spacer().frame(height: 24)
                Text("Dein Standort wird nur mit deinen Squads geteilt. Pausieren stoppt das Teilen sofort. Ohne Update verschwindet dein Standort nach 24 Stunden.")
                    .font(.squadBodyMedium)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
            }
            .padding(.horizontal, 24)
            .padding(.top, 28)
            .padding(.bottom, 36)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(SquadTheme.background(scheme).ignoresSafeArea())
    }

    private func submit() {
        Task { await model.submit() }
    }

    @ViewBuilder
    private func labeledTextField(
        _ label: String,
        text: Binding<String>,
        placeholder: String,
        keyboardType: UIKeyboardType = .default,
        capitalization: TextInputAutocapitalization = .never,
        submitLabel: SubmitLabel = .next
    ) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            SquadFieldLabel(text: label)
            TextField(
                "",
                text: text,
                prompt: Text(placeholder).foregroundStyle(SquadTheme.textTertiary(scheme))
            )
            .keyboardType(keyboardType)
            .textInputAutocapitalization(capitalization)
            .autocorrectionDisabled()
            .submitLabel(submitLabel)
            .squadField()
        }
        .disabled(model.isLoading)
    }
}
