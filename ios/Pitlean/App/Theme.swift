import SwiftUI

/// Pitlean look: same colours and Barlow fonts as pitlean.com (dark, red accent, flat).
enum PL {
    static let bg = Color(hex: 0x050506)
    static let bg2 = Color(hex: 0x0c0c0e)
    static let card = Color(hex: 0x141416)
    static let bar = Color(hex: 0x121214)
    static let ink = Color(hex: 0xf4f4f5)
    static let mut = Color(hex: 0x9b9ba3)
    static let dim = Color(hex: 0x5d5d66)
    static let line = Color.white.opacity(0.08)
    static let acc = Color(hex: 0xff2d3d)
    static let acc2 = Color(hex: 0x7a0c15)
    static let ok = Color(hex: 0x3bd16f)
    static let haz = Color(hex: 0xf2b705)

    /// Barlow Condensed ExtraBold: headings and big numbers.
    static func head(_ size: CGFloat) -> Font { .custom("BarlowCondensed-ExtraBold", size: size) }
    /// Barlow Condensed SemiBold: labels and chips.
    static func cond(_ size: CGFloat) -> Font { .custom("BarlowCondensed-SemiBold", size: size) }
    /// Barlow: body text.
    static func body(_ size: CGFloat = 16) -> Font { .custom("Barlow-Regular", size: size) }
    static func bodyBold(_ size: CGFloat = 16) -> Font { .custom("Barlow-SemiBold", size: size) }
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255,
                  blue: Double(hex & 0xff) / 255, opacity: alpha)
    }
    /// "#rrggbb" from the web app's bike colours.
    init?(css: String?) {
        guard var s = css, s.hasPrefix("#") else { return nil }
        s.removeFirst()
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
        self.init(hex: v)
    }
}

struct PrimaryButton: ButtonStyle {
    var color: Color = PL.acc
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(PL.head(20))
            .tracking(1)
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(color.opacity(configuration.isPressed ? 0.75 : 1), in: RoundedRectangle(cornerRadius: 14))
    }
}

struct GhostButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(PL.bodyBold(16))
            .foregroundStyle(PL.ink)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(Color.white.opacity(configuration.isPressed ? 0.12 : 0.06), in: RoundedRectangle(cornerRadius: 14))
    }
}

struct Card<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) { content }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(PL.card, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(PL.line))
    }
}

struct SectionTitle: View {
    let text: String
    var body: some View {
        Text(text.uppercased()).font(PL.cond(14)).tracking(2).foregroundStyle(PL.mut)
    }
}

struct StatTile: View {
    let value: String
    let label: String
    var body: some View {
        VStack(spacing: 2) {
            Text(value).font(PL.head(28)).foregroundStyle(PL.ink).lineLimit(1).minimumScaleFactor(0.6)
            Text(label.uppercased()).font(PL.cond(12)).tracking(1.5).foregroundStyle(PL.mut)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .background(PL.card, in: RoundedRectangle(cornerRadius: 14))
    }
}

enum Fmt {
    static func km(_ v: Double) -> String { v >= 100 ? String(Int(v.rounded())) : String(format: "%.1f", v) }
    static func dur(_ secs: Double) -> String {
        let s = Int(secs), h = s / 3600, m = (s % 3600) / 60, ss = s % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, ss) : String(format: "%d:%02d", m, ss)
    }
    static func day(_ ms: Double) -> String {
        let d = Date(timeIntervalSince1970: ms / 1000)
        let f = DateFormatter(); f.dateFormat = "EEE d MMM · HH:mm"
        return f.string(from: d)
    }
}
