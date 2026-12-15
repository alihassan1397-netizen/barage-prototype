import CoreLocation
import Combine

/// One location manager for the whole app. During a ride it keeps running with the screen off
/// (background location mode + CLBackgroundActivitySession), like a nav app.
final class LocationHub: NSObject, ObservableObject, CLLocationManagerDelegate {
    static let shared = LocationHub()

    @Published private(set) var last: CLLocation?
    @Published private(set) var auth: CLAuthorizationStatus = .notDetermined

    /// Extra listeners (the ride recorder) get every fix.
    var onFix: ((CLLocation) -> Void)?

    private let mgr = CLLocationManager()
    private var riding = false
    private var bgSession: AnyObject?

    override init() {
        super.init()
        mgr.delegate = self
        mgr.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        mgr.distanceFilter = 10
        mgr.activityType = .automotiveNavigation
        auth = mgr.authorizationStatus
    }

    var allowed: Bool { auth == .authorizedWhenInUse || auth == .authorizedAlways }

    func requestAndStart() {
        if auth == .notDetermined { mgr.requestWhenInUseAuthorization() }
        mgr.startUpdatingLocation()
    }

    /// Ride mode: best accuracy, every metre, keeps going in the background.
    func startRide() {
        riding = true
        requestAndStart()
        mgr.desiredAccuracy = kCLLocationAccuracyBestForNavigation
        mgr.distanceFilter = kCLDistanceFilterNone
        mgr.pausesLocationUpdatesAutomatically = false
        mgr.allowsBackgroundLocationUpdates = true
        mgr.showsBackgroundLocationIndicator = true
        if #available(iOS 17.0, *) { bgSession = CLBackgroundActivitySession() }
        mgr.startUpdatingLocation()
    }

    func stopRide() {
        riding = false
        if #available(iOS 17.0, *) { (bgSession as? CLBackgroundActivitySession)?.invalidate() }
        bgSession = nil
        mgr.allowsBackgroundLocationUpdates = false
        mgr.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        mgr.distanceFilter = 10
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        auth = manager.authorizationStatus
        if allowed { manager.startUpdatingLocation() }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        for l in locations { onFix?(l) }
        if let l = locations.last { last = l }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}
