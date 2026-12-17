import ActivityKit
import SwiftUI
import WidgetKit

// Option A "Race dash" (Ali picked it Dec 17): speed and lean side by side like a bike dash, big italic numbers,
// red lean bar. Mockup: project files mockups/dynamic-island/option-A-race-dash.png

private let red = Color(red: 232 / 255, green: 48 / 255, blue: 74 / 255)
private let dim = Color(red: 142 / 255, green: 142 / 255, blue: 150 / 255)
private let amber = Color(red: 1, green: 204 / 255, blue: 0)
private let btnGrey = Color(red: 40 / 255, green: 40 / 255, blue: 45 / 255)
private let openURL = URL(string: "pitlean://ride")!
private let endURL = URL(string: "pitlean://end")!

/// Barlow Condensed bold italic, the app's big-number font
private func num(_ size: CGFloat) -> Font { .custom("BarlowCondensed-BoldItalic", size: size) }

private struct Logo: View {
    var size: CGFloat = 22
    var body: some View {
        Image("Logo").resizable().scaledToFill().frame(width: size, height: size)
            .clipShape(RoundedRectangle(cornerRadius: size * 0.27, style: .continuous))
    }
}

/// "24°" + "R"/"L"
private struct LeanText: View {
    let lean: Int
    let size: CGFloat
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text("\(abs(lean))°").font(num(size))
            if abs(lean) >= 2 {
                Text(lean > 0 ? "R" : "L").font(.system(size: size * 0.36, weight: .bold))
            }
        }
        .foregroundStyle(red)
    }
}

/// grey track, red fill from the centre to the lean, white knob (full scale = 45°)
private struct LeanBar: View {
    let lean: Int
    var body: some View {
        GeometryReader { g in
            let w = g.size.width, c = w / 2
            let x = c + CGFloat(max(-45, min(45, lean))) / 45 * (c - 6)
            ZStack(alignment: .leading) {
                Capsule().fill(Color(white: 0.17)).frame(height: 4)
                Capsule().fill(red).frame(width: abs(x - c), height: 4).offset(x: min(c, x))
                Rectangle().fill(Color(white: 0.4)).frame(width: 2, height: 12).offset(x: c - 1)
                Circle().fill(.white).frame(width: 12, height: 12).offset(x: x - 6)
            }
            .frame(height: 14)
        }
        .frame(height: 14)
    }
}

private struct Stat: View {
    let value: String
    let label: String
    var size: CGFloat = 24
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(value).font(num(size)).foregroundStyle(.white)
            Text(label).font(.system(size: 11)).foregroundStyle(dim)
        }
    }
}

/// ride clock that counts by itself (no update needed every second)
private struct Clock: View {
    let from: Date
    var size: CGFloat = 24
    var body: some View {
        Text(timerInterval: from...Date.distantFuture, countsDown: false).font(num(size)).monospacedDigit()
    }
}

private func fmtKm(_ v: Double) -> String { String(format: "%.1f", v) }
private func fmtG(_ v: Double) -> String { String(format: "%.1f", v) }
private func duration(_ s: TimeInterval) -> String {
    let t = Int(max(0, s)), h = t / 3600, m = (t % 3600) / 60, sec = t % 60
    return h > 0 ? String(format: "%d:%02d:%02d", h, m, sec) : String(format: "%d:%02d", m, sec)
}

private struct Buttons: View {
    var body: some View {
        HStack(spacing: 10) {
            Link(destination: openURL) {
                Text("Open ride").font(.system(size: 14, weight: .semibold)).frame(maxWidth: .infinity).padding(.vertical, 6)
                    .background(btnGrey, in: Capsule()).foregroundStyle(.white)
            }
            Link(destination: endURL) {
                Text("End ride").font(.system(size: 14, weight: .semibold)).frame(maxWidth: .infinity).padding(.vertical, 6)
                    .background(red, in: Capsule()).foregroundStyle(.white)
            }
        }
    }
}

struct RideActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RideActivityAttributes.self) { ctx in
            LockScreenView(start: ctx.attributes.startedAt, s: ctx.state)
                .activityBackgroundTint(Color(red: 18 / 255, green: 18 / 255, blue: 20 / 255).opacity(0.85))
                .activitySystemActionForegroundColor(.white)
                .widgetURL(openURL)
        } dynamicIsland: { ctx in
            let s = ctx.state, t0 = ctx.attributes.startedAt
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            Text(s.idleSince == nil ? "Riding" : "Idle").font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(s.idleSince == nil ? .white : amber)
                            Circle().fill(s.idleSince == nil ? red : amber).frame(width: 7, height: 7)
                        }
                        if let since = s.idleSince {
                            Clock(from: since, size: 48).foregroundStyle(amber).frame(width: 124, alignment: .leading)
                        } else {
                            HStack(alignment: .firstTextBaseline, spacing: 4) {
                                Text("\(s.speed)").font(num(50))
                                Text("km/h").font(.system(size: 13, weight: .semibold)).foregroundStyle(dim)
                            }
                        }
                    }
                    .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 4) {
                        Color.clear.frame(width: 1, height: 14)
                        if let l = s.lean {
                            LeanText(lean: l, size: 36)
                            LeanBar(lean: l).frame(width: 110)
                        } else {
                            Text("\(s.maxLean)°").font(num(36)).foregroundStyle(red)
                            Text("max lean").font(.system(size: 11)).foregroundStyle(dim)
                        }
                    }
                    .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 8) {
                        HStack {
                            Stat(value: fmtKm(s.km), label: "km", size: 20)
                            Spacer()
                            VStack(alignment: .leading, spacing: 1) {
                                Clock(from: t0, size: 20).frame(width: 64, alignment: .leading)
                                Text("ride time").font(.system(size: 11)).foregroundStyle(dim)
                            }
                            Spacer()
                            Stat(value: "\(s.maxLean)°", label: "max lean", size: 20)
                            Spacer()
                            Stat(value: fmtG(s.g), label: "G", size: 20)
                        }
                        Buttons()
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                // no app icon here: it takes room in the small pill (Ali 12:42Z Dec 17)
                HStack(spacing: 6) {
                    if s.idleSince != nil {
                        Text("Idle").font(.system(size: 14, weight: .semibold)).foregroundStyle(amber)
                    } else {
                        HStack(alignment: .firstTextBaseline, spacing: 2) {
                            Text("\(s.speed)").font(num(22))
                            Text("km/h").font(.system(size: 10, weight: .semibold)).foregroundStyle(dim)
                        }
                    }
                }
            } compactTrailing: {
                if let since = s.idleSince {
                    Clock(from: since, size: 20).foregroundStyle(amber).frame(maxWidth: 52)
                } else if let l = s.lean {
                    LeanText(lean: l, size: 21)
                } else {
                    Clock(from: t0, size: 18).foregroundStyle(dim).frame(maxWidth: 48)
                }
            } minimal: {
                ZStack {
                    Circle().stroke(s.idleSince == nil ? red : amber, lineWidth: 2.5)
                    if s.idleSince != nil {
                        Text("Idle").font(.system(size: 9, weight: .bold)).foregroundStyle(amber)
                    } else {
                        Text("\(s.speed)").font(num(15)).minimumScaleFactor(0.6)
                    }
                }
                .padding(2)
            }
            .widgetURL(openURL)
            .keylineTint(red)
        }
    }
}

private struct LockScreenView: View {
    let start: Date
    let s: RideActivityAttributes.ContentState

    var body: some View {
        if let end = s.endedAt { saved(end) } else { riding }
    }

    private func header(_ chip: String, _ chipColor: Color) -> some View {
        HStack(spacing: 8) {
            Logo(size: 22)
            Text("Pitlean").font(.system(size: 14, weight: .semibold))
            Text(chip).font(.system(size: 12, weight: .semibold)).padding(.horizontal, 9).padding(.vertical, 3)
                .background(chipColor.opacity(0.15), in: Capsule()).foregroundStyle(chipColor)
            Spacer()
        }
    }

    /// The Lock Screen gives a Live Activity about 160 pt: the logo header and the two buttons didn't fit and were cut off
    /// (Ali's screenshot 12:42Z Dec 17). Now: a small status line, speed + lean, the stats row. Tapping it opens the ride.
    private var riding: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Circle().fill(s.idleSince == nil ? red : amber).frame(width: 7, height: 7)
                Text(s.idleSince == nil ? "Riding" : "Idle").font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(s.idleSince == nil ? .white : amber)
                Spacer()
            }
            HStack(alignment: .bottom) {
                if let since = s.idleSince {
                    VStack(alignment: .leading, spacing: 0) {
                        Clock(from: since, size: 46).foregroundStyle(amber).frame(width: 130, alignment: .leading)
                        Text("idle here").font(.system(size: 11)).foregroundStyle(dim)
                    }
                } else {
                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                        Text("\(s.speed)").font(num(50))
                        Text("km/h").font(.system(size: 13, weight: .semibold)).foregroundStyle(dim)
                    }
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    if let l = s.lean {
                        LeanText(lean: l, size: 34)
                        LeanBar(lean: l).frame(width: 110)
                    } else {
                        Text("\(s.maxLean)°").font(num(34)).foregroundStyle(red)
                        Text("max lean").font(.system(size: 11)).foregroundStyle(dim)
                    }
                }
            }
            HStack {
                Stat(value: fmtKm(s.km), label: "km", size: 20)
                Spacer()
                Stat(value: "\(s.maxLean)°", label: "max lean", size: 20)
                Spacer()
                Stat(value: fmtG(s.g), label: "G", size: 20)
                Spacer()
                VStack(alignment: .leading, spacing: 1) {
                    Clock(from: start, size: 20).frame(width: 64, alignment: .leading)
                    Text("ride time").font(.system(size: 11)).foregroundStyle(dim)
                }
            }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
    }

    private func saved(_ end: Date) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            header("Ride saved", Color(red: 74 / 255, green: 222 / 255, blue: 128 / 255))
            HStack {
                Stat(value: fmtKm(s.km), label: "km")
                Spacer()
                Stat(value: duration(end.timeIntervalSince(start)), label: "ride time")
                Spacer()
                Stat(value: "\(s.maxLean)°", label: "max lean")
                Spacer()
                Stat(value: fmtG(s.g), label: "G")
            }
            Text("Tap to see your ride.").font(.system(size: 12.5)).foregroundStyle(dim)
        }
        .foregroundStyle(.white)
        .padding(16)
    }
}
