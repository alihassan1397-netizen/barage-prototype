import CoreLocation
import Foundation

/// Petrol stations near the rider for the car screen. Same data the app's map uses (pitlean.com/osm/w/fuel/<cx>_<cy>.json,
/// OpenStreetMap, one file per 10 degree square: {b: [brands], f: [[lat, lng, brand index, name], ...]}).
final class PetrolNearby {
    static let shared = PetrolNearby()

    struct Station {
        let coord: CLLocationCoordinate2D
        let brand: String
        let name: String
        let metres: Double
        var title: String { !name.isEmpty ? name : (!brand.isEmpty ? brand : "Petrol station") }
        var distText: String { metres < 1000 ? "\(Int((metres / 10).rounded() * 10)) m away" : String(format: "%.1f km away", metres / 1000) }
    }

    private(set) var near: [Station] = []
    private var cells: [String: [(CLLocationCoordinate2D, String, String)]] = [:]
    private var loading: Set<String> = []

    /// around the phone's position (or the last one iOS knows)
    func load(_ done: @escaping () -> Void) {
        NativeGPS.shared.carLocation()
        if let l = NativeGPS.shared.lastLocation { load(around: l, done) }
        else {
            // no position yet (first seconds after connecting): try again shortly
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
                if let l = NativeGPS.shared.lastLocation { self?.load(around: l, done) }
            }
        }
    }

    func load(around l: CLLocation, _ done: @escaping () -> Void) {
        // the 10 degree squares within ~30 km of the spot
        var keys = Set<String>()
        for dx in [-0.3, 0, 0.3] { for dy in [-0.3, 0, 0.3] {
            let lng = l.coordinate.longitude + dx, lat = l.coordinate.latitude + dy
            keys.insert("\(Int(floor((lng + 180) / 10)))_\(Int(floor((lat + 90) / 10)))")
        } }
        let group = DispatchGroup()
        for k in keys where cells[k] == nil && !loading.contains(k) {
            loading.insert(k); group.enter()
            URLSession.shared.dataTask(with: URL(string: "https://pitlean.com/osm/w/fuel/\(k).json")!) { [weak self] d, _, _ in
                var list: [(CLLocationCoordinate2D, String, String)] = []
                if let d, let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
                    let brands = j["b"] as? [String] ?? []
                    for x in j["f"] as? [[Any]] ?? [] {
                        guard x.count >= 2, let lat = (x[0] as? NSNumber)?.doubleValue, let lng = (x[1] as? NSNumber)?.doubleValue else { continue }
                        let bi = x.count > 2 ? (x[2] as? NSNumber)?.intValue ?? -1 : -1
                        let b = bi >= 0 && bi < brands.count ? brands[bi] : ""
                        let n = x.count > 3 ? (x[3] as? String ?? "") : ""
                        list.append((CLLocationCoordinate2D(latitude: lat, longitude: lng), b, n))
                    }
                }
                DispatchQueue.main.async {
                    self?.loading.remove(k)
                    if !list.isEmpty { self?.cells[k] = list }
                    group.leave()
                }
            }.resume()
        }
        group.notify(queue: .main) { [weak self] in
            guard let self else { return }
            var all: [Station] = []
            for k in keys { for s in self.cells[k] ?? [] {
                let m = l.distance(from: CLLocation(latitude: s.0.latitude, longitude: s.0.longitude))
                if m < 30_000 { all.append(Station(coord: s.0, brand: s.1, name: s.2, metres: m)) }
            } }
            self.near = Array(all.sorted { $0.metres < $1.metres }.prefix(12))
            done()
        }
    }
}
