import SwiftUI
import CoreLocation

/// Full-screen ride: pick the bike, START, then lean / G / map. STOP saves the ride to your account
/// (same format as pitlean.com, so it shows up on the web too).
struct RideView: View {
    @EnvironmentObject var store: Store
    @EnvironmentObject var live: LiveService
    @StateObject private var rec = RideRecorder()
    @ObservedObject private var loc = LocationHub.shared
    @Environment(\.dismiss) private var dismiss

    @State private var bikeId = ""
    @State private var result: ResultState?
    @State private var saving = false
    @State private var confirmStop = false
    @State private var bigMap = false

    enum ResultState: Equatable { case saved(km: Double, secs: Double, l: Double, r: Double), tooShort, failed(String) }

    var body: some View {
        ZStack {
            PL.bg.ignoresSafeArea()
            if let result { resultView(result) }
            else if rec.on { riding }
            else { startScreen }
        }
        .preferredColorScheme(.dark)
        .onAppear {
            bikeId = store.currentBikeId.isEmpty ? (store.bikes.first?.id ?? "") : store.currentBikeId
            LocationHub.shared.requestAndStart()
        }
        .onDisappear { if rec.on { rec.stop() }; live.riding = false }
    }

    // MARK: start

    private var startScreen: some View {
        VStack(spacing: 18) {
            HStack {
                Button { dismiss() } label: { Image(systemName: "xmark").font(.system(size: 18, weight: .bold)).foregroundStyle(PL.ink).padding(12) }
                Spacer()
            }
            Spacer()
            Text("READY TO RIDE").font(PL.head(36)).foregroundStyle(PL.ink)
            if store.bikes.isEmpty {
                Text("Add your bike in the Garage first, so the ride is logged on it.").font(PL.body()).foregroundStyle(PL.mut).multilineTextAlignment(.center)
            } else {
                Menu {
                    ForEach(store.bikes) { b in Button(b.name) { bikeId = b.id } }
                } label: {
                    HStack { Image(systemName: "motorcycle"); Text(store.bikeName(bikeId)).font(PL.bodyBold(17)); Image(systemName: "chevron.down").font(.system(size: 12)) }
                        .foregroundStyle(PL.ink).padding(.horizontal, 18).padding(.vertical, 10)
                        .background(Color.white.opacity(0.07), in: Capsule())
                }
            }
            gpsChip
            Spacer()
            Button {
                guard !store.bikes.isEmpty else { return }
                UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
                rec.start(bike: bikeId)
                live.riding = true
            } label: {
                Text("START").font(PL.head(34)).tracking(2).foregroundStyle(.white)
                    .frame(width: 168, height: 168)
                    .background(Circle().fill(store.bikes.isEmpty ? PL.dim : PL.acc))
            }
            .disabled(store.bikes.isEmpty)
            Text("Mount the phone upright and keep it still for a second: that's \"upright\" for the lean.")
                .font(PL.body(13)).foregroundStyle(PL.dim).multilineTextAlignment(.center).padding(.horizontal, 30)
            Spacer().frame(height: 20)
        }
        .padding(.horizontal, 20)
    }

    private var gpsChip: some View {
        let a = loc.last?.horizontalAccuracy ?? -1
        let ok = a >= 0 && a <= 30
        return HStack(spacing: 6) {
            Circle().fill(ok ? PL.ok : PL.haz).frame(width: 8, height: 8)
            Text(!loc.allowed && loc.auth != .notDetermined ? "Location is off: allow it in Settings" : a < 0 ? "Finding GPS…" : "GPS ±\(Int(a)) m")
                .font(PL.cond(15)).foregroundStyle(PL.mut)
        }
    }

    // MARK: riding

    private var riding: some View {
        VStack(spacing: 10) {
            HStack {
                Text(Fmt.dur(rec.elapsed)).font(PL.head(30)).foregroundStyle(PL.ink).monospacedDigit()
                Spacer()
                VStack(alignment: .trailing, spacing: 0) {
                    Text(Fmt.km(rec.meters / 1000)).font(PL.head(30)).foregroundStyle(PL.ink).monospacedDigit()
                    Text("KM").font(PL.cond(12)).foregroundStyle(PL.mut)
                }
            }
            .padding(.horizontal, 20)
            HStack(spacing: 10) {
                chip(rec.gpsAccuracy.map { "GPS ±\(Int($0)) m" } ?? "Finding GPS…", ok: (rec.gpsAccuracy ?? 99) <= 30)
                chip(rec.still ? "Stopped" : "\(Int(rec.speedKmh)) km/h", ok: true)
                if !rec.calibrated { chip("Hold still to set upright", ok: false) }
            }

            if !bigMap {
                // lean gauge
                ZStack(alignment: .bottom) {
                    LeanArc(lean: rec.lean, maxL: rec.maxL, maxR: rec.maxR).frame(height: 150).padding(.horizontal, 30)
                    LeanArt(lean: rec.lean, height: 170).offset(y: 6)
                }
                .frame(height: 200)
                HStack {
                    leanNum("L MAX", rec.maxL)
                    Spacer()
                    VStack(spacing: 0) {
                        Text("\(Int(abs(rec.lean).rounded()))°").font(PL.head(54)).foregroundStyle(PL.ink).monospacedDigit()
                        Text(abs(rec.lean) < 1 ? "LEAN" : rec.lean < 0 ? "LEFT" : "RIGHT").font(PL.cond(13)).tracking(2).foregroundStyle(PL.mut)
                    }
                    Spacer()
                    leanNum("R MAX", rec.maxR)
                }
                .padding(.horizontal, 28)
                HStack(alignment: .center, spacing: 16) {
                    GDot(g: rec.gDot).frame(width: 110, height: 110)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("G-FORCE").font(PL.cond(13)).tracking(2).foregroundStyle(PL.mut)
                        Text(String(format: "%.2f g", hypot(rec.gDot.x, rec.gDot.y))).font(PL.head(26)).foregroundStyle(PL.ink).monospacedDigit()
                        Button { rec.calibrate(); UIImpactFeedbackGenerator(style: .light).impactOccurred() } label: {
                            Label("Calibrate", systemImage: "scope").font(PL.bodyBold(14)).foregroundStyle(PL.ink)
                                .padding(.horizontal, 12).padding(.vertical, 7).background(Color.white.opacity(0.08), in: Capsule())
                        }
                    }
                    Spacer()
                }
                .padding(.horizontal, 20)
            }

            ZStack(alignment: .topTrailing) {
                PLMap(riders: live.riders, track: rec.track, follow: true, zoom: 16)
                    .clipShape(RoundedRectangle(cornerRadius: 18))
                Button { withAnimation(.easeInOut(duration: 0.25)) { bigMap.toggle() } } label: {
                    Image(systemName: bigMap ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right")
                        .font(.system(size: 15, weight: .bold)).foregroundStyle(.white).padding(10).background(Color.black.opacity(0.6), in: Circle())
                }.padding(10)
            }
            .frame(minHeight: 160)
            .padding(.horizontal, 12)

            Button { confirmStop = true } label: {
                Text("STOP").font(PL.head(26)).tracking(2).foregroundStyle(.white)
                    .frame(maxWidth: .infinity, minHeight: 60)
                    .background(PL.acc, in: RoundedRectangle(cornerRadius: 16))
            }
            .padding(.horizontal, 20).padding(.bottom, 6)
            .confirmationDialog("End this ride?", isPresented: $confirmStop, titleVisibility: .visible) {
                Button("End and save", role: .destructive) { finish() }
                Button("Keep riding", role: .cancel) {}
            }
        }
        .padding(.top, 6)
    }

    private func chip(_ t: String, ok: Bool) -> some View {
        Text(t).font(PL.cond(14)).foregroundStyle(ok ? PL.mut : PL.haz).lineLimit(1)
            .padding(.horizontal, 10).padding(.vertical, 5).background(Color.white.opacity(0.06), in: Capsule())
    }

    private func leanNum(_ label: String, _ v: Double) -> some View {
        VStack(spacing: 0) {
            Text("\(Int(v.rounded()))°").font(PL.head(28)).foregroundStyle(PL.ink).monospacedDigit()
            Text(label).font(PL.cond(12)).tracking(1.5).foregroundStyle(PL.mut)
        }
    }

    private func finish() {
        rec.stop()
        live.riding = false
        guard let ride = rec.rideJSON() else { result = .tooShort; return }
        saving = true
        let km = ride["km"].num, secs = ride["secs"].num, l = ride["leanL"].num, r = ride["leanR"].num
        Task {
            let ok = await store.addRide(ride)
            saving = false
            result = ok ? .saved(km: km, secs: secs, l: l, r: r) : .failed(store.error ?? "Could not save the ride.")
            if !ok { pendingRide = ride }
        }
    }

    @State private var pendingRide: JSON?

    // MARK: result

    @ViewBuilder
    private func resultView(_ r: ResultState) -> some View {
        VStack(spacing: 18) {
            Spacer()
            switch r {
            case .saved(let km, let secs, let l, let rr):
                Text("RIDE SAVED").font(PL.head(36)).foregroundStyle(PL.ink)
                if rec.track.count >= 2 {
                    PLMap(track: rec.track, follow: false, fitTrack: true, interactive: false)
                        .frame(height: 220).clipShape(RoundedRectangle(cornerRadius: 18))
                }
                HStack(spacing: 10) {
                    StatTile(value: Fmt.km(km), label: "km")
                    StatTile(value: Fmt.dur(secs), label: "time")
                }
                HStack(spacing: 10) {
                    StatTile(value: "\(Int(l))°", label: "max lean L")
                    StatTile(value: "\(Int(rr))°", label: "max lean R")
                }
            case .tooShort:
                Text("That ride was too short to save.").font(PL.body(18)).foregroundStyle(PL.ink)
            case .failed(let msg):
                Text(msg).font(PL.body(16)).foregroundStyle(PL.haz).multilineTextAlignment(.center)
                Button("Try saving again") {
                    guard let p = pendingRide else { return }
                    Task {
                        if await store.addRide(p) {
                            result = .saved(km: p["km"].num, secs: p["secs"].num, l: p["leanL"].num, r: p["leanR"].num)
                            pendingRide = nil
                        }
                    }
                }.buttonStyle(PrimaryButton())
            }
            Spacer()
            Button("Done") { dismiss() }.buttonStyle(GhostButton())
        }
        .padding(20)
        .overlay { if saving { ProgressView().tint(.white) } }
    }
}
