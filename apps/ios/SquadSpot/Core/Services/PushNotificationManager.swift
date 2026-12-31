import UIKit
import UserNotifications

/// Manages local notifications and notification taps. SquadSpot has no remote
/// push: the app posts local notifications for events it observes while it is
/// running.
final class PushNotificationManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = PushNotificationManager()

    var onRefreshRequested: (() -> Void)?
    var onOpenSquad: ((String) -> Void)?

    private var isConfigured = false

    private override init() {
        super.init()
    }

    /// Call once at app start.
    func configure() {
        guard !isConfigured else { return }
        isConfigured = true
        UNUserNotificationCenter.current().delegate = self
    }

    @discardableResult
    func requestAuthorization() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound])) ?? false
    }

    func notificationAuthorizationGranted() async -> Bool {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        return settings.authorizationStatus == .authorized
            || settings.authorizationStatus == .provisional
            || settings.authorizationStatus == .ephemeral
    }

    /// Shows a local notification when notifications are allowed. The squad ID
    /// travels in userInfo so a tap opens the squad deep link.
    func postLocalNotification(title: String, body: String, squadId: String?) {
        Task {
            guard await notificationAuthorizationGranted() else { return }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            if let squadId {
                content.userInfo = ["squadId": squadId]
            }
            let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
            try? await UNUserNotificationCenter.current().add(request)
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
