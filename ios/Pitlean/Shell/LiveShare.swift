import CoreLocation
import Foundation

/// Live map position while the app is in the background during a ride.
/// The page is frozen by iOS then, so the app itself writes your own row in public.live_pos (same rules as the page:
/// only when you are Visible, only your own row, with your own sign-in). When the sign-in token runs out during a long
/// locked ride, the app renews it and writes the new one into the page's storage, so the page carries on with it.
final class LiveShare {
    static let shared = LiveShare()
    struct Cfg { var url = ""; var key = ""; var uid = ""; var tok = ""; var rt = ""; var exp: Double = 0; var sk = ""; var vis = false; var spdHide = false }
    private var cfg = Cfg()
    private var lastSent: CLLocation?
    private var lastSentAt = Date.distantPast
    private var busy = false
    private var refreshing = false
    /// runs JS in the page (queued by WebKit until the page wakes up)
    var js: ((String) -> Void)?

    /* kept on the phone so a ride the app resumes after being swiped closed still shows on the Live map */
    private static let saveKey = "pl.live.cfg"
    init() { if let b = UserDefaults.standard.dictionary(forKey: Self.saveKey) { configure(b, save: false) } }

    /// Visible on the Live map (false = Ghost mode or signed out)
    var visible: Bool { cfg.vis && !cfg.uid.isEmpty }

    func configure(_ b: [String: Any], save: Bool = true) {
        defer { if save { NativeGPS.shared.ghostChanged() } }
        if save {
            let keep = b.filter { ["url", "key", "uid", "tok", "rt", "exp", "sk", "vis", "spdHide"].contains($0.key) }
            UserDefaults.standard.set(keep, forKey: Self.saveKey)
        }
        cfg.url = b["url"] as? String ?? ""
        cfg.key = b["key"] as? String ?? ""
        cfg.uid = b["uid"] as? String ?? ""
        cfg.tok = b["tok"] as? String ?? ""
        cfg.rt = b["rt"] as? String ?? ""
        cfg.exp = (b["exp"] as? Double) ?? Double(b["exp"] as? Int ?? 0)
        cfg.sk = b["sk"] as? String ?? ""
        cfg.vis = b["vis"] as? Bool ?? false
        cfg.spdHide = b["spdHide"] as? Bool ?? false
    }

    /// A background fix during a ride.
    func fix(_ l: CLLocation) {
        guard cfg.vis, !cfg.uid.isEmpty, !cfg.tok.isEmpty, l.horizontalAccuracy >= 0, l.horizontalAccuracy <= 50 else { return }
        let now = Date()
        let moved = lastSent.map { l.distance(from: $0) } ?? .infinity
        if now.timeIntervalSince(lastSentAt) < 4 || (now.timeIntervalSince(lastSentAt) < 20 && moved < 15) { return }
        if busy { return }
        if cfg.exp > 0 && now.timeIntervalSince1970 > cfg.exp - 90 {
            /* renewing rotates the sign-in; only do it while the page exists to take the new one, or the page
               would be signed out (app relaunched by iOS with no page: just stop sharing until the app is opened) */
            if js != nil { refresh() }
            return
        }
        busy = true; lastSent = l; lastSentAt = now
        var row: [String: Any] = ["user_id": cfg.uid, "lat": (l.coordinate.latitude * 1e6).rounded() / 1e6,
                                  "lng": (l.coordinate.longitude * 1e6).rounded() / 1e6, "riding": true]
        if cfg.spdHide { row["spd"] = NSNull() } else { row["spd"] = l.speed >= 0 ? Int((l.speed * 3.6).rounded()) : 0 }
        guard let u = URL(string: cfg.url + "/rest/v1/live_pos?on_conflict=user_id"), let body = try? JSONSerialization.data(withJSONObject: row) else { busy = false; return }
        var r = URLRequest(url: u); r.httpMethod = "POST"; r.httpBody = body; r.timeoutInterval = 15
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue(cfg.key, forHTTPHeaderField: "apikey")
        r.setValue("Bearer " + cfg.tok, forHTTPHeaderField: "Authorization")
        r.setValue("resolution=merge-duplicates,return=minimal", forHTTPHeaderField: "Prefer")
        URLSession.shared.dataTask(with: r) { [weak self] _, resp, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.busy = false
                let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                if code == 401 { self.lastSentAt = .distantPast; if self.js != nil { self.refresh() } }
                else if !(200..<300).contains(code) { self.lastSentAt = .distantPast }
            }
        }.resume()
    }

    /// Calls a database function as the signed-in rider (e.g. dm_mark_delivered when a message push arrives with
    /// the app closed). Uses the saved sign-in only while it is still valid; never renews it here, because renewing
    /// while the page is asleep could sign the page out.
    func rpc(_ name: String, _ done: @escaping () -> Void) {
        guard !cfg.uid.isEmpty, !cfg.tok.isEmpty, cfg.exp == 0 || Date().timeIntervalSince1970 < cfg.exp - 30,
              let u = URL(string: cfg.url + "/rest/v1/rpc/" + name) else { done(); return }
        var r = URLRequest(url: u); r.httpMethod = "POST"; r.httpBody = Data("{}".utf8); r.timeoutInterval = 20
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue(cfg.key, forHTTPHeaderField: "apikey")
        r.setValue("Bearer " + cfg.tok, forHTTPHeaderField: "Authorization")
        URLSession.shared.dataTask(with: r) { _, _, _ in DispatchQueue.main.async { done() } }.resume()
    }

    /// Reads from the database as the signed-in rider (the CarPlay Live map: who is riding nearby). A token that is about to run
    /// out is renewed first, but only while the page exists to take the new one (same rule as fix()).
    func get(_ path: String, _ done: @escaping ([[String: Any]]?) -> Void) {
        guard !cfg.uid.isEmpty, !cfg.tok.isEmpty, let u = URL(string: cfg.url + "/rest/v1/" + path) else { done(nil); return }
        if cfg.exp > 0 && Date().timeIntervalSince1970 > cfg.exp - 60 {
            if js != nil { refresh() }
            done(nil); return
        }
        var r = URLRequest(url: u); r.timeoutInterval = 15
        r.setValue(cfg.key, forHTTPHeaderField: "apikey")
        r.setValue("Bearer " + cfg.tok, forHTTPHeaderField: "Authorization")
        URLSession.shared.dataTask(with: r) { data, resp, _ in
            let ok = (200..<300).contains((resp as? HTTPURLResponse)?.statusCode ?? 0)
            let rows = ok ? (data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [[String: Any]]) : nil
            DispatchQueue.main.async { done(rows) }
        }.resume()
    }
    var myId: String { cfg.uid }
    var signedIn: Bool { !cfg.uid.isEmpty && !cfg.tok.isEmpty }

    /// Renews the sign-in (only needed when a locked ride outlasts the token, about an hour).
    private func refresh() {
        guard !refreshing, !cfg.rt.isEmpty, let u = URL(string: cfg.url + "/auth/v1/token?grant_type=refresh_token"),
              let body = try? JSONSerialization.data(withJSONObject: ["refresh_token": cfg.rt]) else { return }
        refreshing = true
        let old = cfg.rt
        var r = URLRequest(url: u); r.httpMethod = "POST"; r.httpBody = body; r.timeoutInterval = 20
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue(cfg.key, forHTTPHeaderField: "apikey")
        URLSession.shared.dataTask(with: r) { [weak self] data, resp, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.refreshing = false
                guard (resp as? HTTPURLResponse)?.statusCode == 200, let data,
                      let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let at = o["access_token"] as? String, let rt = o["refresh_token"] as? String else { return }
                self.cfg.tok = at; self.cfg.rt = rt
                if let e = o["expires_at"] as? Double { self.cfg.exp = e }
                else if let e = o["expires_at"] as? Int { self.cfg.exp = Double(e) }
                else if let i = o["expires_in"] as? Double { self.cfg.exp = Date().timeIntervalSince1970 + i }
                if var b = UserDefaults.standard.dictionary(forKey: Self.saveKey) {
                    b["tok"] = at; b["rt"] = rt; b["exp"] = self.cfg.exp; UserDefaults.standard.set(b, forKey: Self.saveKey)
                }
                // Hand the new sign-in to the page before it wakes, so it never reuses the old one.
                guard !self.cfg.sk.isEmpty, let sd = try? JSONSerialization.data(withJSONObject: o), let s = String(data: sd, encoding: .utf8),
                      let kd = try? JSONSerialization.data(withJSONObject: [self.cfg.sk, old]), let k = String(data: kd, encoding: .utf8) else { return }
                self.js?("(function(a,n){try{var k=a[0],o=JSON.parse(localStorage.getItem(k)||'null');if(!o||o.refresh_token!==a[1])return;" +
                         "for(var f in n){if(f==='user'&&!('user' in o))continue;o[f]=n[f]}if(!o.expires_at&&n.expires_in)o.expires_at=Math.floor(Date.now()/1000)+n.expires_in;" +
                         "localStorage.setItem(k,JSON.stringify(o));window.__PLN&&__PLN.onSession&&__PLN.onSession()}catch(e){}})(\(k),\(s))")
            }
        }.resume()
    }
}
