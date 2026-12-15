import SwiftUI

/// Bottom bar like pitlean.com: Home, Rides, LIVE MAP (centre), Leaderboard, Rider.
struct MainTabs: View {
    enum Tab: Hashable { case home, rides, live, board, rider }
    @State private var tab: Tab = .home
    @State private var riding = false
    @EnvironmentObject var live: LiveService

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                switch tab {
                case .home: HomeView(startRide: { riding = true })
                case .rides: RidesView()
                case .live: LiveView()
                case .board: BoardView()
                case .rider: RiderView()
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            bar
        }
        .background(PL.bg.ignoresSafeArea())
        .fullScreenCover(isPresented: $riding) { RideView() }
    }

    private var bar: some View {
        HStack(alignment: .bottom, spacing: 0) {
            item(.home, "house", "Home")
            item(.rides, "point.topleft.down.to.point.bottomright.curvepath", "Rides")
            Button { tab = .live } label: {
                VStack(spacing: 4) {
                    HStack(spacing: 6) {
                        Circle().fill(PL.ok).frame(width: 8, height: 8).shadow(color: PL.ok, radius: 4)
                        Text("LIVE MAP").font(PL.head(15)).tracking(1)
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal, 12).frame(height: 34)
                    .background(tab == .live ? PL.acc : Color.white.opacity(0.08), in: Capsule())
                    Text(live.riders.isEmpty ? "No riders near" : "\(live.riders.count) live").font(PL.cond(11)).foregroundStyle(PL.mut)
                }
                .padding(.vertical, 6).padding(.horizontal, 6)
                .background(Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 16))
                .offset(y: -6)
            }
            .frame(maxWidth: .infinity)
            item(.board, "trophy", "Leaderboard")
            item(.rider, "person", "Rider")
        }
        .padding(.top, 8)
        .padding(.horizontal, 6)
        .background(PL.bar.ignoresSafeArea(edges: .bottom))
        .overlay(Rectangle().fill(PL.line).frame(height: 1), alignment: .top)
    }

    private func item(_ t: Tab, _ icon: String, _ label: String) -> some View {
        Button { tab = t } label: {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 20, weight: .regular))
                Text(label).font(PL.body(11)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .foregroundStyle(tab == t ? PL.ink : PL.dim)
            .frame(maxWidth: .infinity, minHeight: 48)
        }
    }
}
