import Foundation

/// Manual dependency container. It is created once in SquadSpotApp after
/// FirebaseApp.configure() and passed explicitly through the view tree.
/// MainActor-isolated because it owns the main-actor UI state services.
@MainActor
final class AppContainer {
    let sharedStore: SharedStore
    let firestoreService: FirestoreService
    let authService: AuthService
    let locationManager: LocationManager
    let pushManager: PushNotificationManager
    let squadDirectory: SquadDirectory
    let widgetRefresher: WidgetRefresher
    let trackingCoordinator: TrackingCoordinator
    let router: AppRouter

    init() {
        let sharedStore = SharedStore()
        let firestore = FirestoreService()
        let auth = AuthService(firestore: firestore, sharedStore: sharedStore)
        let locationManager = LocationManager()
        let pushManager = PushNotificationManager.shared
        let directory = SquadDirectory(firestore: firestore)
        let refresher = WidgetRefresher(firestore: firestore, auth: auth, sharedStore: sharedStore)
        let coordinator = TrackingCoordinator(
            locationManager: locationManager,
            firestore: firestore,
            auth: auth,
            sharedStore: sharedStore,
            widgetRefresher: refresher
        )
        let router = AppRouter()

        self.sharedStore = sharedStore
        self.firestoreService = firestore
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
    }
}
