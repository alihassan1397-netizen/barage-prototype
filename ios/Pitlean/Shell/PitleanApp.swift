import SwiftUI

/// Pitlean for iPhone: the real Pitlean app (same design and code as pitlean.com) in a native shell.
/// The shell adds what Safari can't: GPS that keeps recording with the screen off, motion sensors without
/// Safari's permission popups, and the screen kept awake during a ride.
@main
struct PitleanApp: App {
    @UIApplicationDelegateAdaptor(PushDelegate.self) var push
    var body: some Scene {
        WindowGroup {
            WebShell()
                .ignoresSafeArea()
                .background(Color(red: 0.02, green: 0.02, blue: 0.024))
                .preferredColorScheme(.dark)
                .onOpenURL { NotificationCenter.default.post(name: .plOpenURL, object: $0) }
        }
    }
}

struct WebShell: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebVC { WebVC() }
    func updateUIViewController(_ vc: WebVC, context: Context) {}
}

extension Notification.Name {
    /// a pitlean:// link opened the app (taps on the ride Live Activity)
    static let plOpenURL = Notification.Name("plOpenURL")
}
