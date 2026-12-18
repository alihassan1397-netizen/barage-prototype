import CoreLocation
import UIKit

/// The ride as the car screen shows it, and the Start ride / End ride buttons there.
///
/// Numbers: while the phone's page is running a ride it sends them every second (speed, km, max lean, idle). When the page
/// is asleep (phone locked in a pocket, the usual case in a car) or the ride was started from the car with the app in the
/// background, the app counts speed, distance and time itself from the GPS fixes, like the Live Activity does.
final class CarRide {
    static let shared = CarRide()

    struct Numbers: Equatable {
        var on = false
        var demo = false
        var t0 = Date()
        var speed = 0          // km/h
        var km = 0.0
        var maxLean: Int?      // only the page knows lean (motion sensors run there)
        var idleSince: Date?
    }

    private(set) var now = Numbers()
    /// redraw the car screen
    var changed: (() -> Void)?
    /// the phone app's web page (nil when CarPlay launched the app on its own)
    weak var web: WebVC?

    private var pageAt = Date.distantPast
    private var last: CLLocation?
    private var stillAt: CLLocation?
    /// started on the car screen while the page couldn't run: the page picks the ride up when it is next in front
    private var needsResume = false
    private var needsStop = false

    init() {
        NativeGPS.shared.rideFix = { [weak self] l in self?.fix(l) }
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.phoneOpened()
        }
        // a ride already going when the car connects (kept by the app, or the page's)
        if NativeGPS.shared.isRiding {
            now.on = true
            now.t0 = Date(timeIntervalSince1970: NativeGPS.shared.rideT0 / 1000)
        }
    }

    /// the page's numbers (the same message the Live Activity gets, once a second during a ride)
    func page(_ b: [String: Any]) {
        let op = b["op"] as? String ?? "update"
        if op == "end" {
            now = Numbers(); needsStop = false; needsResume = false
            changed?(); return
        }
        pageAt = Date()
        needsResume = false
        now.on = true
        now.demo = (b["demo"] as? Int ?? 0) > 0
        if let t = b["t0"] as? Double { now.t0 = Date(timeIntervalSince1970: t / 1000) }
        if let v = b["spd"] as? Double { now.speed = max(0, Int(v.rounded())) }
        if let v = b["km"] as? Double { now.km = v }
        if let v = b["max"] as? Double { now.maxLean = Int(v.rounded()) }
        if let v = b["idle"] as? Double { now.idleSince = v >= 60 ? Date().addingTimeInterval(-v) : nil }
        last = nil
        changed?()
    }

    /// a GPS fix during a ride; used only while the page is quiet
    private func fix(_ l: CLLocation) {
        guard now.on, !now.demo, Date().timeIntervalSince(pageAt) > 3 else { return }
        if l.speed >= 0 { now.speed = Int((l.speed * 3.6).rounded()) }
        if let a = stillAt, l.distance(from: a) < 40 {
            if now.idleSince == nil, l.timestamp.timeIntervalSince(a.timestamp) >= 60 { now.idleSince = a.timestamp }
        } else { stillAt = l; now.idleSince = nil }
        if l.horizontalAccuracy >= 0, l.horizontalAccuracy <= 40 {
            if let p = last { let d = l.distance(from: p); if d > 3, d < 3000 { now.km += d / 1000 } }
            last = l
        }
        changed?()
    }

    private var pageAwake: Bool {
        guard let w = web, w.isPageReady else { return false }
        return UIApplication.shared.applicationState == .active
    }

    // MARK: buttons on the car screen

    func start() {
        guard !now.on else { return }
        now = Numbers(); now.on = true; now.t0 = Date()
        if pageAwake {
            // phone open on Pitlean: the page starts the ride itself, exactly like its own Start
            web?.run("window.__PLN&&__PLN.car('start')")
        } else {
            NativeGPS.shared.startFromCar()
            now.t0 = Date(timeIntervalSince1970: NativeGPS.shared.rideT0 / 1000)
            needsResume = true
            RideLiveActivity.shared.handle(["op": "start", "t0": now.t0.timeIntervalSince1970 * 1000, "spd": 0.0, "km": 0.0, "max": 0.0, "g": 0.0])
        }
        changed?()
    }

    func stop() {
        guard now.on else { return }
        let wasNativeOnly = needsResume
        NativeGPS.shared.stopFromCar()          // recording ends now; the points so far stay until the ride is saved
        if !now.demo {
            RideLiveActivity.shared.handle(["op": "end", "keep": 1, "spd": 0.0, "km": now.km, "max": Double(now.maxLean ?? 0)])
        }
        now = Numbers()
        if wasNativeOnly {
            needsResume = false
            needsStop = true                     // the page saves it from the kept points when it is next in front
            if pageAwake { phoneOpened() }
        } else {
            // the page's own ride: it saves it now if it can run, otherwise as soon as the phone is opened
            web?.run("window.__PLN&&__PLN.car('stop')")
            needsStop = !pageAwake
        }
        changed?()
    }

    /// The phone app came to the front: the page picks up what was done on the car screen meanwhile.
    private func phoneOpened() {
        guard let w = web, w.isPageReady else { return }
        let info = NativeGPS.shared.rideInfo
        var ride = "null"
        if let r = info, let d = try? JSONSerialization.data(withJSONObject: r), let s = String(data: d, encoding: .utf8) { ride = s }
        if needsResume {
            needsResume = false
            w.run("window.__PLN&&(__PLN.ride=\(ride),__PLN.car('resume'))")
        } else if needsStop {
            needsStop = false
            w.run(info != nil ? "window.__PLN&&(__PLN.ride=\(ride),__PLN.car('resume-stop'))" : "window.__PLN&&__PLN.car('stop')")
        }
    }
}
