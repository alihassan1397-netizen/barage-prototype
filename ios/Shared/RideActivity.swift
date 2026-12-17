import ActivityKit
import Foundation

/// The ride Live Activity (Dynamic Island + Lock Screen), Option A "Race dash" (Ali, Dec 17).
/// Shared by the app (which starts and updates it) and the PitleanWidgets extension (which draws it).
struct RideActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        /// km/h now
        var speed: Int
        /// lean angle now in degrees, + = right, - = left. nil while the app is in the background (no lean sensor then)
        var lean: Int?
        /// biggest lean of the ride so far (either side)
        var maxLean: Int
        var km: Double
        /// G-force now
        var g: Double
        /// set while you've been standing still for a minute or more (Ali: no Pause, show "Idle" instead); the island
        /// counts the idle time up from here by itself
        var idleSince: Date?
        /// set once the ride is over: the Lock Screen then shows the ride summary
        var endedAt: Date?
    }
    /// when the ride started (the island's ride clock counts from here by itself)
    var startedAt: Date
}
