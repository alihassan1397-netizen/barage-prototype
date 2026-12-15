import CoreLocation
import UIKit

/// iOS location for the page. Normal: only while the page watches. Ride (page holds a screen wake lock):
/// best accuracy, keeps running with the screen off or in another app; fixes taken in the background are
/// kept and handed to the page, with their real times, as soon as the app is back in front.
final class NativeGPS: NSObject, CLLocationManagerDelegate {
    var deliver: (([[String: Double]]) -> Void)?
    var denied: (() -> Void)?

    private let mgr = CLLocationManager()
    private var watching = false
    private var riding = false
    private var pending: [[String: Double]] = []
    private var bgSession: AnyObject?

    override init() {
        super.init()
        mgr.delegate = self
        mgr.desiredAccuracy = kCLLocationAccuracyBest
        mgr.distanceFilter = kCLDistanceFilterNone
        mgr.activityType = .automotiveNavigation
        mgr.pausesLocationUpdatesAutomatically = false
    }

    private var inFront: Bool { UIApplication.shared.applicationState == .active }

    func setWatching(_ on: Bool) {
        watching = on
        update()
    }

    func oneShot() {
        ask()
        mgr.requestLocation()
    }

    func setRiding(_ on: Bool) {
        guard on != riding else { return }
        riding = on
        if on {
            mgr.desiredAccuracy = kCLLocationAccuracyBestForNavigation
            if mgr.authorizationStatus == .authorizedAlways || mgr.authorizationStatus == .authorizedWhenInUse {
                mgr.allowsBackgroundLocationUpdates = true
                mgr.showsBackgroundLocationIndicator = true
            }
            if #available(iOS 17.0, *) { bgSession = CLBackgroundActivitySession() }
        } else {
            mgr.desiredAccuracy = kCLLocationAccuracyBest
            mgr.allowsBackgroundLocationUpdates = false
            if #available(iOS 17.0, *) { (bgSession as? CLBackgroundActivitySession)?.invalidate() }
            bgSession = nil
        }
        update()
    }

    private func ask() {
        if mgr.authorizationStatus == .notDetermined { mgr.requestWhenInUseAuthorization() }
    }

    private func update() {
        if watching || riding { ask(); mgr.startUpdatingLocation() } else { mgr.stopUpdatingLocation() }
    }

    func flush() {
        guard !pending.isEmpty else { return }
        let p = pending; pending = []
        deliver?(p)
    }

    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        switch m.authorizationStatus {
        case .denied, .restricted: denied?()
        case .authorizedWhenInUse, .authorizedAlways:
            if riding { m.allowsBackgroundLocationUpdates = true; m.showsBackgroundLocationIndicator = true }
            update()
        default: break
        }
    }

    func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        let fixes = locs.filter { $0.horizontalAccuracy >= 0 }.map { l -> [String: Double] in
            var f: [String: Double] = ["lat": l.coordinate.latitude, "lng": l.coordinate.longitude, "acc": l.horizontalAccuracy,
                                       "ts": (l.timestamp.timeIntervalSince1970 * 1000).rounded()]
            if l.verticalAccuracy >= 0 { f["alt"] = l.altitude; f["altAcc"] = l.verticalAccuracy }
            if l.course >= 0 { f["hdg"] = l.course }
            if l.speed >= 0 { f["spd"] = l.speed }
            return f
        }
        if inFront {
            flush()
            deliver?(fixes)
        } else if riding {
            pending.append(contentsOf: fixes)
            if pending.count > 20000 { pending.removeFirst(pending.count - 20000) }
        }
    }

    func locationManager(_ m: CLLocationManager, didFailWithError e: Error) {
        if (e as? CLError)?.code == .denied { denied?() }
    }
}
