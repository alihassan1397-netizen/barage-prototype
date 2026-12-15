import SwiftUI
import UIKit

/// Ali's detailed rider, one frame per degree (lean3/f00-f60.webp, size locked to the 0° frame).
/// Frames lean left; a right lean shows the frame mirrored about the tyre contact point.
enum LeanFrames {
    static let frames: [UIImage] = (0...60).map { i in
        let name = String(format: "f%02d", i)
        if let p = Bundle.main.path(forResource: name, ofType: "webp"), let img = UIImage(contentsOfFile: p) { return img }
        return UIImage()
    }
    // geometry of a frame (px): 449 x 427, tyre contact at (311.2, 424), figure height 410.4
    static let w = 449.0, h = 427.0, cx = 311.2, cy = 424.0, fig = 410.4
}

struct LeanArt: View {
    let lean: Double      // degrees, + = right
    let height: CGFloat   // figure height on screen

    var body: some View {
        let i = min(60, Int(abs(lean).rounded()))
        let k = height / LeanFrames.fig
        let w = LeanFrames.w * k, h = LeanFrames.h * k
        let anchor = UnitPoint(x: LeanFrames.cx / LeanFrames.w, y: LeanFrames.cy / LeanFrames.h)
        ZStack(alignment: .topLeading) {
            // red ground glow under the tyre
            ForEach(0..<3) { j in
                let rx = [0.62, 0.42, 0.22][j] * height, ry = [0.035, 0.024, 0.014][j] * height
                Ellipse().fill(Color(hex: 0xff1727).opacity([0.10, 0.16, 0.32][j]))
                    .frame(width: rx * 2, height: ry * 2)
                    .offset(x: LeanFrames.cx * k - rx, y: LeanFrames.cy * k - ry)
            }
            Image(uiImage: LeanFrames.frames[i])
                .resizable()
                .frame(width: w, height: h)
                .scaleEffect(x: (i > 0 && lean > 0) ? -1 : 1, y: 1, anchor: anchor)
        }
        .frame(width: w, height: h, alignment: .topLeading)
    }
}

/// Lean arc: -60° ... +60° with the live needle and the ride's max marks.
struct LeanArc: View {
    let lean: Double
    let maxL: Double
    let maxR: Double

    var body: some View {
        GeometryReader { geo in
            let r = min(geo.size.width / 2, geo.size.height) - 8
            let c = CGPoint(x: geo.size.width / 2, y: geo.size.height - 4)
            let pt: (Double, CGFloat) -> CGPoint = { deg, rad in
                let a = (deg - 90) * .pi / 180
                return CGPoint(x: c.x + rad * cos(a), y: c.y + rad * sin(a))
            }
            ZStack {
                Path { p in p.addArc(center: c, radius: r, startAngle: .degrees(-150), endAngle: .degrees(-30), clockwise: false) }
                    .stroke(Color.white.opacity(0.12), style: StrokeStyle(lineWidth: 10, lineCap: .round))
                Path { p in
                    let a0 = -90.0, a1 = -90 + max(-60, min(60, lean))
                    p.addArc(center: c, radius: r, startAngle: .degrees(min(a0, a1)), endAngle: .degrees(max(a0, a1)), clockwise: false)
                }
                .stroke(PL.acc, style: StrokeStyle(lineWidth: 10, lineCap: .round))
                ForEach([-maxL, maxR].filter { $0 != 0 }, id: \.self) { m in
                    Path { p in p.move(to: pt(max(-60, min(60, m)), r - 10)); p.addLine(to: pt(max(-60, min(60, m)), r + 10)) }
                        .stroke(Color.white, lineWidth: 3)
                }
            }
        }
    }
}

/// Felt G: the dot moves the way your body is pushed (brake = up, accelerate = down, left turn = right).
struct GDot: View {
    let g: CGPoint
    var body: some View {
        GeometryReader { geo in
            let s = min(geo.size.width, geo.size.height), r = s / 2
            ZStack {
                Circle().stroke(Color.white.opacity(0.15), lineWidth: 1.5)
                Circle().stroke(Color.white.opacity(0.08), lineWidth: 1).scaleEffect(0.5)
                Path { p in p.move(to: CGPoint(x: r, y: 6)); p.addLine(to: CGPoint(x: r, y: s - 6)); p.move(to: CGPoint(x: 6, y: r)); p.addLine(to: CGPoint(x: s - 6, y: r)) }
                    .stroke(Color.white.opacity(0.08), lineWidth: 1)
                Circle().fill(PL.acc).frame(width: 14, height: 14)
                    .shadow(color: PL.acc.opacity(0.6), radius: 6)
                    .position(x: r + max(-1, min(1, g.x / 1.2)) * (r - 8), y: r + max(-1, min(1, g.y / 1.2)) * (r - 8))
            }
            .frame(width: s, height: s)
        }
        .aspectRatio(1, contentMode: .fit)
    }
}
