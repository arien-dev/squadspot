import CoreLocation
import Foundation
import Observation

/// Wraps CLLocationManager. Uses significant-change monitoring in combination
/// with adaptive continuous updates: high accuracy while moving, hundred-metre
/// accuracy while stationary. When-in-use and Always authorization are handled
/// as two explicit steps by the onboarding UI.
@Observable
final class LocationManager: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()

    private(set) var authorizationStatus: CLAuthorizationStatus = .notDetermined
    private(set) var currentLocation: CLLocation?
    private(set) var isTracking = false

    @ObservationIgnored var onLocationUpdate: ((CLLocation) -> Void)?
    @ObservationIgnored var onAuthorizationChange: ((CLAuthorizationStatus) -> Void)?

    @ObservationIgnored private var isMonitoringSignificant = false
    @ObservationIgnored private var isMoving = false
    @ObservationIgnored private var lastDeliveredLocation: CLLocation?
    @ObservationIgnored private var lastMovementAt = Date()

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
        manager.distanceFilter = 100
        manager.activityType = .otherNavigation
        manager.pausesLocationUpdatesAutomatically = false
        manager.showsBackgroundLocationIndicator = true
        authorizationStatus = manager.authorizationStatus
    }

    var isAuthorized: Bool {
        authorizationStatus == .authorizedAlways || authorizationStatus == .authorizedWhenInUse
    }

    var isAuthorizedAlways: Bool {
        authorizationStatus == .authorizedAlways
    }

    // MARK: - Permission requests

    func requestWhenInUse() {
        manager.requestWhenInUseAuthorization()
    }

    func requestAlways() {
        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse:
            manager.requestAlwaysAuthorization()
        default:
            break
        }
    }

    // MARK: - Tracking lifecycle

    /// Starts significant-change monitoring and adaptive continuous updates
    /// when the app has at least When-in-Use authorization.
    func startIfAuthorized() {
        let status = manager.authorizationStatus
        guard status == .authorizedAlways || status == .authorizedWhenInUse else { return }

        manager.allowsBackgroundLocationUpdates = (status == .authorizedAlways)
        manager.pausesLocationUpdatesAutomatically = false
        applyAdaptiveFilter()

        if !isMonitoringSignificant {
            manager.startMonitoringSignificantLocationChanges()
            isMonitoringSignificant = true
        }
        manager.startUpdatingLocation()
        isTracking = true
    }

    /// Stops all updates. Called while sharing is paused or signed out.
    func stopUpdates() {
        manager.stopUpdatingLocation()
        if isMonitoringSignificant {
            manager.stopMonitoringSignificantLocationChanges()
            isMonitoringSignificant = false
        }
        manager.allowsBackgroundLocationUpdates = false
        isTracking = false
    }

    private func applyAdaptiveFilter() {
        manager.desiredAccuracy = isMoving ? kCLLocationAccuracyBest : kCLLocationAccuracyHundredMeters
        manager.distanceFilter = isMoving ? 15 : 100
    }

    /// True when the last fix is recent enough to be re-published after a
    /// settings or squad change without pretending an old fix is new.
    var hasRecentFix: Bool {
        guard let currentLocation else { return false }
        let age = Date().timeIntervalSince(currentLocation.timestamp)
        return age >= 0 && age <= 120
    }

    // MARK: - CLLocationManagerDelegate

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        authorizationStatus = status
        onAuthorizationChange?(status)
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let location = locations.last else { return }
        currentLocation = location

        let now = Date()
        let moved = lastDeliveredLocation.map { last -> Bool in
            location.distance(from: last) >= 25
        } ?? false
        let movingNow = location.speed > 1.2 || moved
        let wasMoving = isMoving

        if movingNow {
            isMoving = true
            lastMovementAt = now
        } else if isMoving && now.timeIntervalSince(lastMovementAt) > 300 {
            isMoving = false
        }
        lastDeliveredLocation = location

        if isMoving != wasMoving && isTracking {
            applyAdaptiveFilter()
        }

        onLocationUpdate?(location)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if let clError = error as? CLError, clError.code == .denied {
            stopUpdates()
            let status = manager.authorizationStatus
            authorizationStatus = status
            onAuthorizationChange?(status)
        }
    }
}
