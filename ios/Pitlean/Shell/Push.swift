import UIKit
import UserNotifications

/// Apple push notifications: messages, friend requests, ride invites, alerts. The page asks for permission
/// after sign-in ("pushAsk"); the device token goes to the page, which registers it with the server.
final class Push: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Push()
    weak var web: WebVC?
    private(set) var token: String?

    /// Asks once (iOS never shows the prompt again); later calls just refresh the device token.
    func ask(_ then: (() -> Void)? = nil) {
        let c = UNUserNotificationCenter.current()
        c.delegate = self
        c.requestAuthorization(options: [.alert, .badge, .sound]) { ok, _ in
            DispatchQueue.main.async { if ok { UIApplication.shared.registerForRemoteNotifications() }; then?() }
        }
    }

    func clearBadge() {
        if #available(iOS 16.0, *) { UNUserNotificationCenter.current().setBadgeCount(0) }
        else { UIApplication.shared.applicationIconBadgeNumber = 0 }
    }

    func gotToken(_ data: Data) {
        let t = data.map { String(format: "%02x", $0) }.joined()
        token = t
        web?.run("window.__PLN&&__PLN.pushToken(\"\(t)\")")
    }

    // In the app: the page shows its own in-app banner, so no system banner on top. The page still fetches
    // the new message straight away, in case its live connection dropped.
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        arrived(n.request.content.userInfo)
        done([])
    }

    /// A push reached the phone (app open, or woken in the background by "content-available"), like WhatsApp:
    /// the page reloads its chats (it runs as soon as iOS lets the page run) and the message is marked
    /// delivered on the server right away, so the sender sees it reached this phone.
    func arrived(_ info: [AnyHashable: Any], done: (() -> Void)? = nil) {
        let pl = info["pl"] as? [String: Any] ?? [:]
        let s = (try? JSONSerialization.data(withJSONObject: pl)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        DispatchQueue.main.async {
            self.web?.run("window.__PLN&&__PLN.pushIn&&__PLN.pushIn(\(s))")
            if (pl["k"] as? String) == "dm" { LiveShare.shared.rpc("dm_mark_delivered") { done?() } } else { done?() }
        }
    }

    // Tapped: open the chat / notifications in the page.
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse,
                                withCompletionHandler done: @escaping () -> Void) {
        let pl = r.notification.request.content.userInfo["pl"] as? [String: Any] ?? [:]
        if let d = try? JSONSerialization.data(withJSONObject: pl), let s = String(data: d, encoding: .utf8) {
            DispatchQueue.main.async { self.web?.run("window.__PLN&&__PLN.pushOpen(\(s))") }
        }
        done()
    }
}

final class PushDelegate: NSObject, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        // GPS first: when iOS relaunches the app in the background because the rider moved, the kept ride resumes here
        _ = NativeGPS.shared
        NativeGPS.shared.bgFix = { l in LiveShare.shared.fix(l) }
        UNUserNotificationCenter.current().delegate = Push.shared
        // already allowed earlier: refresh the token straight away
        UNUserNotificationCenter.current().getNotificationSettings { s in
            if [.authorized, .provisional, .ephemeral].contains(s.authorizationStatus) { DispatchQueue.main.async { app.registerForRemoteNotifications() } }
        }
        return true
    }
    func applicationWillTerminate(_ app: UIApplication) { NativeGPS.shared.willTerminate() }
    func application(_ app: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken t: Data) { Push.shared.gotToken(t) }
    func application(_ app: UIApplication, didFailToRegisterForRemoteNotificationsWithError e: Error) {}
    // background push (content-available): iOS gives the app a few seconds to fetch the new message
    func application(_ app: UIApplication, didReceiveRemoteNotification info: [AnyHashable: Any],
                     fetchCompletionHandler done: @escaping (UIBackgroundFetchResult) -> Void) {
        Push.shared.arrived(info) { done(.newData) }
    }
}
