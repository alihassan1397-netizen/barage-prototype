import CarPlay
import MapKit
import UIKit

/// Pitlean on the car screen (CarPlay "driving task" app): only the Live map (Ali 10:43Z Dec 18, "show live maps there only").
/// Riders who are Visible on the Live map show as green pins around you, refreshed every few seconds; tap one for their
/// name and directions to them.
/// Apple lets driving-task apps show only its own map with pins (CPPointOfInterestTemplate, at most 12): our own 3D map
/// can't be drawn on the car screen.
final class CarPlayScene: UIResponder, CPTemplateApplicationSceneDelegate {
    private var ui: CPInterfaceController?
    private var scene: CPTemplateApplicationScene?
    private let live = CPPointOfInterestTemplate(title: "Live", pointsOfInterest: [], selectedIndex: NSNotFound)
    private var timer: Timer?
    private var names: [String: String] = [:]
    private var shown = ""
    private var busy = false

    func templateApplicationScene(_ s: CPTemplateApplicationScene, didConnect ui: CPInterfaceController) {
        self.ui = ui; scene = s
        ui.setRootTemplate(live, animated: false, completion: nil)
        pull()
        let t = Timer(timeInterval: 5, repeats: true) { [weak self] _ in self?.pull() }
        RunLoop.main.add(t, forMode: .common); timer = t
    }

    func templateApplicationScene(_ s: CPTemplateApplicationScene, didDisconnectInterfaceController ui: CPInterfaceController) {
        timer?.invalidate(); timer = nil
        self.ui = nil; scene = nil
    }

    private struct Rider { let id: String; let coord: CLLocationCoordinate2D; let riding: Bool; let metres: Double? }

    /// who is on the Live map right now (same table and rules as the app: public.live_pos, Visible riders, blocks respected)
    private func pull() {
        guard !busy else { return }
        guard LiveShare.shared.signedIn else { show([], note: "Sign in on your iPhone"); return }
        busy = true
        LiveShare.shared.get("live_pos?select=user_id,lat,lng,riding,updated_at") { [weak self] rows in
            guard let self else { return }
            self.busy = false
            guard let rows else { return }   // offline or sign-in being renewed: keep what's on screen
            let me = LiveShare.shared.myId
            let here = NativeGPS.shared.lastLocation
            let fresh = Date().addingTimeInterval(-15 * 60)
            var list: [Rider] = []
            for r in rows {
                guard let id = r["user_id"] as? String, id != me,
                      let lat = (r["lat"] as? NSNumber)?.doubleValue, let lng = (r["lng"] as? NSNumber)?.doubleValue else { continue }
                if let u = r["updated_at"] as? String, let d = Self.date(u), d < fresh { continue }
                let c = CLLocationCoordinate2D(latitude: lat, longitude: lng)
                list.append(Rider(id: id, coord: c, riding: r["riding"] as? Bool ?? false,
                                  metres: here.map { $0.distance(from: CLLocation(latitude: lat, longitude: lng)) }))
            }
            // the 12 closest (Apple's limit), riders on the move first among equals
            list.sort { ($0.metres ?? .infinity) < ($1.metres ?? .infinity) }
            let top = Array(list.prefix(12))
            self.names(for: top.map(\.id)) { self.show(top, note: nil) }
        }
    }

    /// usernames, fetched once per rider
    private func names(for ids: [String], _ done: @escaping () -> Void) {
        let want = ids.filter { names[$0] == nil }
        guard !want.isEmpty else { done(); return }
        LiveShare.shared.get("profiles?select=id,username&id=in.(\(want.joined(separator: ",")))") { [weak self] rows in
            for r in rows ?? [] { if let id = r["id"] as? String, let u = r["username"] as? String { self?.names[id] = u } }
            done()
        }
    }

    private func show(_ list: [Rider], note: String?) {
        let key = (note ?? "") + list.map { "\($0.id)\(String(format: "%.3f,%.3f", $0.coord.latitude, $0.coord.longitude))\($0.riding)\(names[$0.id] ?? "")" }.joined()
        // pins move only when a rider moved ~100 m, so an open rider card isn't closed by every small step
        guard key != shown else { return }
        shown = key
        // no message box on Apple's map screen: the title says why it's empty
        live.title = note.map { "Live · \($0)" } ?? (list.isEmpty ? "Live · No riders nearby right now" : "Live")
        if list.isEmpty {
            live.setPointsOfInterest([], selectedIndex: NSNotFound)
            return
        }
        let green = UIColor(red: 0.2, green: 0.85, blue: 0.45, alpha: 1)
        let pin = Self.dot(green), idle = Self.dot(UIColor(white: 0.75, alpha: 1))
        live.setPointsOfInterest(list.map { r in
            let name = names[r.id].map { "@" + $0 } ?? "Rider"
            let state = r.riding ? "Riding" : "On the map"
            let dist = r.metres.map { $0 < 1000 ? "\(Int(($0 / 10).rounded() * 10)) m away" : String(format: "%.1f km away", $0 / 1000) }
            let sub = [state, dist].compactMap { $0 }.joined(separator: " · ")
            let item = MKMapItem(placemark: MKPlacemark(coordinate: r.coord)); item.name = name
            let p = CPPointOfInterest(location: item, title: name, subtitle: sub, summary: nil,
                                      detailTitle: name, detailSubtitle: sub, detailSummary: nil, pinImage: r.riding ? pin : idle)
            p.primaryButton = CPTextButton(title: "Apple Maps", textStyle: .confirm) { [weak self] _ in
                self?.open("maps://?daddr=\(r.coord.latitude),\(r.coord.longitude)&dirflg=d")
            }
            p.secondaryButton = CPTextButton(title: "Waze", textStyle: .normal) { [weak self] _ in
                self?.open("waze://?ll=\(r.coord.latitude),\(r.coord.longitude)&navigate=yes")
            }
            return p
        }, selectedIndex: NSNotFound)
    }

    private func open(_ s: String) {
        guard let u = URL(string: s) else { return }
        scene?.open(u, options: nil, completionHandler: nil)
    }

    /// a glowing dot like the riders on the app's Live map
    private static func dot(_ c: UIColor) -> UIImage {
        UIGraphicsImageRenderer(size: CGSize(width: 28, height: 28)).image { ctx in
            let g = ctx.cgContext
            g.setFillColor(c.withAlphaComponent(0.28).cgColor); g.fillEllipse(in: CGRect(x: 0, y: 0, width: 28, height: 28))
            g.setFillColor(UIColor.white.cgColor); g.fillEllipse(in: CGRect(x: 6, y: 6, width: 16, height: 16))
            g.setFillColor(c.cgColor); g.fillEllipse(in: CGRect(x: 8, y: 8, width: 12, height: 12))
        }
    }

    private static let iso: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
    private static let iso2 = ISO8601DateFormatter()
    private static func date(_ s: String) -> Date? { iso.date(from: s) ?? iso2.date(from: s) }
}
