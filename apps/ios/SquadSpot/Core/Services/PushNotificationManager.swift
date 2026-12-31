import FirebaseMessaging
import UIKit
import UserNotifications

/// Configures Firebase Messaging and forwards APNs registration, FCM tokens,
/// foreground notifications and notification taps to the app container.
final class PushNotificationManager: NSObject, MessagingDelegate, UNUserNotificationCenterDelegate {
    static let shared = PushNotificationManager()

    var onToken: ((String) -> Void)?
    var onRefreshRequested: (() -> Void)?
    var onOpenSquad: ((String) -> Void)?

    private var isConfigured = false

    private override init() {
        super.init()
    }

    /// Call after FirebaseApp.configure().
    func configure() {
        guard !isConfigured else { return }
        isConfigured = true
        Messaging.messaging().delegate = self
        UNUserNotificationCenter.current().delegate = self
    }

    @discardableResult
    func requestAuthorization() async -> Bool {
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound])) ?? false
        if granted {
            await MainActor.run {
                UIApplication.shared.registerForRemoteNotifications()
            }
            syncTokenIfPossible()
        }
        return granted
    }

    func notificationAuthorizationGranted() async -> Bool {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        return settings.authorizationStatus == .authorized
            || settings.authorizationStatus == .provisional
            || settings.authorizationStatus == .ephemeral
    }

    func syncTokenIfPossible() {
        Messaging.messaging().token { [weak self] token, _ in
            guard let token else { return }
            DispatchQueue.main.async {
                self?.onToken?(token)
            }
        }
    }

    /// Re-registers for APNs when notifications are already allowed, then
    /// syncs the FCM token. APNs registration is per app launch, so this must
    /// run on every sign-in, not only right after the permission dialog.
    func registerIfAuthorizedAndSync() async {
        let granted = await notificationAuthorizationGranted()
        guard granted else { return }
        await MainActor.run {
            UIApplication.shared.registerForRemoteNotifications()
        }
        syncTokenIfPossible()
    }

    // MARK: - APNs forwarding (called from AppDelegate)

    func didRegisterForRemoteNotifications(deviceToken: Data) {
        Messaging.messaging().apnsToken = deviceToken
        syncTokenIfPossible()
    }

    func didFailToRegisterForRemoteNotifications(error: Error) {
        // Simulators and devices without APNs provisioning do not deliver a
        // token. Token sync simply retries the next time registration succeeds.
    }

    // MARK: - MessagingDelegate

    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        guard let fcmToken else { return }
        DispatchQueue.main.async { [weak self] in
            self?.onToken?(fcmToken)
        }
    }

    // MARK: - UNUserNotificationCenterDelegate

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        onRefreshRequested?()
        return [.banner, .sound]
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        onRefreshRequested?()
        let info = response.notification.request.content.userInfo
        if let squadId = info["squadId"] as? String ?? info["squad_id"] as? String, !squadId.isEmpty {
            onOpenSquad?(squadId)
        }
    }
}
