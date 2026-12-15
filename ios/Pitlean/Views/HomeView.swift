import SwiftUI

struct HomeView: View {
    @EnvironmentObject var store: Store
    @EnvironmentObject var session: SessionModel
    let startRide: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Hey \(store.displayName)").font(PL.head(34)).foregroundStyle(PL.ink)
                    Text(appVersion).font(PL.body(12)).foregroundStyle(PL.dim)
                }
                if let e = store.error { Text(e).font(PL.body(14)).foregroundStyle(PL.haz) }

                Button(action: startRide) {
                    HStack {
                        Image(systemName: "record.circle").font(.system(size: 24, weight: .bold))
                        Text("RIDE").font(PL.head(30)).tracking(3)
                    }
                }
                .buttonStyle(PrimaryButton())
                .frame(height: 70)

                HStack(spacing: 10) {
                    StatTile(value: Fmt.km(store.totalKm), label: "total km")
                    StatTile(value: "\(store.rides.count)", label: "rides")
                    StatTile(value: "\(Int(store.maxLean))°", label: "max lean")
                }

                SectionTitle(text: "Recent rides")
                if store.rides.isEmpty {
                    Card { Text(store.loaded ? "No rides yet. Tap RIDE and go." : "Loading…").font(PL.body()).foregroundStyle(PL.mut) }
                } else {
                    ForEach(store.rides.prefix(3)) { r in NavigationLinkless(ride: r) }
                }

                SectionTitle(text: "Garage")
                GarageList()
            }
            .padding(20)
        }
        .refreshable { _ = try? await store.pull() }
    }

    private var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    }
}

/// One ride row (tap opens the ride).
struct NavigationLinkless: View {
    @EnvironmentObject var store: Store
    let ride: Ride
    @State private var open = false
    var body: some View {
        Button { open = true } label: { RideRow(ride: ride) }
            .sheet(isPresented: $open) { RideDetail(ride: ride) }
    }
}

struct RideRow: View {
    @EnvironmentObject var store: Store
    let ride: Ride
    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 3) {
                Text(Fmt.day(ride.t0)).font(PL.bodyBold(16)).foregroundStyle(PL.ink)
                Text(store.bikeName(ride.bike)).font(PL.body(14)).foregroundStyle(PL.mut)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 3) {
                Text("\(Fmt.km(ride.km)) km").font(PL.head(20)).foregroundStyle(PL.ink)
                Text("\(Fmt.dur(ride.secs)) · \(Int(max(ride.leanL, ride.leanR)))°").font(PL.body(13)).foregroundStyle(PL.mut)
            }
        }
        .padding(14)
        .background(PL.card, in: RoundedRectangle(cornerRadius: 14))
    }
}
