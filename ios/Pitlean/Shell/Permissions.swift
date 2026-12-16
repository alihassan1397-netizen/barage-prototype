import AVFoundation
import CoreLocation
import UIKit
import UserNotifications

/// Ali (Dec 16): every permission is asked once, right at the first launch, never later inside the app.
/// Order: location (iOS only offers "While Using" first) -> straight away the upgrade to "Always" ->
/// notifications -> camera. Each step waits for the answer before the next prompt shows.
/// After the first launch nothing here runs again; iOS itself never shows a prompt twice.
final class Permissions: NSObject, CLLocationManagerDelegate {
    static let shared = Permissions()
    private static let doneKey = "pl.perms.asked.v1"
    private let mgr = CLLocationManager()
    private var step = 0
    private var finished: (() -> Void)?

    var alreadyAsked: Bool { UserDefaults.standard.bool(forKey: Self.doneKey) }

    func runFirstLaunch(_ done: @escaping () -> Void) {
        guard !alreadyAsked else { return done() }
        finished = done
        mgr.delegate = self
        step = 1
        switch mgr.authorizationStatus {
        case .notDetermined: mgr.requestWhenInUseAuthorization()
        case .authorizedWhenInUse: askAlways()
        default: notifications()
        }
    }

    private func askAlways() {
        step = 2
        mgr.requestAlwaysAuthorization()
        // iOS answers with no callback when it decides not to show the upgrade prompt: move on anyway.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
            guard let self, self.step == 2, !self.promptUp else { return }
            self.notifications()
        }
    }

    /// true while a system prompt covers the app (the app is then inactive)
    private var promptUp: Bool { UIApplication.shared.applicationState != .active }

    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        switch (step, m.authorizationStatus) {
        case (1, .authorizedWhenInUse): askAlways()
        case (1, .notDetermined): break
        case (1, _): notifications()
        case (2, .authorizedAlways), (2, .denied), (2, .restricted): notifications()
        default: break
        }
    }

    // the "Change to Always Allow" sheet can close with no status change (Keep "While Using"): catch that here
    @objc private func becameActive() {
        if step == 2 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in guard let self, self.step == 2, !self.promptUp else { return }; self.notifications() } }
    }

    override init() {
        super.init()
        NotificationCenter.default.addObserver(self, selector: #selector(becameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    private func notifications() {
        guard step < 3 else { return }
        step = 3
        Push.shared.ask { [weak self] in DispatchQueue.main.async { self?.camera() } }
    }

    private func camera() {
        step = 4
        if AVCaptureDevice.authorizationStatus(for: .video) == .notDetermined {
            AVCaptureDevice.requestAccess(for: .video) { _ in DispatchQueue.main.async { self.finish() } }
        } else { finish() }
    }

    private func finish() {
        step = 5
        UserDefaults.standard.set(true, forKey: Self.doneKey)
        let f = finished; finished = nil; f?()
    }
}
