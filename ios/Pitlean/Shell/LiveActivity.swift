import ActivityKit
import CoreLocation
import Foundation

/// Runs the ride Live Activity. The page sends {t:'activity', op:'start'|'update'|'end', ...} once a second while a ride
/// is on screen (pl/activity.js). While the phone is locked the page is asleep, so the app keeps speed and distance going
/// itself from the background GPS fixes (lean is hidden then: the motion sensors only run in the page).
final class RideLiveActivity {
    static let shared = RideLiveActivity()
    typealias State = RideActivityAttributes.ContentState

    private var activity: Activity<RideActivityAttributes>?
    private var state = State(speed: 0, lean: nil, maxLean: 0, km: 0, g: 0, idleSince: nil, endedAt: nil)
    private var sent: State?
    private var sentAt = Date.distantPast
    private var lastLoc: CLLocation?
    /// background: where and since when you've been standing still
    private var stillAt: CLLocation?
    /// runs JS in the page (set by WebVC): start results go back as __PLN.actStatus({...}) so a failure shows up
    var js: ((String) -> Void)?
    /// a demo ride: the numbers are made up by the page, so the real (standing still) GPS must not overwrite them
    private var demo = false

    /// App launch: keep the activity of a ride that is still going, close any other left over from before.
    func launch(riding: Bool) {
        let list = Activity<RideActivityAttributes>.activities
        if riding, let a = list.first(where: { $0.activityState == .active }) {
            activity = a; state = a.content.state; sent = state
        }
        for a in list where a.id != activity?.id {
            Task { await a.end(nil, dismissalPolicy: .immediate) }
        }
    }

    /// a message from the page
    func handle(_ b: [String: Any]) {
        let op = b["op"] as? String ?? "update"
        if op == "end" { end(keep: (b["keep"] as? Int ?? 1) > 0, b); return }
        demo = (b["demo"] as? Int ?? 0) > 0
        apply(b)
        stillAt = nil
        lastLoc = nil   // the page's distance is the truth again; background counting restarts from the next fix
        if activity == nil {
            start(t0: (b["t0"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) } ?? Date())
        } else {
            push(every: 1)
        }
    }

    /// a GPS fix taken while the app is in the background during a ride
    func backgroundFix(_ l: CLLocation) {
        guard activity != nil, state.endedAt == nil, !demo else { return }
        state.speed = l.speed >= 0 ? Int((l.speed * 3.6).rounded()) : state.speed
        state.lean = nil
        // idle: within 40 m of the same spot for a minute or more (same rule as the page)
        if let a = stillAt, l.distance(from: a) < 40 {
            if state.idleSince == nil, l.timestamp.timeIntervalSince(a.timestamp) >= 60 { state.idleSince = a.timestamp }
        } else {
            stillAt = l; state.idleSince = nil
        }
        if l.horizontalAccuracy >= 0, l.horizontalAccuracy <= 40 {
            if let p = lastLoc {
                let d = l.distance(from: p)
                if d > 3, d < 3000 { state.km += d / 1000 }
            }
            lastLoc = l
        }
        push(every: 3)
    }

    private func apply(_ b: [String: Any]) {
        if let v = b["spd"] as? Double { state.speed = max(0, Int(v.rounded())) }
        if let v = b["lean"] as? Double { state.lean = Int(v.rounded()) } else if b.keys.contains("spd") { state.lean = nil }
        if let v = b["max"] as? Double { state.maxLean = Int(v.rounded()) }
        if let v = b["km"] as? Double { state.km = v }
        if let v = b["g"] as? Double { state.g = v }
        if let v = b["idle"] as? Double {
            if v >= 60 {
                // keep the same start while idle, so the island's clock doesn't jump
                let since = Date().addingTimeInterval(-v)
                if state.idleSince.map({ abs($0.timeIntervalSince(since)) > 5 }) ?? true { state.idleSince = since }
            } else { state.idleSince = nil }
        }
        state.endedAt = nil
    }

    private func start(t0: Date) {
        let en = ActivityAuthorizationInfo().areActivitiesEnabled
        var err = ""
        if en {
            for a in Activity<RideActivityAttributes>.activities { Task { await a.end(nil, dismissalPolicy: .immediate) } }
            do {
                activity = try Activity.request(attributes: RideActivityAttributes(startedAt: t0),
                                                content: ActivityContent(state: state, staleDate: nil), pushType: nil)
                sent = state; sentAt = Date()
            } catch {
                activity = nil
                err = String(describing: error)
            }
        }
        report(en: en, err: err)
    }

    /// tells the page how the start went (Ali 10:40Z Dec 17: the island stayed blank on 0.2.6 and nothing said why)
    private var reported = 0
    private func report(en: Bool, err: String) {
        guard reported < 3 else { return }   // a failing start is retried every second: say it a few times, not forever
        reported = activity == nil ? reported + 1 : 3
        let plugins = (try? FileManager.default.contentsOfDirectory(atPath: Bundle.main.builtInPlugInsPath ?? "")) ?? []
        let d: [String: Any] = ["en": en, "ok": activity != nil, "err": err, "id": activity?.id ?? "",
                                "n": Activity<RideActivityAttributes>.activities.count, "ext": plugins,
                                "fs": ActivityAuthorizationInfo().frequentPushesEnabled]
        if let j = try? JSONSerialization.data(withJSONObject: d), let t = String(data: j, encoding: .utf8) {
            js?("window.__PLN&&__PLN.actStatus&&__PLN.actStatus(\(t))")
        }
    }

    /// updates at most every `every` seconds, and only when something on screen changed
    private func push(every: TimeInterval) {
        guard let a = activity, sent != state, Date().timeIntervalSince(sentAt) >= every else { return }
        sent = state; sentAt = Date()
        let s = state
        Task { await a.update(ActivityContent(state: s, staleDate: nil)) }
    }

    /// Ride over. Saved: the Lock Screen keeps a summary for an hour. Sensor test / discarded: gone at once.
    private func end(keep: Bool, _ b: [String: Any]) {
        guard let a = activity else { return }
        apply(b)
        state.lean = nil
        state.idleSince = nil
        state.endedAt = Date()
        let s = state
        activity = nil; sent = nil; lastLoc = nil; reported = 0
        Task { await a.end(ActivityContent(state: s, staleDate: nil), dismissalPolicy: keep ? .after(Date().addingTimeInterval(3600)) : .immediate) }
    }
}
