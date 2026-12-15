import SwiftUI
import CoreLocation

struct RidesView: View {
    @EnvironmentObject var store: Store
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Rides").font(PL.head(34)).foregroundStyle(PL.ink)
                HStack(spacing: 10) {
                    StatTile(value: Fmt.km(store.weekKm), label: "km this week")
                    StatTile(value: Fmt.km(store.totalKm), label: "km total")
                }
                if store.rides.isEmpty {
                    Card { Text("Your rides show up here, from this phone and from pitlean.com.").font(PL.body()).foregroundStyle(PL.mut) }
                }
                ForEach(store.rides) { r in NavigationLinkless(ride: r) }
            }
            .padding(20)
        }
        .refreshable { _ = try? await store.pull() }
    }
}

struct RideDetail: View {
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss
    let ride: Ride
    @State private var confirmDelete = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    VStack(alignment: .leading) {
                        Text(Fmt.day(ride.t0)).font(PL.head(26)).foregroundStyle(PL.ink)
                        Text(store.bikeName(ride.bike)).font(PL.body()).foregroundStyle(PL.mut)
                    }
                    Spacer()
                    Button { dismiss() } label: { Image(systemName: "xmark").font(.system(size: 16, weight: .bold)).foregroundStyle(PL.ink).padding(10).background(Color.white.opacity(0.08), in: Circle()) }
                }
                let coords = ride.track.compactMap { p -> CLLocationCoordinate2D? in p.count >= 2 ? .init(latitude: p[0], longitude: p[1]) : nil }
                if coords.count >= 2 {
                    PLMap(track: coords, follow: false, fitTrack: true).frame(height: 300).clipShape(RoundedRectangle(cornerRadius: 18))
                }
                HStack(spacing: 10) {
                    StatTile(value: Fmt.km(ride.km), label: "km")
                    StatTile(value: Fmt.dur(ride.secs), label: "time")
                }
                HStack(spacing: 10) {
                    StatTile(value: "\(Int(ride.leanL))°", label: "max lean L")
                    StatTile(value: "\(Int(ride.leanR))°", label: "max lean R")
                    if ride.g > 0 { StatTile(value: String(format: "%.2f", ride.g), label: "max g") }
                }
                Button("Delete ride", role: .destructive) { confirmDelete = true }
                    .font(PL.body(15)).foregroundStyle(PL.acc).padding(.top, 10)
                    .confirmationDialog("Delete this ride?", isPresented: $confirmDelete, titleVisibility: .visible) {
                        Button("Delete", role: .destructive) { Task { await store.deleteRide(ride.id); dismiss() } }
                    }
            }
            .padding(20)
        }
        .background(PL.bg.ignoresSafeArea())
        .preferredColorScheme(.dark)
    }
}
