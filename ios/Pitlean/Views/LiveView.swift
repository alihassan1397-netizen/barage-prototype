import SwiftUI

/// Live map: everyone in Visible mode. Ghost mode = nobody sees you.
struct LiveView: View {
    @EnvironmentObject var store: Store
    @EnvironmentObject var live: LiveService
    @ObservedObject private var loc = LocationHub.shared
    @State private var recenter = 0
    @State private var picked: LiveRider?

    var body: some View {
        ZStack(alignment: .top) {
            PLMap(riders: live.riders, follow: true, zoom: 13, recenterToken: recenter) { id in
                picked = live.riders.first { $0.id == id }
            }
            .ignoresSafeArea(edges: .top)

            HStack {
                Button {
                    let v = !store.visible
                    live.visible = v
                    Task { await store.setVisible(v); await live.share() }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: store.visible ? "eye" : "eye.slash")
                        Text(store.visible ? "Visible" : "Ghost").font(PL.cond(16))
                    }
                    .foregroundStyle(store.visible ? PL.ok : PL.mut)
                    .padding(.horizontal, 14).padding(.vertical, 9)
                    .background(.black.opacity(0.7), in: Capsule())
                }
                Spacer()
                Text("\(live.riders.count) live").font(PL.cond(16)).foregroundStyle(PL.ink)
                    .padding(.horizontal, 14).padding(.vertical, 9).background(.black.opacity(0.7), in: Capsule())
            }
            .padding(.horizontal, 14).padding(.top, 8)
        }
        .overlay(alignment: .bottomTrailing) {
            Button { recenter += 1 } label: {
                Image(systemName: "location.fill").font(.system(size: 18, weight: .bold)).foregroundStyle(.white)
                    .frame(width: 48, height: 48).background(.black.opacity(0.75), in: Circle())
            }
            .padding(16)
        }
        .overlay(alignment: .bottom) {
            if let r = picked {
                HStack {
                    Circle().fill(PL.ok).frame(width: 10, height: 10)
                    VStack(alignment: .leading) {
                        Text(r.name).font(PL.bodyBold(17)).foregroundStyle(PL.ink)
                        Text("@\(r.handle) · \(r.riding ? "riding" : "parked")").font(PL.body(13)).foregroundStyle(PL.mut)
                    }
                    Spacer()
                    Button { picked = nil } label: { Image(systemName: "xmark").foregroundStyle(PL.mut) }
                }
                .padding(16).background(PL.card, in: RoundedRectangle(cornerRadius: 16))
                .padding(.horizontal, 14).padding(.bottom, 80)
            }
        }
        .onAppear {
            LocationHub.shared.requestAndStart()
            live.visible = store.visible
        }
    }
}
