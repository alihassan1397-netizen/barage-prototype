import Foundation
import Supabase

struct Bike: Identifiable, Hashable {
    let id: String
    var name: String
    var make: String
    var model: String
    var year: String
    var color: String
    var photo: String
    var hidden: Bool

    init(_ j: JSON) {
        id = j["id"].string ?? UUID().uuidString
        make = j["make"].string ?? ""
        model = j["model"].string ?? ""
        let n = j["name"].string ?? ""
        name = n.isEmpty ? [make, model].filter { !$0.isEmpty }.joined(separator: " ") : n
        year = j["year"].double.map { String(Int($0)) } ?? (j["year"].string ?? "")
        color = j["color"].string ?? ""
        photo = j["photo"].string ?? ""
        hidden = j["hide"].bool
    }
}

struct Ride: Identifiable, Hashable {
    let id: String
    let bike: String
    let t0: Double
    let km: Double
    let secs: Double
    let leanL: Double
    let leanR: Double
    let g: Double
    let track: [[Double]]
    let sample: Bool

    init(_ j: JSON) {
        id = j["id"].string ?? UUID().uuidString
        bike = j["bike"].string ?? ""
        t0 = j["t0"].num
        km = j["km"].num
        secs = j["secs"].num
        leanL = j["leanL"].num
        leanR = j["leanR"].num
        g = j["g"].num
        track = j["track"].array.map { $0.array.map { $0.num } }
        sample = j["sample"].bool || j["demo"].bool
    }
}

/// The rider's own data, shared with pitlean.com through Supabase table app_state (one JSON document per rider).
/// Every change: pull the newest copy, change only our part, push it back. Nothing is pushed if the pull failed,
/// so a bad connection can never wipe what the web app saved.
@MainActor
final class Store: ObservableObject {
    @Published private(set) var data: JSON = .null
    @Published private(set) var loaded = false
    @Published var error: String?

    private var uid: UUID?
    private var username = ""

    var bikes: [Bike] { data["bikes"].array.filter { !$0["sample"].bool }.map(Bike.init) }
    var rides: [Ride] { data["rides"].array.map(Ride.init).filter { !$0.sample }.sorted { $0.t0 > $1.t0 } }
    var currentBikeId: String { data["me"]["cur"].string ?? "" }
    var visible: Bool { data["me"]["live"]["on"].bool }
    var displayName: String { data["me"]["name"].string.flatMap { $0.isEmpty ? nil : $0 } ?? username }
    var city: String { data["me"]["city"].string ?? "" }
    var instagram: String { data["me"]["instagram"].string ?? "" }

    var totalKm: Double { rides.reduce(0) { $0 + $1.km } }
    var maxLean: Double { rides.map { max($0.leanL, $0.leanR) }.max() ?? 0 }
    var weekKm: Double {
        let now = Date().timeIntervalSince1970 * 1000
        return rides.filter { now - $0.t0 < 7 * 864e5 }.reduce(0) { $0 + $1.km }
    }

    func bikeName(_ id: String) -> String { bikes.first { $0.id == id }?.name ?? "Bike" }

    private struct Row: Decodable { let data: JSON }
    private struct Up: Encodable { let user_id: UUID; let data: JSON; let updated_at: String }
    private struct PubRow: Decodable { let pub: JSON? }
    private struct PubUp: Encodable { let pub: JSON; let updated_at: String }

    func start(uid: UUID, username: String) async {
        self.uid = uid; self.username = username
        try? await pull()
    }

    func reset() { uid = nil; data = .null; loaded = false }

    @discardableResult
    func pull() async throws -> JSON {
        guard let uid else { throw PLError.msg("Not signed in") }
        let rows: [Row] = try await Backend.client.from("app_state").select("data")
            .eq("user_id", value: uid.uuidString).limit(1).execute().value
        data = rows.first?.data ?? blank()
        if data["me"].isNull { data["me"] = blank()["me"] }
        loaded = true
        return data
    }

    private func blank() -> JSON {
        .obj([
            "v": JSON(2), "events": .arr([]),
            "me": .obj(["name": JSON(username), "handle": JSON(username), "city": JSON(""), "instagram": JSON(""),
                        "avatar": JSON(""), "cur": JSON(""), "currency": JSON("AED"), "follow": .arr([])]),
            "bikes": .arr([]), "parts": .arr([]), "odo": .arr([]), "svc": .arr([]), "log": .arr([]),
            "rides": .arr([]), "places": .arr([])
        ])
    }

    /// Pull, change, push. Returns false (and changes nothing on the server) if the newest copy could not be read.
    @discardableResult
    func mutate(_ change: (inout JSON) -> Void) async -> Bool {
        guard let uid else { return false }
        do {
            var d = try await pull()
            change(&d)
            data = d
            try await Backend.client.from("app_state").upsert(Up(user_id: uid, data: d, updated_at: Backend.iso())).execute()
            error = nil
            await pushPublicStats()
            return true
        } catch {
            self.error = "Could not save: " + friendly(error)
            return false
        }
    }

    /// Public stats other riders see (profiles.pub). Only our keys change; photos, songs etc. set by the web stay.
    func pushPublicStats() async {
        guard let uid else { return }
        do {
            let rows: [PubRow] = try await Backend.client.from("profiles").select("pub").eq("id", value: uid.uuidString).limit(1).execute().value
            var pub = rows.first?.pub ?? .obj([:])
            if case .obj = pub {} else { pub = .obj([:]) }
            let rs = rides
            let day = Calendar.current.startOfDay(for: Date()).timeIntervalSince1970 * 1000
            pub["name"] = JSON(displayName)
            pub["city"] = JSON(city)
            pub["ig"] = JSON(instagram)
            pub["bikes"] = .arr(bikes.prefix(6).map { JSON($0.name) })
            pub["km"] = JSON(totalKm.rounded())
            pub["rides"] = JSON(rs.count)
            pub["lean"] = JSON(maxLean.rounded())
            pub["wk"] = JSON(weekKm.rounded())
            pub["today"] = JSON((rs.filter { $0.t0 >= day }.reduce(0) { $0 + $1.km } * 10).rounded() / 10)
            try await Backend.client.from("profiles").update(PubUp(pub: pub, updated_at: Backend.iso())).eq("id", value: uid.uuidString).execute()
        } catch {}
    }

    nonisolated static func newId() -> String {
        let chars = Array("abcdefghijklmnopqrstuvwxyz0123456789")
        let r = String((0..<7).map { _ in chars.randomElement()! })
        let t = String(Int(Date().timeIntervalSince1970 * 1000), radix: 36)
        return r + String(t.suffix(4))
    }

    // MARK: edits

    func addBike(make: String, model: String, year: String, nick: String, color: String) async {
        await mutate { d in
            let id = "b-" + Store.newId()
            let name = nick.isEmpty ? "\(make) \(model)" : nick
            var b: JSON = .obj(["id": JSON(id), "name": JSON(name), "nick": JSON(nick), "make": JSON(make), "model": JSON(model),
                                "color": JSON(color), "photo": JSON("bike.webp"), "pk": JSON("photo"), "svcInt": JSON(5000), "pins": .arr([])])
            if let y = Int(year) { b["year"] = JSON(y) } else { b["year"] = JSON("") }
            d["bikes"] = .arr(d["bikes"].array + [b])
            if (d["me"]["cur"].string ?? "").isEmpty { d["me"]["cur"] = JSON(id) }
        }
    }

    func deleteBike(_ id: String) async {
        await mutate { d in
            d["bikes"] = .arr(d["bikes"].array.filter { $0["id"].string != id })
            for k in ["parts", "odo", "svc", "log", "rides"] {
                d[k] = .arr(d[k].array.filter { $0["bike"].string != id })
            }
            if d["me"]["cur"].string == id { d["me"]["cur"] = d["bikes"].array.first?["id"] ?? JSON("") }
        }
    }

    func setCurrentBike(_ id: String) async { await mutate { $0["me"]["cur"] = JSON(id) } }

    func setVisible(_ on: Bool) async {
        await mutate { d in d["me"]["live"] = .obj(["on": .bool(on), "who": JSON("all")]) }
    }

    func saveProfile(name: String, city: String, instagram: String) async {
        await mutate { d in
            d["me"]["name"] = JSON(name); d["me"]["city"] = JSON(city)
            d["me"]["instagram"] = JSON(instagram.replacingOccurrences(of: "@", with: ""))
        }
    }

    func addRide(_ ride: JSON) async -> Bool {
        await mutate { d in d["rides"] = .arr(d["rides"].array + [ride]) }
    }

    func deleteRide(_ id: String) async {
        await mutate { d in d["rides"] = .arr(d["rides"].array.filter { $0["id"].string != id }) }
    }
}
