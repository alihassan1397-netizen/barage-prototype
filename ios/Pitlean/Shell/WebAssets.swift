import Foundation
import WebKit
import Network
import CryptoKit

/// Pitlean's web app runs from files inside the iPhone app (Ali 09:55Z Dec 19: "build the native app on the iPhone
/// itself for offline use"). The page is pitlean-app://app/ and every file it asks for is answered here:
///  - the app page (index.html): pitlean.com if it answers within 0.7 s, else the newest copy on the phone
///    (saved from pitlean.com, or the one bundled with this build); a newer page shows on the next launch.
///  - files with ?v= (scripts, styles): never change, so a saved or bundled copy of that exact version is used,
///    otherwise pitlean.com (then saved). Offline with no exact copy: the bundled one, whatever its version.
///  - other files (pictures, fonts, map data): the phone's copy at once, refreshed from pitlean.com in the background.
///  - anything not on the phone (ort/, data/bt/, osm/w/ ...): fetched from pitlean.com and kept.
///  - other methods than GET go straight to pitlean.com.
/// So web changes deployed to pitlean.com still reach the app without a new build, and the app opens with no internet.
final class WebAssets: NSObject, WKURLSchemeHandler {
    static let scheme = "pitlean-app"
    static let home = URL(string: "pitlean-app://app/")!
    static let site = URL(string: "https://pitlean.com/")!
    static let shared = WebAssets()

    private let bundleDir = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)
    private let cacheDir: URL
    private let fm = FileManager.default
    private let session: URLSession
    private let lock = NSLock()
    private var live = Set<ObjectIdentifier>()
    private var online = true
    private let monitor = NWPathMonitor()
    /// "path?query" of every file the bundled index.html names: those bundled files are exactly that version
    private lazy var bundledRefs: Set<String> = {
        guard let d = try? Data(contentsOf: bundleDir.appendingPathComponent("index.html")),
              let html = String(data: d, encoding: .utf8) else { return [] }
        return Set(Self.refs(in: html))
    }()
    private var refreshed = Set<String>()

    var hasBundle: Bool { fm.fileExists(atPath: bundleDir.appendingPathComponent("index.html").path) }

    override init() {
        let base = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        cacheDir = base.appendingPathComponent("web-cache", isDirectory: true)
        let c = URLSessionConfiguration.default
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.timeoutIntervalForRequest = 20
        c.httpAdditionalHeaders = ["User-Agent": "Mozilla/5.0 (iPhone) PitleanApp"]
        session = URLSession(configuration: c)
        super.init()
        // a new build brings a newer bundle: drop what the last build saved
        let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "0"
        if UserDefaults.standard.string(forKey: "pl.web.build") != build {
            try? fm.removeItem(at: cacheDir)
            UserDefaults.standard.set(build, forKey: "pl.web.build")
        }
        try? fm.createDirectory(at: cacheDir, withIntermediateDirectories: true)
        var u = cacheDir; var rv = URLResourceValues(); rv.isExcludedFromBackup = true; try? u.setResourceValues(rv)
        monitor.pathUpdateHandler = { [weak self] p in self?.online = p.status == .satisfied }
        monitor.start(queue: DispatchQueue(label: "pl.web.net"))
    }

    // MARK: WKURLSchemeHandler

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        lock.lock(); live.insert(id); lock.unlock()
        let req = task.request
        guard let url = req.url else { return fail(task, URLError(.badURL)) }
        var path = url.path
        if path.hasPrefix("/") { path.removeFirst() }
        if path.isEmpty { path = "index.html" }
        let query = url.query ?? ""
        let key = query.isEmpty ? path : path + "?" + query

        if (req.httpMethod ?? "GET") != "GET" { return proxy(task, path: path, query: query) }
        if path == "index.html" { return page(task) }

        if let d = cached(key) { reply(task, d, path: path); if query.isEmpty { refresh(key) }; return }
        let bundled = bundleFile(path)
        if let b = bundled, query.isEmpty || bundledRefs.contains(key) {
            reply(task, b, path: path); if query.isEmpty { refresh(key) }; return
        }
        fetch(key) { [weak self] d in
            guard let self else { return }
            if let d { self.reply(task, d, path: path) }
            else if let b = bundled ?? self.bundleFile(path) { self.reply(task, b, path: path) }
            else { self.fail(task, URLError(.notConnectedToInternet)) }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        lock.lock(); live.remove(ObjectIdentifier(task)); lock.unlock()
    }

    // MARK: the app page

    private func page(_ task: WKURLSchemeTask) {
        let saved = cached("index.html") ?? bundleFile("index.html")
        var done = false
        /// last = the network has answered (or there is none): nothing better is coming
        let finish: (Data?, Bool) -> Void = { [weak self] d, last in
            DispatchQueue.main.async {
                guard let self, !done else { return }
                if let d { done = true; self.reply(task, d, path: "index.html") }
                else if let s = saved { done = true; self.reply(task, s, path: "index.html") }
                else if last { done = true; self.fail(task, URLError(.notConnectedToInternet)) }
            }
        }
        if online {
            var r = URLRequest(url: URL(string: "https://pitlean.com/?app=1")!)
            r.setValue("text/html", forHTTPHeaderField: "Accept")
            session.dataTask(with: r) { [weak self] d, resp, _ in
                guard let self else { return }
                if let d, (resp as? HTTPURLResponse)?.statusCode == 200, let html = String(data: d, encoding: .utf8),
                   html.contains("<html") {
                    self.save("index.html", d)
                    self.prefetch(Self.refs(in: html))
                    finish(d, true)
                } else { finish(nil, true) }
            }.resume()
            // Ali 09:07Z Dec 19 "very very slow": never wait long for the network; the newer page shows next launch
            if saved != nil { DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { finish(nil, false) } }
        } else { finish(nil, true) }
    }

    /// keeps every file the newest page names, so the next offline launch has all of them
    private func prefetch(_ refs: [String]) {
        for k in refs where cached(k) == nil && !(bundledRefs.contains(k) && bundleFile(Self.pathOf(k)) != nil) {
            fetch(k) { _ in }
        }
    }

    static func refs(in html: String) -> [String] {
        let re = try! NSRegularExpression(pattern: "(?:src|href)=\"([^\"#:]+)\"")
        var out: [String] = []
        for m in re.matches(in: html, range: NSRange(html.startIndex..., in: html)) {
            guard let r = Range(m.range(at: 1), in: html) else { continue }
            var u = String(html[r])
            if u.hasPrefix("//") { continue }
            if u.hasPrefix("./") { u.removeFirst(2) }
            if u.hasPrefix("/") { u.removeFirst() }
            if !u.isEmpty { out.append(u) }
        }
        return out
    }
    private static func pathOf(_ key: String) -> String { String(key.split(separator: "?", maxSplits: 1).first ?? "") }

    // MARK: network

    private func fetch(_ key: String, _ done: @escaping (Data?) -> Void) {
        guard online, let u = URL(string: key, relativeTo: Self.site) else { return done(nil) }
        session.dataTask(with: u) { [weak self] d, resp, _ in
            guard let self, let d, (resp as? HTTPURLResponse)?.statusCode == 200 else { return DispatchQueue.main.async { done(nil) } }
            self.save(key, d)
            DispatchQueue.main.async { done(d) }
        }.resume()
    }

    /// a file without ?v= was served from the phone: get pitlean.com's current copy for next time (once per launch)
    private func refresh(_ key: String) {
        lock.lock(); let first = refreshed.insert(key).inserted; lock.unlock()
        if first { fetch(key) { _ in } }
    }

    private func proxy(_ task: WKURLSchemeTask, path: String, query: String) {
        guard let u = URL(string: path + (query.isEmpty ? "" : "?" + query), relativeTo: Self.site) else { return fail(task, URLError(.badURL)) }
        var r = URLRequest(url: u.absoluteURL)
        r.httpMethod = task.request.httpMethod
        r.httpBody = task.request.httpBody
        for (k, v) in task.request.allHTTPHeaderFields ?? [:] where k.lowercased() != "origin" { r.setValue(v, forHTTPHeaderField: k) }
        session.dataTask(with: r) { [weak self] d, resp, e in
            DispatchQueue.main.async {
                guard let self else { return }
                guard let h = resp as? HTTPURLResponse else { return self.fail(task, e ?? URLError(.unknown)) }
                self.reply(task, d ?? Data(), path: path, status: h.statusCode,
                           type: h.value(forHTTPHeaderField: "Content-Type"))
            }
        }.resume()
    }

    // MARK: storage

    private func file(_ key: String) -> URL {
        let h = SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined()
        return cacheDir.appendingPathComponent(h)
    }
    private func cached(_ key: String) -> Data? { try? Data(contentsOf: file(key)) }
    private func save(_ key: String, _ d: Data) { try? d.write(to: file(key), options: .atomic) }
    private func bundleFile(_ path: String) -> Data? {
        guard !path.contains("..") else { return nil }
        return try? Data(contentsOf: bundleDir.appendingPathComponent(path))
    }

    // MARK: replies

    private func isLive(_ t: WKURLSchemeTask) -> Bool {
        lock.lock(); defer { lock.unlock() }; return live.contains(ObjectIdentifier(t))
    }
    private func done(_ t: WKURLSchemeTask) { lock.lock(); live.remove(ObjectIdentifier(t)); lock.unlock() }

    private func reply(_ task: WKURLSchemeTask, _ data: Data, path: String, status: Int = 200, type: String? = nil) {
        let run = { [weak self] in
            guard let self, self.isLive(task), let url = task.request.url else { return }
            var body = data, code = status
            var h = ["Content-Type": type ?? Self.mime(path), "Cache-Control": "no-cache", "Access-Control-Allow-Origin": "*",
                     "Accept-Ranges": "bytes"]
            // audio/video ask for byte ranges
            if code == 200, let range = task.request.value(forHTTPHeaderField: "Range"), let r = Self.range(range, data.count) {
                body = data.subdata(in: r)
                code = 206
                h["Content-Range"] = "bytes \(r.lowerBound)-\(r.upperBound - 1)/\(data.count)"
            }
            h["Content-Length"] = String(body.count)
            let resp = HTTPURLResponse(url: url, statusCode: code, httpVersion: "HTTP/1.1", headerFields: h)!
            self.done(task)
            task.didReceive(resp)
            task.didReceive(body)
            task.didFinish()
        }
        if Thread.isMainThread { run() } else { DispatchQueue.main.async(execute: run) }
    }

    private func fail(_ task: WKURLSchemeTask, _ e: Error) {
        let run = { [weak self] in
            guard let self, self.isLive(task) else { return }
            self.done(task)
            task.didFailWithError(e)
        }
        if Thread.isMainThread { run() } else { DispatchQueue.main.async(execute: run) }
    }

    private static func range(_ h: String, _ n: Int) -> Range<Int>? {
        guard n > 0, h.hasPrefix("bytes=") else { return nil }
        let p = h.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false)
        guard p.count == 2 else { return nil }
        var a = Int(p[0]) ?? -1, b = Int(p[1]) ?? (n - 1)
        if a < 0 { a = max(0, n - b); b = n - 1 } // "bytes=-500"
        b = min(b, n - 1)
        guard a <= b else { return nil }
        return a..<(b + 1)
    }

    static func mime(_ path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "geojson": return "application/json"
        case "webmanifest": return "application/manifest+json"
        case "wasm": return "application/wasm"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "gif": return "image/gif"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "mp3": return "audio/mpeg"
        case "m4a": return "audio/mp4"
        case "wav": return "audio/wav"
        case "caf": return "audio/x-caf"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "glb": return "model/gltf-binary"
        case "pbf": return "application/x-protobuf"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
