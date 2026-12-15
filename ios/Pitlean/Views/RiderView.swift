import SwiftUI

/// Your profile: name, stats, garage, Visible/Ghost, account (sign out, delete account).
struct RiderView: View {
    @EnvironmentObject var store: Store
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var live: LiveService
    @State private var editing = false
    @State private var deleting = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    Avatar(size: 72)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(store.displayName).font(PL.head(30)).foregroundStyle(PL.ink)
                        Text("@\(session.username)" + (store.city.isEmpty ? "" : " · \(store.city)")).font(PL.body(15)).foregroundStyle(PL.mut)
                        if !store.instagram.isEmpty {
                            Link("Instagram @\(store.instagram)", destination: URL(string: "https://instagram.com/\(store.instagram)")!)
                                .font(PL.body(14))
                        }
                    }
                    Spacer()
                    Button("Edit") { editing = true }.font(PL.bodyBold(15))
                }
                HStack(spacing: 10) {
                    StatTile(value: Fmt.km(store.totalKm), label: "km")
                    StatTile(value: "\(store.rides.count)", label: "rides")
                    StatTile(value: "\(Int(store.maxLean))°", label: "max lean")
                }
                Card {
                    Toggle(isOn: Binding(get: { store.visible }, set: { v in
                        live.visible = v
                        Task { await store.setVisible(v); await live.share() }
                    })) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(store.visible ? "Visible on the Live map" : "Ghost mode").font(PL.bodyBold(16)).foregroundStyle(PL.ink)
                            Text(store.visible ? "Riders can see where you are." : "Nobody sees you on the Live map.").font(PL.body(13)).foregroundStyle(PL.mut)
                        }
                    }
                    .tint(PL.ok)
                }
                SectionTitle(text: "Garage")
                GarageList()

                SectionTitle(text: "Account")
                Card {
                    Text("Signed in as @\(session.username)" + (session.email.isEmpty ? "" : " · \(session.email)")).font(PL.body(14)).foregroundStyle(PL.mut)
                    Button("Sign out") { Task { await session.signOut() } }.buttonStyle(GhostButton())
                    Button("Delete account") { deleting = true }.font(PL.body(15)).foregroundStyle(PL.acc).frame(maxWidth: .infinity)
                }
                Text("Pitlean \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "") (\(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""))")
                    .font(PL.body(12)).foregroundStyle(PL.dim).frame(maxWidth: .infinity)
                Text("Map data © OpenStreetMap contributors, OpenFreeMap").font(PL.body(11)).foregroundStyle(PL.dim).frame(maxWidth: .infinity)
            }
            .padding(20)
        }
        .refreshable { _ = try? await store.pull() }
        .sheet(isPresented: $editing) { ProfileEdit() }
        .sheet(isPresented: $deleting) { DeleteAccount() }
    }
}

struct Avatar: View {
    @EnvironmentObject var store: Store
    let size: CGFloat
    var body: some View {
        let a = store.data["me"]["avatar"].string ?? ""
        Group {
            if let img = dataImage(a) { Image(uiImage: img).resizable().scaledToFill() }
            else if a.hasPrefix("https://"), let u = URL(string: a) {
                AsyncImage(url: u) { $0.resizable().scaledToFill() } placeholder: { fallback }
            } else { fallback }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .overlay(Circle().stroke(PL.line, lineWidth: 2))
    }
    private var fallback: some View {
        Group {
            if let p = Bundle.main.path(forResource: "avatar-default", ofType: "webp"), let i = UIImage(contentsOfFile: p) {
                Image(uiImage: i).resizable().scaledToFill()
            } else { Circle().fill(PL.card) }
        }
    }
}

/// "data:image/...;base64,..." photos saved by the web app.
func dataImage(_ s: String) -> UIImage? {
    guard s.hasPrefix("data:image"), let comma = s.firstIndex(of: ",") else { return nil }
    guard let d = Data(base64Encoded: String(s[s.index(after: comma)...]), options: .ignoreUnknownCharacters) else { return nil }
    return UIImage(data: d)
}

struct ProfileEdit: View {
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var city = ""
    @State private var ig = ""
    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $name)
                TextField("City", text: $city)
                TextField("Instagram handle", text: $ig).textInputAutocapitalization(.never).autocorrectionDisabled()
            }
            .scrollContentBackground(.hidden)
            .background(PL.bg)
            .navigationTitle("Edit profile")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { Task { await store.saveProfile(name: name, city: city, instagram: ig); dismiss() } }
                }
            }
        }
        .preferredColorScheme(.dark)
        .onAppear { name = store.displayName; city = store.city; ig = store.instagram }
    }
}

struct DeleteAccount: View {
    @EnvironmentObject var session: SessionModel
    @Environment(\.dismiss) private var dismiss
    @State private var sent = false
    @State private var code = ""
    @State private var err = ""
    @State private var busy = false
    var body: some View {
        VStack(spacing: 16) {
            Text("Delete account").font(PL.head(30)).foregroundStyle(PL.ink).padding(.top, 30)
            Text("This deletes your profile, rides, garage and chats for good. We email you a code to confirm.")
                .font(PL.body(15)).foregroundStyle(PL.mut).multilineTextAlignment(.center)
            if sent {
                TextField("6-digit code", text: $code).keyboardType(.numberPad).textContentType(.oneTimeCode)
                    .font(PL.body(18)).padding(12).background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
                Button("Delete my account for good") {
                    busy = true
                    Task {
                        do { try await session.deleteAccount(code: code); dismiss() } catch { err = friendly(error) }
                        busy = false
                    }
                }.buttonStyle(PrimaryButton())
            } else {
                Button("Email me a code") {
                    busy = true
                    Task {
                        do { try await session.sendCode(email: session.email, create: false); sent = true } catch { err = friendly(error) }
                        busy = false
                    }
                }.buttonStyle(PrimaryButton())
            }
            if !err.isEmpty { Text(err).font(PL.body(14)).foregroundStyle(PL.acc) }
            Button("Cancel") { dismiss() }.buttonStyle(GhostButton())
            Spacer()
        }
        .padding(24)
        .disabled(busy)
        .background(PL.bg.ignoresSafeArea())
        .preferredColorScheme(.dark)
    }
}
