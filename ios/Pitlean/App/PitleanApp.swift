import SwiftUI

@main
struct PitleanApp: App {
    @StateObject private var session = SessionModel()
    @StateObject private var store = Store()
    @StateObject private var live = LiveService()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(session)
                .environmentObject(store)
                .environmentObject(live)
                .preferredColorScheme(.dark)
                .tint(PL.acc)
        }
    }
}

struct RootView: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @EnvironmentObject var live: LiveService

    var body: some View {
        ZStack {
            PL.bg.ignoresSafeArea()
            switch session.phase {
            case .loading:
                Image("Logo").resizable().scaledToFit().frame(width: 120).opacity(0.9)
            case .signedOut, .needsPassword, .needsUsername:
                AuthView()
            case .ready:
                MainTabs()
            }
        }
        .task { await session.boot() }
        .onChange(of: session.phase) { _, p in
            if p == .ready, let id = session.userId {
                Task {
                    await store.start(uid: id, username: session.username)
                    live.me = id
                    live.visible = store.visible
                    live.start()
                }
            } else if p == .signedOut {
                store.reset(); live.stop(); live.me = nil
            }
        }
    }
}
