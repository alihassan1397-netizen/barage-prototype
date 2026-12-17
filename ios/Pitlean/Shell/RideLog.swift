import Foundation

/// Every GPS fix of the current ride, written to a file on the phone as it arrives (one JSON object per line).
/// It survives the app being swiped closed, iOS ending it, or the phone restarting, so a ride is never lost:
/// the page takes the points back when it opens (window.__PLN.ride / rideGet / rideData in Bridge.js).
/// Cleared only when the next ride starts or the page says it saved the ride (rideDone).
enum RideLog {
    private static let url: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        var u = d.appendingPathComponent("ride-points.jsonl")
        var v = URLResourceValues(); v.isExcludedFromBackup = true; try? u.setResourceValues(v)
        return u
    }()
    private static let q = DispatchQueue(label: "pl.ridelog")
    private(set) static var count: Int = UserDefaults.standard.integer(forKey: "pl.ride.n")
    /// time (ms) of the newest kept point
    static var lastTs: Double { UserDefaults.standard.double(forKey: "pl.ride.last") }

    static func append(_ fixes: [[String: Double]]) {
        guard !fixes.isEmpty else { return }
        count += fixes.count
        UserDefaults.standard.set(count, forKey: "pl.ride.n")
        if let t = fixes.last?["ts"] { UserDefaults.standard.set(t, forKey: "pl.ride.last") }
        q.async {
            var out = Data()
            for f in fixes { if let d = try? JSONSerialization.data(withJSONObject: f) { out.append(d); out.append(0x0A) } }
            if let h = try? FileHandle(forWritingTo: url) {
                defer { try? h.close() }
                _ = try? h.seekToEnd(); try? h.write(contentsOf: out)
            } else {
                try? out.write(to: url, options: .atomic)
            }
        }
    }

    /// all points, oldest first
    static func read(_ done: @escaping ([[String: Double]]) -> Void) {
        q.async {
            var list: [[String: Double]] = []
            if let s = try? String(contentsOf: url, encoding: .utf8) {
                for line in s.split(separator: "\n") {
                    if let d = line.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Double] { list.append(o) }
                }
            }
            DispatchQueue.main.async { done(list) }
        }
    }

    static func clear() {
        count = 0
        UserDefaults.standard.set(0, forKey: "pl.ride.n")
        q.async { try? FileManager.default.removeItem(at: url) }
    }
}
