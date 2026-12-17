import ActivityKit
import SwiftUI
import WidgetKit

/// Pitlean's widgets extension. For now only the ride Live Activity (Dynamic Island + Lock Screen).
@main
struct PitleanWidgetsBundle: WidgetBundle {
    var body: some Widget {
        RideActivityWidget()
    }
}
