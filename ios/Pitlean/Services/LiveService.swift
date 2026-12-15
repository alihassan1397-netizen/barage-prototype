import Foundation
import CoreLocation
import Supabase

struct LiveRider: Identifiable, Equatable {
    let id: String
    var name: String
    var handle: String
    var lat: Double
    var lng: Double
    var riding: Bool
    var updated: Date
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }
    static func == (a: LiveRider, b: LiveRider) -> Bool {
        a.id == b.id && a.lat == b.lat && a.lng == b.lng && a.name == b.name && a.riding == b.riding
    }
}

/// Live map: riders in Visible mode (table live_pos, same as pitlean.com). Rows older than 3 minutes are
/// hidden by the server. Ghost mode deletes our row.
@MainActor
final class LiveService: ObservableObject {
    @Published private(set) var riders: [LiveRider] = []

    private var names: [String: (String, String)] = [:]
    private var timer: Timer?
    private var lastSent: CLLocation?
    private var lastSentAt = Date.distantPast
    private var sharing = false
    var me: UUID?
    var visible = false
    var riding = false

    private struct PosRow: Decodable { let user_id: String; let lat: Double; let lng: Double; let riding: Bool?; let updated_at: String? }
    private struct NameRow: Decodable { let id: String; let username: String; let pub: JSON? }
    private struct PosUp: Encodable { let user_id: UUID; let lat: Double; let lng: Double; let spd: Int?; let riding: Bool }

    func start() {
        guard timer == nil else { return }
        Task { await tick() }
        timer = Timer.scheduledTimer(withTimeInterval: 4, repeats: true) { [weak self] _ in
            Task { @MainActor in await self?.tick() }
        }
    }

    func stop() { timer?.invalidate(); timer = nil }

    func tick() async {
        await share()
        await pull()
    }

    private func pull() async {
        guard me != nil else { return }
        do {
            let rows: [PosRow] = try await Backend.client.from("live_pos").select("user_id,lat,lng,riding,updated_at").execute().value
            let mine = me?.uuidString.lowercased()
            let others = rows.filter { $0.user_id.lowercased() != mine }
            let unknown = others.map(\.user_id).filter { names[$0] == nil }
            if !unknown.isEmpty {
                let ns: [NameRow] = try await Backend.client.from("profiles").select("id,username,pub").in("id", values: unknown).execute().value
                for n in ns {
                    let nm = n.pub?["name"].string ?? ""
                    names[n.id] = (nm.isEmpty ? n.username : nm, n.username)
                }
            }
            let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            riders = others.map { r in
                let nm = names[r.user_id] ?? ("Rider", "")
                return LiveRider(id: r.user_id, name: nm.0, handle: nm.1, lat: r.lat, lng: r.lng, riding: r.riding ?? false,
                                 updated: r.updated_at.flatMap { f.date(from: $0) } ?? Date())
            }
        } catch {}
    }

    /// Visible: send our spot (every 2.5 s while riding, 20 s otherwise, or after moving 15 m). Ghost: remove it.
    func share() async {
        guard let me else { return }
        if !visible {
            if sharing {
                sharing = false; lastSent = nil
                _ = try? await Backend.client.from("live_pos").delete().eq("user_id", value: me.uuidString).execute()
            }
            return
        }
        guard let p = LocationHub.shared.last, p.horizontalAccuracy >= 0, p.horizontalAccuracy < 100 else { return }
        let every: TimeInterval = riding ? 2.5 : 20
        let moved = lastSent.map { p.distance(from: $0) } ?? .infinity
        if lastSent != nil && Date().timeIntervalSince(lastSentAt) < every && moved < 15 { return }
        if Date().timeIntervalSince(lastSentAt) < 2 { return }
        lastSent = p; lastSentAt = Date(); sharing = true
        let spd = p.speed >= 0 ? Int((p.speed * 3.6).rounded()) : nil
        let row = PosUp(user_id: me, lat: (p.coordinate.latitude * 1e6).rounded() / 1e6, lng: (p.coordinate.longitude * 1e6).rounded() / 1e6,
                        spd: spd, riding: riding)
        do { try await Backend.client.from("live_pos").upsert(row).execute() } catch { lastSent = nil }
    }
}
