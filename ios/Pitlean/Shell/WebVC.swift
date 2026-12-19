import UIKit
import WebKit
import Network
import CoreLocation

final class WebVC: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    /// only used if a build ever ships without the bundled web app (ios/scripts/bundle-web.sh)
    static let remote = URL(string: "https://pitlean.com/")!
    private static let kLocal = "pl.web.local"

    private var web: WKWebView!
    private let geo = NativeGPS.shared
    private let live = LiveShare.shared
    private var bridgeJS = ""
    private var ucc: WKUserContentController!
    private let offline = UIView()
    private var loadedOnce = false

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let bg = UIColor(red: 0.02, green: 0.02, blue: 0.024, alpha: 1)
        view.backgroundColor = bg

        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.applicationNameForUserAgent = "Version/18.0 Mobile/15E148 Safari/604.1 PitleanApp/" +
            (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0") +
            "." + (Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "0")
        cfg.websiteDataStore = .default()
        // the web app's files come from inside the app (WebAssets: offline, kept up to date from pitlean.com).
        // No WKAppBoundDomains any more: they were only there for pitlean.com's service worker.
        cfg.setURLSchemeHandler(WebAssets.shared, forURLScheme: WebAssets.scheme)
        ucc = WKUserContentController()
        if let u = Bundle.main.url(forResource: "Bridge", withExtension: "js"), let js = try? String(contentsOf: u, encoding: .utf8) { bridgeJS = js }
        scripts()
        ucc.add(WeakHandler(self), name: "pl")
        cfg.userContentController = ucc

        web = WKWebView(frame: view.bounds, configuration: cfg)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = bg
        web.scrollView.backgroundColor = bg
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = false
        web.navigationDelegate = self
        web.uiDelegate = self
        web.hideKeyboardAccessoryBar()
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        view.addSubview(web)
        buildOffline()

        geo.deliver = { [weak self] fixes in self?.send(fixes) }
        geo.bgFix = { [weak self] l in self?.live.fix(l); RideLiveActivity.shared.backgroundFix(l) }
        RideLiveActivity.shared.js = { [weak self] js in self?.run(js) }
        RideLiveActivity.shared.launch(riding: geo.isRiding || geo.rideInfo != nil)
        NotificationCenter.default.addObserver(self, selector: #selector(openLink(_:)), name: .plOpenURL, object: nil)
        live.js = { [weak self] js in self?.web.evaluateJavaScript(js) }
        geo.denied = { [weak self] in self?.web.evaluateJavaScript("window.__PLN&&__PLN.err(1,'Location is off for Pitlean')") }

        NotificationCenter.default.addObserver(self, selector: #selector(active), name: UIApplication.didBecomeActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(background), name: UIApplication.didEnterBackgroundNotification, object: nil)
        start()
        Push.shared.web = self
    }

    // MARK: opening the app

    private var migrating = false
    private var importJSON: String?
    private var runsLocal: Bool { UserDefaults.standard.bool(forKey: Self.kLocal) }

    /// Opens the app from the files on the phone (pitlean-app://app/, works offline). The first time, what the old
    /// version kept for pitlean.com in the web view (sign-in, rides not synced yet, settings) is copied over first,
    /// so nothing is lost; with no internet for that copy, the offline screen waits for a connection.
    private func start() {
        guard WebAssets.shared.hasBundle else { web.load(URLRequest(url: Self.remote)); return }
        if runsLocal || importJSON != nil { return openLocal() }
        WKWebsiteDataStore.default().fetchDataRecords(ofTypes: [WKWebsiteDataTypeLocalStorage]) { [weak self] recs in
            guard let self else { return }
            if recs.contains(where: { $0.displayName.contains("pitlean") }) {
                self.migrating = true
                self.web.load(URLRequest(url: URL(string: "https://pitlean.com/privacy.html")!))
            } else {
                UserDefaults.standard.set(true, forKey: Self.kLocal)
                self.openLocal()
            }
        }
    }

    private func openLocal() { scripts(); web.load(URLRequest(url: WebAssets.home)) }

    /// The bridge, plus what the page must know before its own scripts run: a ride the app kept recording
    /// (window.__PLN_RIDE -> __PLN.ride). Refreshed before every page load.
    private func scripts() {
        ucc.removeAllUserScripts()
        // first launch of the app-inside-the-phone: what the old version kept on pitlean.com, copied in before
        // the page's own scripts read it
        if let j = importJSON {
            ucc.addUserScript(WKUserScript(source: "(function(d){try{if(localStorage.getItem('__plmig'))return;for(var i=0;i<d.length;i++)localStorage.setItem(d[i][0],d[i][1]);localStorage.setItem('__plmig','1')}catch(e){}})(\(j));",
                                           injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        var pre = "window.__PLN_RIDE=null;"
        if let r = geo.rideInfo, let d = try? JSONSerialization.data(withJSONObject: r), let s = String(data: d, encoding: .utf8) { pre = "window.__PLN_RIDE=\(s);" }
        ucc.addUserScript(WKUserScript(source: pre + bridgeJS, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    private var permsStarted = false
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !permsStarted else { return }
        permsStarted = true
        // all permissions once, at the first launch (location -> Always -> notifications -> camera)
        Permissions.shared.runFirstLaunch {}
    }

    /// Runs JS in the page once it has loaded (pushes that arrive before that wait).
    private var pageReady = false
    private var queued: [String] = []
    func run(_ js: String) {
        if pageReady { web.evaluateJavaScript(js) } else { queued.append(js) }
    }

    // MARK: GPS into the page

    private func send(_ fixes: [[String: Double]]) {
        guard !fixes.isEmpty, let d = try? JSONSerialization.data(withJSONObject: fixes), let s = String(data: d, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.__PLN&&__PLN.fix(\(s))")
    }

    /// Back in front: hand over the fixes taken in the background (only into a loaded page, never one that is
    /// still loading; the page also asks for them itself when it becomes visible).
    @objc private func active() {
        geo.becameActive()
        if pageReady { flushGPS() }
        if !loadedOnce && !migrating && !web.isLoading { start() }
    }

    @objc private func background() { geo.enteredBackground() }

    private func flushGPS() {
        geo.flush()
        let d: [String: Any] = ["bg": geo.bgCount, "last": geo.bgLast, "auth": geo.authText, "riding": geo.isRiding]
        if let j = try? JSONSerialization.data(withJSONObject: d), let s = String(data: j, encoding: .utf8) {
            web.evaluateJavaScript("window.__PLN&&(__PLN.diag=\(s))")
        }
    }

    /// a tap on the ride Live Activity (pitlean://ride or pitlean://end): the page shows the ride screen, and for
    /// "End ride" points at the slide-to-stop (a ride is never ended by one tap from the Lock Screen)
    @objc private func openLink(_ n: Notification) {
        guard let u = n.object as? URL, u.scheme == "pitlean" else { return }
        let what = u.host ?? "ride"
        run("window.__PLN&&__PLN.open(\"\(what == "end" ? "end" : "ride")\")")
    }

    // MARK: messages from the page

    func userContentController(_ ucc: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let t = b["t"] as? String else { return }
        switch t {
        case "geo": geo.setWatching((b["on"] as? Int ?? 0) > 0)
        case "geo1": geo.oneShot()
        case "flush": flushGPS()
        case "live": live.configure(b)
        case "rideGet":
            geo.taken = true
            RideLog.read { [weak self] list in
                guard let self, let d = try? JSONSerialization.data(withJSONObject: list), let s = String(data: d, encoding: .utf8) else { return }
                self.web.evaluateJavaScript("window.__PLN&&__PLN.rideData(\(s))")
            }
        case "rideDone": geo.rideDone()
        case "activity": RideLiveActivity.shared.handle(b)
        case "pushAsk": if Permissions.shared.alreadyAsked { Push.shared.ask() } // first launch: asked in the launch sequence
        case "pushClear": Push.shared.clearBadge()
        case "wake":
            let on = (b["n"] as? Int ?? 0) > 0
            UIApplication.shared.isIdleTimerDisabled = on
            geo.setRiding(on)
            if on { adviseAlways() }
        default: break
        }
    }

    /// Ali 10:29Z Dec 17: riders must be told to set Location to Always. With "While Using" iOS shows the blue
    /// location pill instead of the ride Live Activity, and the ride can't carry on in the background properly.
    private var advisedAt = Date.distantPast
    private func adviseAlways() {
        guard geo.authText == "whenInUse", Date().timeIntervalSince(advisedAt) > 600, presentedViewController == nil else { return }
        advisedAt = Date()
        let a = UIAlertController(title: "Set location to Always",
            message: "So Pitlean keeps recording your ride with the screen off or another app open, and shows your ride on the Lock Screen instead of the blue location bubble.\n\nSettings › Location › Always",
            preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Not now", style: .cancel))
        a.addAction(UIAlertAction(title: "Open Settings", style: .default) { _ in
            if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
        })
        present(a, animated: true)
    }

    // MARK: navigation

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.allow) }
        if a.targetFrame?.isMainFrame == true, u.scheme == WebAssets.scheme || (u.host ?? "").hasSuffix("pitlean.com") {
            geo.pageReloading()
            scripts()
        }
        if u.scheme == WebAssets.scheme { return decisionHandler(.allow) }
        let host = u.host ?? ""
        let site = host == "pitlean.com" || host.hasSuffix(".pitlean.com")
        // once the app runs from the phone, pitlean.com links (shared profiles ...) open in Safari like other sites
        let ours = (site && (migrating || !runsLocal)) || host.hasSuffix("supabase.co")
        if u.scheme == "http" || u.scheme == "https" {
            if !ours && (a.navigationType == .linkActivated || a.targetFrame == nil || a.targetFrame?.isMainFrame == true) {
                UIApplication.shared.open(u); return decisionHandler(.cancel)
            }
            return decisionHandler(.allow)
        }
        if ["about", "blob", "data", "javascript"].contains(u.scheme ?? "") { return decisionHandler(.allow) }
        UIApplication.shared.open(u) // mailto:, tel:, instagram:, music links …
        decisionHandler(.cancel)
    }

    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { UIApplication.shared.open(u) }
        return nil
    }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        if migrating, w.url?.scheme == "https" {
            migrating = false
            w.evaluateJavaScript("JSON.stringify(Object.keys(localStorage).map(function(k){return [k,localStorage.getItem(k)]}))") { [weak self] r, _ in
                guard let self else { return }
                self.importJSON = (r as? String) ?? "[]"
                self.openLocal()
            }
            return
        }
        if importJSON != nil, w.url?.scheme == WebAssets.scheme {
            w.evaluateJavaScript("localStorage.getItem('__plmig')") { [weak self] r, _ in
                guard let self, (r as? String) == "1" else { return }
                UserDefaults.standard.set(true, forKey: Self.kLocal)
                self.importJSON = nil
                self.scripts()
            }
        }
        loadedOnce = true; offline.isHidden = true; pageReady = true
        let q = queued; queued = []
        for js in q { w.evaluateJavaScript(js) }
        flushGPS()
        if let t = Push.shared.token { w.evaluateJavaScript("window.__PLN&&__PLN.pushToken(\"\(t)\")") }
        // a ride the app kept going that the page doesn't pick up within 20 s: stop its GPS (points stay kept)
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in
            guard let self, self.geo.resumed, !self.geo.taken else { return }
            self.geo.endKeptRide()
        }
    }
    func webView(_ w: WKWebView, didStartProvisionalNavigation n: WKNavigation!) { pageReady = false }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { failed(e) }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { failed(e) }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    private func failed(_ e: Error) {
        if (e as NSError).code == NSURLErrorCancelled { return }
        migrating = false
        if !loadedOnce { offline.isHidden = false; watchNet() }
    }

    /* first launch with no connection: load as soon as the phone is back online */
    private var net: NWPathMonitor?
    private func watchNet() {
        guard net == nil else { return }
        let m = NWPathMonitor(); net = m
        m.pathUpdateHandler = { [weak self] p in
            guard p.status == .satisfied else { return }
            DispatchQueue.main.async {
                guard let self, !self.offline.isHidden else { return }
                self.net?.cancel(); self.net = nil
                self.offline.isHidden = true; self.start()
            }
        }
        m.start(queue: .global(qos: .utility))
    }

    // MARK: permissions: motion sensors, camera, mic (iOS still asks the rider once for camera/mic)

    func webView(_ w: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.protocol == WebAssets.scheme || origin.host.hasSuffix("pitlean.com") ? .grant : .prompt)
    }

    func webView(_ w: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.protocol == WebAssets.scheme || origin.host.hasSuffix("pitlean.com") ? .grant : .prompt)
    }

    // alert / confirm / prompt from the page
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage msg: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: msg, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage msg: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: msg, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }

    // MARK: offline screen

    private func buildOffline() {
        offline.frame = view.bounds
        offline.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        offline.backgroundColor = view.backgroundColor
        let l = UILabel()
        l.text = "Internet required during testing phase"  // Ali 09:13Z Dec 17
        l.numberOfLines = 0; l.textAlignment = .center; l.textColor = UIColor(white: 0.85, alpha: 1)
        l.font = .systemFont(ofSize: 17, weight: .medium)
        let b = UIButton(type: .system)
        b.setTitle("Try again", for: .normal)
        b.titleLabel?.font = .systemFont(ofSize: 18, weight: .bold)
        b.setTitleColor(.white, for: .normal)
        b.backgroundColor = UIColor(red: 1, green: 0.18, blue: 0.24, alpha: 1)
        b.layer.cornerRadius = 14
        b.contentEdgeInsets = UIEdgeInsets(top: 12, left: 28, bottom: 12, right: 28)
        b.addAction(UIAction { [weak self] _ in self?.offline.isHidden = true; self?.start() }, for: .touchUpInside)
        let st = UIStackView(arrangedSubviews: [l, b])
        st.axis = .vertical; st.spacing = 20; st.alignment = .center
        st.translatesAutoresizingMaskIntoConstraints = false
        offline.addSubview(st)
        NSLayoutConstraint.activate([st.centerXAnchor.constraint(equalTo: offline.centerXAnchor), st.centerYAnchor.constraint(equalTo: offline.centerYAnchor)])
        offline.isHidden = true
        view.addSubview(offline)
    }
}

/// Avoids a retain cycle between the web view and its message handler.
final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(c, didReceive: m) }
}

// Hides the grey "up / down / tick" bar iOS puts above the keyboard in web views.
// WKContentView supplies it through inputAccessoryView; we swap in a subclass that returns nil.
private final class NoAccessoryBar: NSObject {
    @objc var inputAccessoryView: AnyObject? { nil }
}

extension WKWebView {
    func hideKeyboardAccessoryBar() {
        guard let content = scrollView.subviews.first(where: { String(describing: type(of: $0)).hasPrefix("WKContent") }),
              let base: AnyClass = object_getClass(content) else { return }
        let name = "\(NSStringFromClass(base))_PLNoBar"
        var cls: AnyClass? = NSClassFromString(name)
        if cls == nil, let made = objc_allocateClassPair(base, name, 0) {
            let sel = #selector(getter: NoAccessoryBar.inputAccessoryView)
            if let m = class_getInstanceMethod(NoAccessoryBar.self, sel) {
                class_addMethod(made, sel, method_getImplementation(m), method_getTypeEncoding(m))
            }
            objc_registerClassPair(made)
            cls = made
        }
        if let cls = cls { object_setClass(content, cls) }
    }
}
