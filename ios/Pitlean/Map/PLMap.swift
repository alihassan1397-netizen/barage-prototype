import SwiftUI
import MapLibre

/// MapLibre map in Pitlean's own dark style (OpenFreeMap vector tiles, same colours as pitlean.com).
/// Shows live riders as green dots with name tags, and an optional purple route.
struct PLMap: UIViewRepresentable {
    var riders: [LiveRider] = []
    var track: [CLLocationCoordinate2D] = []
    var follow: Bool = true
    var zoom: Double = 13
    var fitTrack: Bool = false
    var interactive: Bool = true
    var recenterToken: Int = 0
    var onRiderTap: ((String) -> Void)? = nil

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> MLNMapView {
        let url = Bundle.main.url(forResource: "pitlean-style", withExtension: "json")
        let v = MLNMapView(frame: .zero, styleURL: url)
        v.delegate = context.coordinator
        v.backgroundColor = UIColor(red: 0.04, green: 0.04, blue: 0.05, alpha: 1)
        v.logoView.isHidden = true
        v.compassView.isHidden = true
        v.isPitchEnabled = true
        v.isRotateEnabled = interactive
        v.isScrollEnabled = interactive
        v.isZoomEnabled = interactive
        v.showsUserLocation = !fitTrack
        v.tintColor = UIColor(red: 1, green: 0.18, blue: 0.24, alpha: 1)
        if let l = LocationHub.shared.last?.coordinate { v.setCenter(l, zoomLevel: zoom, animated: false) }
        else { v.setCenter(CLLocationCoordinate2D(latitude: 25.105, longitude: 55.245), zoomLevel: 9, animated: false) }
        if follow && !fitTrack { v.userTrackingMode = .follow }
        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tapped(_:)))
        for g in v.gestureRecognizers ?? [] where g is UITapGestureRecognizer { tap.require(toFail: g) }
        v.addGestureRecognizer(tap)
        context.coordinator.map = v
        return v
    }

    func updateUIView(_ v: MLNMapView, context: Context) {
        let c = context.coordinator
        c.onRiderTap = onRiderTap
        c.riders = riders
        c.track = track
        c.fitTrack = fitTrack
        if recenterToken != c.recenterToken {
            c.recenterToken = recenterToken
            if let l = LocationHub.shared.last?.coordinate {
                v.setCenter(l, zoomLevel: max(v.zoomLevel, 14), animated: true)
                v.userTrackingMode = .follow
            }
        }
        c.apply()
    }

    final class Coordinator: NSObject, MLNMapViewDelegate {
        weak var map: MLNMapView?
        var style: MLNStyle?
        var riders: [LiveRider] = []
        var track: [CLLocationCoordinate2D] = []
        var fitTrack = false
        var fitted = false
        var recenterToken = 0
        var onRiderTap: ((String) -> Void)?
        private var ridersSrc: MLNShapeSource?

        func mapView(_ mapView: MLNMapView, didFinishLoading style: MLNStyle) {
            self.style = style
            let src = MLNShapeSource(identifier: "pl-riders", shape: nil, options: nil)
            style.addSource(src)
            ridersSrc = src
            let green = UIColor(red: 0.23, green: 0.82, blue: 0.44, alpha: 1)

            let glow = MLNCircleStyleLayer(identifier: "pl-riders-glow", source: src)
            glow.circleColor = NSExpression(forConstantValue: green)
            glow.circleRadius = NSExpression(forConstantValue: 16)
            glow.circleBlur = NSExpression(forConstantValue: 1)
            glow.circleOpacity = NSExpression(forConstantValue: 0.45)
            style.addLayer(glow)

            let dot = MLNCircleStyleLayer(identifier: "pl-riders-dot", source: src)
            dot.circleColor = NSExpression(forConstantValue: green)
            dot.circleRadius = NSExpression(forConstantValue: 6)
            dot.circleStrokeColor = NSExpression(forConstantValue: UIColor.white)
            dot.circleStrokeWidth = NSExpression(forConstantValue: 2)
            style.addLayer(dot)

            let tag = MLNSymbolStyleLayer(identifier: "pl-riders-tag", source: src)
            tag.text = NSExpression(forKeyPath: "name")
            tag.textFontNames = NSExpression(forConstantValue: ["Noto Sans Bold"])
            tag.textFontSize = NSExpression(forConstantValue: 12)
            tag.textColor = NSExpression(forConstantValue: UIColor.white)
            tag.textHaloColor = NSExpression(forConstantValue: UIColor(white: 0.02, alpha: 0.92))
            tag.textHaloWidth = NSExpression(forConstantValue: 1.4)
            tag.textOffset = NSExpression(forConstantValue: NSValue(cgVector: CGVector(dx: 0, dy: -1.7)))
            tag.minimumZoomLevel = 11.5
            style.addLayer(tag)
            apply()
        }

        func apply() {
            guard let style else { return }
            if let src = ridersSrc {
                let feats: [MLNPointFeature] = riders.map { r in
                    let f = MLNPointFeature()
                    f.coordinate = r.coordinate
                    f.attributes = ["name": r.name, "id": r.id]
                    return f
                }
                src.shape = MLNShapeCollectionFeature(shapes: feats)
            }
            if let trk = style.source(withIdentifier: "trk") as? MLNShapeSource {
                if track.count >= 2 {
                    var coords = track
                    trk.shape = MLNPolylineFeature(coordinates: &coords, count: UInt(coords.count))
                    if fitTrack && !fitted, let map {
                        fitted = true
                        var b = coords
                        let line = MLNPolyline(coordinates: &b, count: UInt(b.count))
                        map.setVisibleCoordinateBounds(line.overlayBounds, edgePadding: UIEdgeInsets(top: 40, left: 30, bottom: 40, right: 30), animated: false, completionHandler: nil)
                    }
                } else {
                    trk.shape = nil
                }
            }
        }

        @objc func tapped(_ g: UITapGestureRecognizer) {
            guard let map, let cb = onRiderTap else { return }
            let p = g.location(in: map)
            let rect = CGRect(x: p.x - 22, y: p.y - 22, width: 44, height: 44)
            let hits = map.visibleFeatures(in: rect, styleLayerIdentifiers: ["pl-riders-dot", "pl-riders-glow"])
            if let id = hits.first?.attribute(forKey: "id") as? String { cb(id) }
        }
    }
}
