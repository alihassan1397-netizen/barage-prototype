import CarPlay
import MapKit
import UIKit

/// Pitlean on the car screen (CarPlay "driving task" app). Two tabs:
/// - Ride: speed, distance, ride time, max lean and idle, with Start ride / End ride
/// - Petrol: the nearest petrol stations (same OpenStreetMap data as the app's blue pump dots), tap for directions
/// Apple only lets driving-task apps use its standard templates: no custom drawing, no map of our own.
final class CarPlayScene: UIResponder, CPTemplateApplicationSceneDelegate {
    private var ui: CPInterfaceController?
    private var scene: CPTemplateApplicationScene?
    private let ride = CPInformationTemplate(title: "Ride", layout: .twoColumn, items: [], actions: [])
    private let fuel = CPPointOfInterestTemplate(title: "Petrol", pointsOfInterest: [], selectedIndex: NSNotFound)
    private var tick: Timer?
    private var shown: String = ""

    func templateApplicationScene(_ s: CPTemplateApplicationScene, didConnect ui: CPInterfaceController) {
        self.ui = ui; scene = s
        ride.tabTitle = "Ride"
        ride.tabImage = UIImage(systemName: "gauge.with.dots.needle.67percent")
        fuel.tabTitle = "Petrol"
        fuel.tabImage = UIImage(systemName: "fuelpump.fill")
        fuel.pointOfInterestDelegate = self
        let tabs = CPTabBarTemplate(templates: [ride, fuel])
        ui.setRootTemplate(tabs, animated: false, completion: nil)
        CarRide.shared.changed = { [weak self] in self?.drawRide() }
        drawRide()
        // the ride clock moves every second even when no fix arrives
        let t = Timer(timeInterval: 1, repeats: true) { [weak self] _ in self?.drawRide() }
        RunLoop.main.add(t, forMode: .common); tick = t
        PetrolNearby.shared.load { [weak self] in self?.drawFuel() }
    }

    func templateApplicationScene(_ s: CPTemplateApplicationScene, didDisconnectInterfaceController ui: CPInterfaceController) {
        tick?.invalidate(); tick = nil
        CarRide.shared.changed = nil
        self.ui = nil; scene = nil
    }

    // MARK: Ride tab

    private func drawRide() {
        let n = CarRide.shared.now
        var items: [CPInformationItem] = []
        let acts: [CPTextButton]
        if n.on {
            let secs = max(0, Int(Date().timeIntervalSince(n.t0)))
            let time = secs >= 3600 ? String(format: "%d:%02d:%02d", secs / 3600, secs / 60 % 60, secs % 60) : String(format: "%d:%02d", secs / 60, secs % 60)
            items.append(CPInformationItem(title: "Speed", detail: "\(n.speed) km/h"))
            items.append(CPInformationItem(title: "Distance", detail: String(format: "%.1f km", n.km)))
            items.append(CPInformationItem(title: "Ride time", detail: time))
            if let m = n.maxLean, m > 0 { items.append(CPInformationItem(title: "Max lean", detail: "\(m)°")) }
            if let i = n.idleSince {
                let s = max(0, Int(Date().timeIntervalSince(i)))
                items.append(CPInformationItem(title: "Idle", detail: String(format: "%d:%02d", s / 60, s % 60)))
            }
            if n.demo { items.append(CPInformationItem(title: "Demo ride", detail: "Not saved")) }
            acts = [CPTextButton(title: "End ride", textStyle: .cancel) { [weak self] _ in self?.askStop() }]
        } else {
            items.append(CPInformationItem(title: "Ready to ride", detail: "Tap Start ride. Your ride is recorded and saved to your Pitlean profile."))
            acts = [CPTextButton(title: "Start ride", textStyle: .confirm) { _ in CarRide.shared.start() }]
        }
        // only touch the template when something on screen changed
        let key = items.map { "\($0.title ?? "")=\($0.detail ?? "")" }.joined(separator: "|") + acts.map(\.title).joined()
        guard key != shown else { return }
        shown = key
        ride.items = items
        ride.actions = acts
    }

    /// a ride is never ended by one stray tap: the car screen asks first (like the phone's slide to stop)
    private func askStop() {
        let a = CPAlertTemplate(titleVariants: ["End and save this ride?", "End ride?"], actions: [
            CPAlertAction(title: "End ride", style: .destructive) { [weak self] _ in
                CarRide.shared.stop(); self?.ui?.dismissTemplate(animated: true, completion: nil)
            },
            CPAlertAction(title: "Keep riding", style: .cancel) { [weak self] _ in
                self?.ui?.dismissTemplate(animated: true, completion: nil)
            }
        ])
        ui?.presentTemplate(a, animated: true, completion: nil)
    }

    // MARK: Petrol tab

    private func drawFuel() {
        let list = PetrolNearby.shared.near.prefix(12)
        fuel.setPointsOfInterest(list.map { s in
            let item = MKMapItem(placemark: MKPlacemark(coordinate: s.coord))
            item.name = s.title
            let p = CPPointOfInterest(location: item, title: s.title, subtitle: s.distText, summary: s.brand.isEmpty ? nil : s.brand,
                                      detailTitle: s.title, detailSubtitle: s.distText, detailSummary: s.brand.isEmpty ? "Petrol station" : s.brand,
                                      pinImage: UIImage(systemName: "fuelpump.circle.fill")?.withTintColor(.systemBlue, renderingMode: .alwaysOriginal))
            p.primaryButton = CPTextButton(title: "Apple Maps", textStyle: .confirm) { [weak self] _ in
                self?.open("maps://?daddr=\(s.coord.latitude),\(s.coord.longitude)&dirflg=d")
            }
            p.secondaryButton = CPTextButton(title: "Waze", textStyle: .normal) { [weak self] _ in
                self?.open("waze://?ll=\(s.coord.latitude),\(s.coord.longitude)&navigate=yes")
            }
            return p
        }, selectedIndex: NSNotFound)
    }

    private func open(_ s: String) {
        guard let u = URL(string: s) else { return }
        scene?.open(u, options: nil, completionHandler: nil)
    }
}

extension CarPlayScene: CPPointOfInterestTemplateDelegate {
    /// the driver moved the map: show the stations around the new spot
    func pointOfInterestTemplate(_ t: CPPointOfInterestTemplate, didChangeMapRegion region: MKCoordinateRegion) {
        PetrolNearby.shared.load(around: CLLocation(latitude: region.center.latitude, longitude: region.center.longitude)) { [weak self] in self?.drawFuel() }
    }
}
