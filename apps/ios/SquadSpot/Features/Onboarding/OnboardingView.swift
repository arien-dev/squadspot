import SwiftUI
import UIKit

struct OnboardingView: View {
    let container: AppContainer

    @Environment(\.colorScheme) private var scheme
    @Environment(\.openURL) private var openURL
    @State private var notificationsGranted = false
    @State private var didAttemptAlways = false

    private var locationManager: LocationManager { container.locationManager }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                BrandMark()

                Spacer().frame(height: 36)
                Text("Dein Squad.\nDein Standort.\nDeine Regeln.")
                    .font(.squadDisplay)
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                    .fixedSize(horizontal: false, vertical: true)
                Spacer().frame(height: 12)
                Text("SquadSpot zeigt deinen Freunden, wo du gerade bist – nur solange du es willst. Standorte werden nie an Dritte verkauft und nie für Werbung genutzt.")
                    .font(.squadBody)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))

                Spacer().frame(height: 24)
                GlassCard {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionLabel("So funktioniert's")
                        PrincipleRow(number: "01", title: "Squad wählen", text: "Du teilst nur mit Mitgliedern deiner Squads. Jeder Squad hat einen sechsstelligen Invite-Code.")
                        PrincipleRow(number: "02", title: "Modus bestimmen", text: "Live, pausiert oder mit Timer. „Alle teilen stoppen“ löscht deinen Standort sofort.")
                        PrincipleRow(number: "03", title: "Präzision wählen", text: "Präzise oder grob (auf zwei Nachkommastellen gerundet, etwa 1 km).")
                    }
                }

                Spacer().frame(height: 16)
                GlassCard {
                    VStack(alignment: .leading, spacing: 0) {
                        SectionLabel("Berechtigungen")
                        Spacer().frame(height: 6)
                        Text("Wir fragen Schritt für Schritt. Du entscheidest, ob du Hintergrund-Zugriff erlaubst.")
                            .font(.squadBodyMedium)
                            .foregroundStyle(SquadTheme.textSecondary(scheme))

                        Spacer().frame(height: 16)
                        PermissionStep(
                            number: "1",
                            title: "Standort (während der Nutzung)",
                            description: "Nötig, um deinen Standort zu ermitteln und mit deinen Squads zu teilen.",
                            granted: locationManager.isAuthorized,
                            buttonTitle: locationManager.isAuthorized ? "Erteilt" : "Erlauben",
                            buttonEnabled: !locationManager.isAuthorized,
                            action: { locationManager.requestWhenInUse() }
                        )
                        if locationManager.authorizationStatus == .denied || locationManager.authorizationStatus == .restricted {
                            SettingsHint()
                        }

                        Spacer().frame(height: 12)
                        SquadDivider()
                        Spacer().frame(height: 12)

                        PermissionStep(
                            number: "2",
                            title: "Standort im Hintergrund",
                            description: "Optional: Damit dein Squad dich auch bei geschlossener App sieht. Wähle im Systemdialog „Immer zulassen“.",
                            granted: locationManager.isAuthorizedAlways,
                            buttonTitle: locationManager.isAuthorizedAlways ? "Erteilt" : "Immer zulassen",
                            buttonEnabled: locationManager.isAuthorized && !locationManager.isAuthorizedAlways,
                            action: {
                                didAttemptAlways = true
                                locationManager.requestAlways()
                            }
                        )
                        if didAttemptAlways && locationManager.isAuthorized && !locationManager.isAuthorizedAlways {
                            SettingsHint()
                        }

                        Spacer().frame(height: 12)
                        SquadDivider()
                        Spacer().frame(height: 12)

                        PermissionStep(
                            number: "3",
                            title: "Benachrichtigungen",
                            description: "Für den dezenten Hinweis zum Teilen und Squad-Updates.",
                            granted: notificationsGranted,
                            buttonTitle: notificationsGranted ? "Erteilt" : "Erlauben",
                            buttonEnabled: !notificationsGranted,
                            action: {
                                Task {
                                    notificationsGranted = await container.pushManager.requestAuthorization()
                                }
                            }
                        )
                    }
                }

                Spacer().frame(height: 24)
                SquadPrimaryButton(title: "Weiter", action: {
                    container.pushManager.syncTokenIfPossible()
                    container.trackingCoordinator.permissionsChanged()
                    container.sharedStore.onboardingCompleted = true
                })
                Spacer().frame(height: 6)
                Button {
                    container.trackingCoordinator.permissionsChanged()
                    container.sharedStore.onboardingCompleted = true
                } label: {
                    Text("Später einrichten")
                        .font(.squadLabel)
                        .foregroundStyle(SquadTheme.textSecondary(scheme))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 24)
            .padding(.top, 28)
            .padding(.bottom, 36)
        }
        .background(SquadTheme.background(scheme).ignoresSafeArea())
        .task {
            notificationsGranted = await container.pushManager.notificationAuthorizationGranted()
            container.pushManager.syncTokenIfPossible()
            container.trackingCoordinator.permissionsChanged()
        }
    }
}

private struct PrincipleRow: View {
    let number: String
    let title: String
    let text: String
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Text(number)
                .font(.squadCaption)
                .foregroundStyle(SquadTheme.textSecondary(scheme))
                .padding(.top, 2)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                Text(text)
                    .font(.squadBodyMedium)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
            }
        }
    }
}

private struct PermissionStep: View {
    let number: String
    let title: String
    let description: String
    let granted: Bool
    let buttonTitle: String
    let buttonEnabled: Bool
    let action: () -> Void
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 10) {
                Text(number)
                    .font(.squadCaption)
                    .foregroundStyle(SquadTheme.textSecondary(scheme))
                Text(title)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                Spacer(minLength: 0)
                if granted {
                    Circle()
                        .fill(SquadTheme.liveAccent(scheme))
                        .frame(width: 8, height: 8)
                }
            }
            Text(description)
                .font(.squadBodyMedium)
                .foregroundStyle(SquadTheme.textSecondary(scheme))
            SquadSecondaryButton(title: buttonTitle, action: action)
                .disabled(!buttonEnabled)
                .padding(.top, 4)
        }
    }
}

private struct SettingsHint: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Falls kein Dialog erscheint: Öffne Einstellungen → Datenschutz & Sicherheit → Standort → SquadSpot und wähle „Immer“.")
                .font(.squadCaption)
                .foregroundStyle(SquadTheme.textSecondary(scheme))
            Button("Einstellungen öffnen") {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    openURL(url)
                }
            }
            .font(.squadLabel)
            .foregroundStyle(SquadTheme.textPrimary(scheme))
        }
        .padding(.top, 8)
    }
}
