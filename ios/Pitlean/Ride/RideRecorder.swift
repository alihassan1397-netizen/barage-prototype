import Foundation
import CoreMotion
import CoreLocation
import simd
import UIKit

/// Records a ride: GPS track (also with the screen off), lean angle and felt G-force from Core Motion.
///
/// Lean (same idea as pitlean.com since PR 9, but on iOS's own sensor fusion): `gravity` from CMDeviceMotion is
/// already fused with the gyro, so it doesn't jump with bumps. The phone's "upright" gravity `u` is learned from the
/// first still second (or the Calibrate button). With `s` = sideways axis and `f` = forward axis of the bike:
///   lean = -atan2(g·s, g·u)   (positive = right)
///   felt G dot: x = a·s (left turn -> dot right), y = a·f (accelerate -> dot down, brake -> dot up)
final class RideRecorder: ObservableObject {
    @Published private(set) var on = false
    @Published private(set) var startedAt: Date?
    @Published private(set) var elapsed: TimeInterval = 0
    @Published private(set) var meters: Double = 0
    @Published private(set) var speedKmh: Double = 0
    @Published private(set) var lean: Double = 0
    @Published private(set) var maxL: Double = 0
    @Published private(set) var maxR: Double = 0
    @Published private(set) var gDot: CGPoint = .zero
    @Published private(set) var gMax: Double = 0
    @Published private(set) var calibrated = false
    @Published private(set) var gpsAccuracy: Double?
    @Published private(set) var sensorsOK = false
    @Published private(set) var track: [CLLocationCoordinate2D] = []

    var bikeId = ""
    private(set) var points: [[Double]] = []

    private let motion = CMMotionManager()
    private var u: SIMD3<Double>?
    private var calBuf: [SIMD3<Double>] = []
    private var smLean = 0.0
    private var smG = SIMD2<Double>(0, 0)
    private var lastPt: CLLocation?
    private var lastGood: CLLocation?
    private var clock: Timer?
    private var speedMs = 0.0

    var still: Bool { speedMs < 1.5 }

    // MARK: start / stop

    func start(bike: String) {
        guard !on else { return }
        bikeId = bike
        on = true
        startedAt = Date(); elapsed = 0; meters = 0; speedKmh = 0; speedMs = 0
        lean = 0; smLean = 0; maxL = 0; maxR = 0; gMax = 0; gDot = .zero; smG = .zero
        points = []; track = []; lastPt = nil; lastGood = nil
        u = savedUpright(); calibrated = u != nil; calBuf = []
        UIApplicationIdle.keepAwake(true)

        LocationHub.shared.onFix = { [weak self] l in self?.fix(l) }
        LocationHub.shared.startRide()

        if motion.isDeviceMotionAvailable {
            motion.deviceMotionUpdateInterval = 1.0 / 50
            motion.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: .main) { [weak self] m, _ in
                if let m { self?.feed(m) }
            }
        }
        clock = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
            guard let self, let s = self.startedAt else { return }
            self.elapsed = Date().timeIntervalSince(s)
        }
    }

    func stop() {
        guard on else { return }
        on = false
        motion.stopDeviceMotionUpdates()
        clock?.invalidate(); clock = nil
        LocationHub.shared.onFix = nil
        LocationHub.shared.stopRide()
        UIApplicationIdle.keepAwake(false)
    }

    // MARK: calibration

    /// Riding: instant zero (whatever the bike does now is upright). Stopped: learn from the next still second.
    func calibrate() {
        if speedKmh > 9, let g = lastGravity {
            u = simd_normalize(g); smLean = 0; lean = 0; calibrated = true; saveUpright()
        } else {
            u = nil; calBuf = []; calibrated = false
        }
    }

    private var lastGravity: SIMD3<Double>?

    private func savedUpright() -> SIMD3<Double>? {
        guard let a = UserDefaults.standard.array(forKey: "pl.upright") as? [Double], a.count == 3 else { return nil }
        return SIMD3(a[0], a[1], a[2])
    }
    private func saveUpright() {
        if let u { UserDefaults.standard.set([u.x, u.y, u.z], forKey: "pl.upright") }
    }

    // MARK: sensors

    private func feed(_ m: CMDeviceMotion) {
        let g = SIMD3(m.gravity.x, m.gravity.y, m.gravity.z)
        guard simd_length(g) > 0.5 else { return }
        let gn = simd_normalize(g)
        lastGravity = gn
        if !sensorsOK { sensorsOK = true }

        guard let u else {
            // learn upright from one still second (60 samples within 2.5 degrees)
            calBuf.append(gn)
            if calBuf.count > 50 { calBuf.removeFirst() }
            if calBuf.count >= 50 {
                let mu = simd_normalize(calBuf.reduce(SIMD3<Double>(0, 0, 0), +))
                let spread = calBuf.map { acos(min(1, simd_dot($0, mu))) * 180 / .pi }.max() ?? 99
                if spread < 2.5 { self.u = mu; calibrated = true; saveUpright() }
            }
            return
        }
        // bike frame: s = sideways (rider's left), f = forward
        var s = simd_cross(u, SIMD3<Double>(0, 0, 1))
        if simd_length(s) < 0.35 { s = SIMD3(u.z >= 0 ? 1 : -1, 0, 0) }
        s = simd_normalize(s - simd_dot(s, u) * u)
        let f = simd_normalize(simd_cross(u, s))

        let tilt = max(-70, min(70, -atan2(simd_dot(gn, s), simd_dot(gn, u)) * 180 / .pi))
        smLean += (tilt - smLean) * 0.25
        lean = smLean
        let moving = speedKmh > 10
        if moving {
            if smLean < 0 { maxL = max(maxL, -smLean) } else { maxR = max(maxR, smLean) }
        }

        // felt G (user acceleration in g, projected on the bike's level axes)
        let a = SIMD3(m.userAcceleration.x, m.userAcceleration.y, m.userAcceleration.z)
        let lat = simd_dot(a, s), lon = simd_dot(a, f)
        smG += (SIMD2(lat, lon) - smG) * 0.12
        gDot = CGPoint(x: max(-1.5, min(1.5, smG.x)), y: max(-1.5, min(1.5, smG.y)))
        if speedKmh > 15, (gpsAccuracy ?? 99) <= 30 {
            // in a steady corner the felt sideways force follows tan(lean)
            let tot = hypot(smG.x, smG.y)
            gMax = max(gMax, tot)
        }
    }

    private func fix(_ l: CLLocation) {
        guard on, l.horizontalAccuracy >= 0 else { return }
        gpsAccuracy = l.horizontalAccuracy
        if l.speed >= 0 { speedMs = l.speed; speedKmh = l.speed * 3.6 }
        guard l.horizontalAccuracy <= 30 else { return }
        if let p = lastGood {
            let d = l.distance(from: p), dt = max(0.5, l.timestamp.timeIntervalSince(p.timestamp))
            if d / dt > 120 { return } // GPS jump
            if speedMs > 0.8 || d > 12 { meters += d }
        }
        lastGood = l
        if lastPt == nil || l.distance(from: lastPt!) > 8 {
            lastPt = l
            let secs = (startedAt.map { l.timestamp.timeIntervalSince($0) } ?? 0).rounded()
            points.append([(l.coordinate.latitude * 1e5).rounded() / 1e5, (l.coordinate.longitude * 1e5).rounded() / 1e5,
                           max(0, secs), (speedKmh).rounded(), lean.rounded(), (hypot(gDot.x, gDot.y) * 100).rounded()])
            track.append(l.coordinate)
        }
    }

    // MARK: result

    /// Ride in the web app's format (track points: lat, lng, seconds, km/h, lean, G x100).
    func rideJSON() -> JSON? {
        guard points.count >= 3, meters >= 50, let s = startedAt else { return nil }
        let secs = points.last?[2] ?? elapsed
        let km = (meters / 100).rounded() / 10
        var r: JSON = .obj([
            "id": JSON(Store.newId()), "bike": JSON(bikeId), "t0": JSON((s.timeIntervalSince1970 * 1000).rounded()),
            "track": .arr(points.map { .arr($0.map { JSON($0) }) }),
            "demo": JSON(0), "sample": JSON(0),
            "km": JSON(km), "secs": JSON(secs),
            "top": JSON(points.map { $0[3] }.max() ?? 0),
            "leanL": JSON(maxL.rounded()), "leanR": JSON(maxR.rounded()),
            "avg": JSON(secs > 0 ? km / (secs / 3600) : 0),
            "src": JSON("ios")
        ])
        if gMax > 0.05 { r["g"] = JSON((gMax * 100).rounded() / 100) }
        return r
    }
}

enum UIApplicationIdle {
    static func keepAwake(_ on: Bool) { DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = on } }
}
