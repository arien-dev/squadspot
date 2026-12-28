import SwiftUI

struct RootView: View {
    let container: AppContainer

    @State private var session: SessionViewModel
    @Environment(\.colorScheme) private var scheme

    init(container: AppContainer) {
        self.container = container
        _session = State(initialValue: SessionViewModel(container: container))
    }

    var body: some View {
        Group {
            switch session.phase {
            case .loading:
                SplashView()
            case .signedOut:
                AuthView(container: container)
            case .signedIn:
                if container.squadDirectory.profile == nil {
                    SplashView()
                } else if !container.sharedStore.onboardingCompleted {
                    OnboardingView(container: container)
                } else {
                    MainTabView(container: container)
                }
            }
        }
        .background(SquadTheme.background(scheme).ignoresSafeArea())
    }
}

struct SplashView: View {
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        ZStack {
            SquadTheme.background(scheme).ignoresSafeArea()
            VStack(spacing: 20) {
                Text("SQUADSPOT")
                    .font(.squadSection)
                    .tracking(2)
                    .foregroundStyle(SquadTheme.textPrimary(scheme))
                ProgressView()
                    .tint(SquadTheme.textPrimary(scheme))
            }
        }
    }
}
