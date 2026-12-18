import CoreLocation
import UIKit
import UserNotifications

/// iOS location for the page. Normal: only while the page watches. Ride (page holds a screen wake lock):
/// best accuracy, keeps running with the screen off or in another app; fixes taken in the background are
/// kept and handed to the page, with their real times, as soon as the app is back in front.
///
/// Rides survive the app being closed (Ali 09:03Z Dec 17: "life360 records your live location even if the app is
/// fully closed"): every ride fix is written to RideLog on the phone, the ride state is remembered, and iOS is asked to
/// relaunch the app when the rider moves (significant-change monitoring + a small geofence around the last point),
/// which works even after the app is swiped away. On relaunch the ride carries on recording in the background and
/// the page takes the points back when it opens (rideInfo / RideLog.read).
/// With "Always" location there is no blue location pill (showsBackgroundLocationIndicator = false).
final class NativeGPS: NSObject, CLLocationManagerDelegate {
    static let shared = NativeGPS()

    var deliver: (([[String: Double]]) -> Void)?
    var denied: (() -> Void)?
    /// each fix taken while the app is in the background during a ride (live map sharing)
    var bgFix: ((CLLocation) -> Void)?
    /// every fix during a ride, in front or not (the CarPlay ride screen counts speed, distance and time from these)
    var rideFix: ((CLLocation) -> Void)?
    /// what happened in the background, for checking a ride afterwards (window.__PLN.diag in the page)
    private(set) var bgCount = 0
    private(set) var bgLast: Double = 0
    /// the app was relaunched (or reopened) with a ride still going that the page has not picked up yet
    private(set) var resumed = false
    /// the page asked for the kept points (it is carrying the kept ride on)
    var taken = false

    private let mgr = CLLocationManager()
    private var watching = false
    private var riding = false
    private var paused = false
    private var pending: [[String: Double]] = []
    private var bgSession: AnyObject?
    private var lastFix: CLLocation?
    private var anchor: CLLocation?          // where the rider last was when moving (for the parked check)
    private var movedAt = Date()

    private let D = UserDefaults.standard
    private static let kOn = "pl.ride.on", kT0 = "pl.ride.t0", kAck = "pl.ride.ack", kCarStop = "pl.ride.carStop"
    private static let regionId = "pl.ride.here"
    /// parked this long with the app in the background = stop the precise GPS to save battery; moving again wakes it
    private static let parkAfter: TimeInterval = 20 * 60

    override init() {
        super.init()
        mgr.delegate = self
        mgr.desiredAccuracy = kCLLocationAccuracyBest
        mgr.distanceFilter = kCLDistanceFilterNone
        mgr.activityType = .automotiveNavigation
        mgr.pausesLocationUpdatesAutomatically = false
        for r in mgr.monitoredRegions where r.identifier == Self.regionId { mgr.stopMonitoring(for: r) }
        mgr.stopMonitoringSignificantLocationChanges()
        // a ride that was going when the app was closed: keep recording it, unless it went quiet over 2 h ago
        // (then the page just saves what was kept)
        if D.bool(forKey: Self.kOn) {
            if Date().timeIntervalSince1970 * 1000 - RideLog.lastTs < 2 * 3600 * 1000 {
                riding = true; resumed = true
                startRideGPS()
            } else {
                D.set(false, forKey: Self.kOn)
            }
        }
    }

    private var inFront: Bool { UIApplication.shared.applicationState == .active }
    private var always: Bool { mgr.authorizationStatus == .authorizedAlways }
    private var allowed: Bool { always || mgr.authorizationStatus == .authorizedWhenInUse }

    func setWatching(_ on: Bool) {
        watching = on
        update()
    }

    func oneShot() {
        if ghostIdle { giveLastKnown(); return }
        ask()
        mgr.requestLocation()
    }

    /// Ali 11:13Z Dec 17: in Ghost mode the iPhone must not show the location icon at all. Outside a ride the app then
    /// never turns the GPS on; the page gets the last position iOS already knows (no icon for that). A ride still
    /// needs the GPS to record, Ghost or not.
    private var ghostIdle: Bool { !riding && !LiveShare.shared.visible }
    func ghostChanged() { update() }
    private func giveLastKnown() {
        guard let l = mgr.location, l.horizontalAccuracy >= 0 else { return }
        var f: [String: Double] = ["lat": l.coordinate.latitude, "lng": l.coordinate.longitude, "acc": max(l.horizontalAccuracy, 50),
                                   "ts": (l.timestamp.timeIntervalSince1970 * 1000).rounded()]
        if l.course >= 0 { f["hdg"] = l.course }
        deliver?([f])
    }

    /// the page took (or released) its screen wake lock: ride on / off
    func setRiding(_ on: Bool) {
        if on {
            let carryOn = resumed && taken          // the page picked up the ride the app kept going
            if !carryOn && (!riding || resumed) {
                RideLog.clear()
                D.set(Date().timeIntervalSince1970 * 1000, forKey: Self.kT0)
            }
            D.set(true, forKey: Self.kOn); D.set(false, forKey: Self.kAck); D.removeObject(forKey: Self.kCarStop)
            riding = true; resumed = false; taken = false
            startRideGPS()
        } else {
            guard riding, !resumed else { mgr.stopMonitoringSignificantLocationChanges(); return }
            riding = false; paused = false
            D.set(false, forKey: Self.kOn)
            mgr.desiredAccuracy = kCLLocationAccuracyBest
            mgr.allowsBackgroundLocationUpdates = false
            mgr.stopMonitoringSignificantLocationChanges()
            if #available(iOS 17.0, *) { (bgSession as? CLBackgroundActivitySession)?.invalidate() }
            bgSession = nil
        }
        update()
    }

    /// The page is (re)loading: any ride it had is gone from it, so the app keeps it and the page picks it up
    /// again (Ali's ride Dec 17: a reload mid-ride wiped the page's points while the app still thought it was riding).
    func pageReloading() {
        if riding { resumed = true; taken = false }
    }

    /// the page ended the kept ride without carrying it on (saved or discarded it)
    func endKeptRide() {
        guard resumed else { return }
        resumed = false
        setRidingOffNow()
    }
    private func setRidingOffNow() {
        riding = true
        setRiding(false)
    }

    // MARK: CarPlay (Start ride / End ride on the car screen)

    /// Start ride on the car screen while the phone's page can't run (phone locked, app in the background or not opened):
    /// the app records the ride itself, exactly like a ride it kept going after a close, and the page picks it up
    /// (with every point) the next time it is in front.
    func startFromCar() {
        guard !riding else { return }
        RideLog.clear()
        D.set(Date().timeIntervalSince1970 * 1000, forKey: Self.kT0)
        D.set(true, forKey: Self.kOn); D.set(false, forKey: Self.kAck); D.removeObject(forKey: Self.kCarStop)
        riding = true; resumed = true; taken = false
        ask()
        startRideGPS()
    }

    /// End ride on the car screen: recording stops now; every point so far stays kept until the page saves the ride.
    /// The stop time is remembered, so even if the app is closed before the page runs, the ride is saved (not carried on).
    func stopFromCar() {
        guard riding else { return }
        D.set(Date().timeIntervalSince1970 * 1000, forKey: Self.kCarStop)
        resumed = false
        setRidingOffNow()
    }
    var rideT0: Double { D.double(forKey: Self.kT0) }
    /// where the phone is now (or was last): for petrol stations near you on the car screen
    var lastLocation: CLLocation? { lastFix ?? mgr.location }
    func carLocation() {
        if lastLocation == nil { ask(); mgr.requestLocation() }
    }

    private func startRideGPS() {
        mgr.desiredAccuracy = kCLLocationAccuracyBestForNavigation
        if allowed {
            mgr.allowsBackgroundLocationUpdates = true
            // with Always, iOS lets the app run in the background without the blue pill; with While Using it insists on it
            mgr.showsBackgroundLocationIndicator = !always
        }
        if !always, bgSession == nil, #available(iOS 17.0, *) { bgSession = CLBackgroundActivitySession() }
        // switched to Always: the While Using session (which forces the blue bubble) is no longer needed
        if always, bgSession != nil, #available(iOS 17.0, *) { (bgSession as? CLBackgroundActivitySession)?.invalidate(); bgSession = nil }
        paused = false; movedAt = Date()
        mgr.startUpdatingLocation()
    }

    private func ask() {
        if mgr.authorizationStatus == .notDetermined { mgr.requestWhenInUseAuthorization() }
    }

    private func update() {
        if riding && !paused { ask(); mgr.startUpdatingLocation() }
        else if watching && !ghostIdle { ask(); mgr.startUpdatingLocation() }
        else {
            mgr.stopUpdatingLocation()
            if watching { giveLastKnown() }
        }
    }

    /// The app went to the background: make sure a ride keeps its GPS (iOS needs these set while still allowed).
    func enteredBackground() {
        guard riding else {
            // Ali 10:38Z Dec 17: the blue location bubble stayed on outside rides. Outside a ride the app uses no
            // location at all once it is in the background.
            mgr.allowsBackgroundLocationUpdates = false
            mgr.stopMonitoringSignificantLocationChanges()
            mgr.stopUpdatingLocation()
            return
        }
        if !paused { startRideGPS() }
    }

    /// back in front: the page's own location watch (Live map) carries on
    func becameActive() { update() }

    /// The app is being closed (swiped away) during a ride: ask iOS to wake it as soon as the rider moves on.
    func willTerminate() {
        guard riding else { return }
        // iOS 26 no longer relaunches an app the rider swiped away, so say so at once: one tap brings the ride back
        // (every point up to now is kept in RideLog and the page picks the ride up again).
        let c = UNMutableNotificationContent()
        c.title = "Ride paused"
        c.body = "Pitlean was closed, so your ride stopped recording. Tap to carry on, nothing is lost."
        c.sound = .default
        if #available(iOS 15.0, *) { c.interruptionLevel = .timeSensitive }
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "pl.ride.closed", content: c,
            trigger: UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)))
        Thread.sleep(forTimeInterval: 0.3)   // let the request reach the system before the app is gone
        // iOS 26 no longer relaunches a swiped-away app for location, and leftover monitoring keeps the location
        // bubble showing, so stop everything; the ride state stays saved and continues when the app is opened.
        mgr.stopMonitoringSignificantLocationChanges()
        mgr.stopUpdatingLocation()
    }

    /// what the page needs to know at load: a ride the app kept (or is still keeping) that has not been saved yet
    var rideInfo: [String: Any]? {
        guard RideLog.count > 0, !D.bool(forKey: Self.kAck), !riding || resumed else { return nil }
        var r: [String: Any] = ["on": riding, "t0": D.double(forKey: Self.kT0), "n": RideLog.count]
        // ended on the car screen: the page saves it instead of carrying it on (pl/carplay.js)
        if D.double(forKey: Self.kCarStop) > 0 { r["stop"] = D.double(forKey: Self.kCarStop) }
        return r
    }

    /// the page saved the kept ride: the points are no longer needed
    func rideDone() {
        D.set(true, forKey: Self.kAck); D.removeObject(forKey: Self.kCarStop)
        if resumed { endKeptRide() }
        if !riding { RideLog.clear() }
    }

    var authText: String {
        switch mgr.authorizationStatus {
        case .authorizedAlways: return "always"
        case .authorizedWhenInUse: return "whenInUse"
        case .denied: return "denied"
        case .restricted: return "restricted"
        default: return "notDetermined"
        }
    }
    var isRiding: Bool { riding }

    func flush() {
        guard !pending.isEmpty else { return }
        let p = pending; pending = []
        deliver?(p)
    }

    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        switch m.authorizationStatus {
        case .denied, .restricted: denied?()
        case .authorizedWhenInUse, .authorizedAlways:
            if riding && !paused { startRideGPS() }
            update()
        default: break
        }
    }

    func locationManager(_ m: CLLocationManager, didExitRegion r: CLRegion) {
        m.stopMonitoring(for: r)
        if riding { startRideGPS() }
    }

    func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        let good = locs.filter { $0.horizontalAccuracy >= 0 }
        let fixes = good.map { l -> [String: Double] in
            var f: [String: Double] = ["lat": l.coordinate.latitude, "lng": l.coordinate.longitude, "acc": l.horizontalAccuracy,
                                       "ts": (l.timestamp.timeIntervalSince1970 * 1000).rounded()]
            if l.verticalAccuracy >= 0 { f["alt"] = l.altitude; f["altAcc"] = l.verticalAccuracy }
            if l.course >= 0 { f["hdg"] = l.course }
            if l.speed >= 0 { f["spd"] = l.speed }
            return f
        }
        if let l = good.last { lastFix = l }
        if riding {
            RideLog.append(fixes)
            parkCheck(good)
            for l in good { rideFix?(l) }
        }
        if inFront {
            flush()
            deliver?(fixes)
        } else if riding {
            bgCount += fixes.count
            if let l = good.last { bgLast = l.timestamp.timeIntervalSince1970 * 1000; bgFix?(l) }
            pending.append(contentsOf: fixes)
            if pending.count > 20000 { pending.removeFirst(pending.count - 20000) }
        }
    }

    /// App in the background and not moving for a long time (bike parked, app forgotten): stop the precise GPS to save
    /// the battery. Significant-change monitoring keeps watching, and the first move starts the precise GPS again.
    private func parkCheck(_ good: [CLLocation]) {
        guard let l = good.last else { return }
        let moving = l.speed > 2 || (anchor.map { l.distance(from: $0) > 150 } ?? true)
        if moving {
            anchor = l; movedAt = Date()
            if paused { startRideGPS() }
        } else if !paused, !inFront, always, Date().timeIntervalSince(movedAt) > Self.parkAfter {
            paused = true
            mgr.stopUpdatingLocation()
            mgr.startMonitoringSignificantLocationChanges()
        }
    }

    func locationManager(_ m: CLLocationManager, didFailWithError e: Error) {
        if (e as? CLError)?.code == .denied { denied?() }
    }
}
