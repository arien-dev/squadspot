import Foundation
import Supabase

/// Manual dependency container. It is created once in SquadSpotApp and passed
/// explicitly through the view tree. MainActor-isolated because it owns the
/// main-actor UI state services.
@MainActor
final class AppContainer {
    let sharedStore: SharedStore
    let supabaseService: SupabaseService
    let authService: AuthService
    let locationManager: LocationManager
    let pushManager: PushNotificationManager
    let squadDirectory: SquadDirectory
    let widgetRefresher: WidgetRefresher
    let trackingCoordinator: TrackingCoordinator
    let router: AppRouter

    init() {
        let sharedStore = SharedStore()
        let client = SupabaseClient(supabaseURL: SupabaseConfig.url, supabaseKey: SupabaseConfig.anonKey)
        let supabase = SupabaseService(client: client)
        let auth = AuthService(client: client, sharedStore: sharedStore)
        let locationManager = LocationManager()
        let pushManager = PushNotificationManager.shared
        let directory = SquadDirectory(client: client, supabase: supabase)
        let refresher = WidgetRefresher(supabase: supabase, auth: auth, sharedStore: sharedStore)
        let coordinator = TrackingCoordinator(
            locationManager: locationManager,
            directory: directory,
            supabase: supabase,
            auth: auth,
            sharedStore: sharedStore,
            widgetRefresher: refresher
        )
        let router = AppRouter()

        self.sharedStore = sharedStore
        self.supabaseService = supabase
        self.authService = auth
        self.locationManager = locationManager
        self.pushManager = pushManager
        self.squadDirectory = directory
        self.widgetRefresher = refresher
        self.trackingCoordinator = coordinator
        self.router = router

        pushManager.configure()
        pushManager.onRefreshRequested = { [weak refresher] in
            guard let refresher else { return }
            Task { await refresher.refresh() }
        }
        pushManager.onOpenSquad = { [weak router] squadId in
            router?.openSquad(squadId)
        }
        directory.onLocalNotification = { title, body, squadId in
            pushManager.postLocalNotification(title: title, body: body, squadId: squadId)
        }
    }
}
