import SwiftUI
import Supabase

/// Leaderboard from the server (rpc leaderboard): top 100 + you. No speed metric, on purpose.
struct BoardView: View {
    enum Metric: String, CaseIterable { case km, wk, rides, lean
        var label: String { switch self { case .km: "Total km"; case .wk: "This week"; case .rides: "Rides"; case .lean: "Max lean" } }
        func fmt(_ v: Double) -> String { self == .lean ? "\(Int(v.rounded()))°" : self == .rides ? "\(Int(v))" : "\(Int(v.rounded())) km" }
    }
    struct Row: Identifiable { let id: String; let rank: Int; let name: String; let sub: String; let val: Double; let me: Bool }

    @State private var metric: Metric = .km
    @State private var rows: [Row] = []
    @State private var loading = false
    @State private var err: String?

    private struct Params: Encodable { let metric: String; let lim: Int }

    var body: some View {
        VStack(spacing: 12) {
            Text("Leaderboard").font(PL.head(34)).foregroundStyle(PL.ink).padding(.top, 14)
            Picker("", selection: $metric) {
                ForEach(Metric.allCases, id: \.self) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 16)
            if let err { Text(err).font(PL.body(14)).foregroundStyle(PL.haz) }
            ScrollView {
                LazyVStack(spacing: 6) {
                    if loading && rows.isEmpty { ProgressView().tint(.white).padding(30) }
                    ForEach(rows) { r in
                        HStack(spacing: 12) {
                            Text("\(r.rank)").font(PL.head(20)).foregroundStyle(r.rank <= 3 ? PL.acc : PL.mut).frame(width: 36)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(r.name + (r.me ? " (you)" : "")).font(PL.bodyBold(16)).foregroundStyle(PL.ink)
                                Text(r.sub).font(PL.body(13)).foregroundStyle(PL.mut).lineLimit(1)
                            }
                            Spacer()
                            Text(metric.fmt(r.val)).font(PL.head(20)).foregroundStyle(PL.ink)
                        }
                        .padding(.horizontal, 14).padding(.vertical, 10)
                        .background(r.me ? Color(hex: 0x2a1215) : PL.card, in: RoundedRectangle(cornerRadius: 12))
                    }
                }
                .padding(.horizontal, 16)
            }
            .refreshable { await load() }
        }
        .task(id: metric) { await load() }
    }

    private func load() async {
        loading = true
        defer { loading = false }
        do {
            let data: [JSON] = try await Backend.client.rpc("leaderboard", params: Params(metric: metric.rawValue, lim: 100)).execute().value
            rows = data.enumerated().map { i, j in
                let pub = j["pub"], user = j["username"].string ?? ""
                let nm = pub["name"].string ?? ""
                let bikes = pub["bikes"].array.compactMap { $0.string }
                return Row(id: (j["id"].string ?? "\(i)") + "-\(i)", rank: Int(j["rnk"].double ?? Double(i + 1)),
                           name: nm.isEmpty ? user : nm, sub: bikes.first ?? "@\(user)", val: j["val"].num, me: j["is_me"].bool)
            }
            err = nil
        } catch {
            err = "Could not load the leaderboard: " + friendly(error)
        }
    }
}
