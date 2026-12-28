import SwiftUI

struct MainTabView: View {
    let container: AppContainer
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        @Bindable var router = container.router
        TabView(selection: $router.selectedTab) {
            MapView(container: container)
                .tabItem {
                    Label("Karte", systemImage: "map")
                }
                .tag(AppRouter.Tab.map)

            SquadsView(container: container)
                .tabItem {
                    Label("Squads", systemImage: "person.3")
                }
                .tag(AppRouter.Tab.squads)

            SettingsView(container: container)
                .tabItem {
                    Label("Einstellungen", systemImage: "gearshape")
                }
                .tag(AppRouter.Tab.settings)
        }
        .tint(SquadTheme.textPrimary(scheme))
    }
}
