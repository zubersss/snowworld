import UIKit
import WebKit

/// Holds the one view the game is drawn in, and tells the game what only the phone knows: when it is in front, how warm it is, how much power is left.
final class GameViewController: UIViewController {
    static let ink = UIColor(red: 0.047, green: 0.039, blue: 0.055, alpha: 1)

    private let saves = SaveStore()
    private let haptics = Haptics()
    private let shop = Shop()
    private let ads = Ads()
    private var web: WKWebView?
    private var ears: [NSObjectProtocol] = []
    private var active = true
    private var awake = false
    /// When the page's process was ended by the phone, newest last. Three in two minutes and the game stops trying by itself.
    private var falls: [Date] = []
    private let notice = UIStackView()

    // MARK: the screen

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    /// The first swipe at an edge belongs to the game, so a thumb on the move stick can't leave it by accident.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Self.ink
        view.isMultipleTouchEnabled = true
        listen()
        trade()
        open()
    }

    private func open() {
        web?.removeFromSuperview()
        notice.removeFromSuperview()
        guard let root = Bundle.main.url(forResource: "www", withExtension: nil) else { return show("The game's files are missing. Please install Magus Valley again.", button: nil) }

        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(BundleSchemeHandler(root: root), forURLScheme: BundleSchemeHandler.scheme)
        setup.allowsInlineMediaPlayback = true
        setup.mediaTypesRequiringUserActionForPlayback = []
        setup.allowsAirPlayForMediaPlayback = false
        setup.allowsPictureInPictureMediaPlayback = false
        setup.preferences.isTextInteractionEnabled = false
        setup.dataDetectorTypes = []
        setup.userContentController.add(Messenger(self), name: "valley")
        setup.userContentController.addUserScript(WKUserScript(source: hello(), injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let web = WKWebView(frame: view.bounds, configuration: setup)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = true
        web.backgroundColor = Self.ink
        web.underPageBackgroundColor = Self.ink
        web.scrollView.backgroundColor = Self.ink
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.delaysContentTouches = false
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        web.navigationDelegate = self
        #if DEBUG
        web.isInspectable = true
        #endif
        view.addSubview(web)
        self.web = web
        web.load(URLRequest(url: BundleSchemeHandler.start))
    }

    /// What the page is told before its first line runs.
    private func hello() -> String {
        let info = Bundle.main.infoDictionary ?? [:]
        let facts: [String: Any] = [
            "version": info["CFBundleShortVersionString"] as? String ?? "",
            "build": info["CFBundleVersion"] as? String ?? "",
            "heat": heat(),
            "saver": ProcessInfo.processInfo.isLowPowerModeEnabled,
            "falls": falls.count,
            "arguments": debugArguments(),
            "premium": shop.premium,
            "price": shop.price ?? "",
            "sells": true,
            "ads": true,
            "earned": ads.earned ?? "",
            "pages": page("ValleySupportPage") != nil && page("ValleyPrivacyPage") != nil,
        ]
        let json = (try? JSONSerialization.data(withJSONObject: facts)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        // JSON is JavaScript, apart from two line separators that a script may not hold.
        let kept = saves.read().replacingOccurrences(of: "\u{2028}", with: " ").replacingOccurrences(of: "\u{2029}", with: " ")
        return "window.valleyPhone=\(json);window.valleyPhone.kept=\(kept);"
    }

    private func debugArguments() -> String {
        #if DEBUG
        return ProcessInfo.processInfo.environment["VALLEY_QUERY"] ?? ""
        #else
        return ""
        #endif
    }

    // MARK: Premium, and the one ad

    private func trade() {
        shop.onChange = { [weak self] in
            guard let self else { return }
            self.tell("shop", ["premium": self.shop.premium, "price": self.shop.price ?? "", "state": self.shop.state.rawValue, "word": self.shop.word])
        }
        ads.allowed = { [weak self] in self?.shop.premium == false }
        ads.onState = { [weak self] in self?.tell("ad", ["state": $0]) }
        ads.onEnd = { [weak self] in self?.tell("ad", ["token": $0, "state": $1]) }
        shop.start()
    }

    /// The game's own pages outside the app. Their addresses are set in Config/App.xcconfig once they exist.
    private func page(_ key: String) -> URL? {
        guard let text = Bundle.main.object(forInfoDictionaryKey: key) as? String, let url = URL(string: text), url.scheme == "https" else { return nil }
        return url
    }

    // MARK: what the phone tells

    private func listen() {
        let post = NotificationCenter.default
        let hear: (Notification.Name, @escaping () -> Void) -> Void = { [weak self] name, act in
            self?.ears.append(post.addObserver(forName: name, object: nil, queue: .main) { _ in act() })
        }
        hear(ProcessInfo.thermalStateDidChangeNotification) { [weak self] in self?.tell("heat", self?.heat() ?? 0) }
        hear(.NSProcessInfoPowerStateDidChange) { [weak self] in self?.tell("saver", ProcessInfo.processInfo.isLowPowerModeEnabled) }
        hear(UIApplication.didReceiveMemoryWarningNotification) { [weak self] in self?.tell("memory", true) }
    }

    private func heat() -> Int {
        switch ProcessInfo.processInfo.thermalState {
        case .nominal: return 0
        case .fair: return 1
        case .serious: return 2
        case .critical: return 3
        @unknown default: return 1
        }
    }

    private func tell(_ what: String, _ value: Any, done: (() -> Void)? = nil) {
        guard let web else { done?(); return }
        web.callAsyncJavaScript("return window.valleyHears?.(what, value) ?? null", arguments: ["what": what, "value": value], in: nil, in: .page) { _ in done?() }
    }

    func setActive(_ on: Bool) {
        active = on
        UIApplication.shared.isIdleTimerDisabled = on && awake
        if on { haptics.prepare() } else { haptics.rest() }
        tell("active", on)
    }

    /// The phone gives a few seconds: the game writes down where he stands, and only then is it put to sleep.
    func enterBackground() {
        var job = UIBackgroundTaskIdentifier.invalid
        let end = { [weak self] in
            guard job != .invalid else { return }
            self?.saves.flush()
            UIApplication.shared.endBackgroundTask(job)
            job = .invalid
        }
        job = UIApplication.shared.beginBackgroundTask(withName: "save", expirationHandler: end)
        tell("background", true, done: end)
    }

    // MARK: what the game asks for

    fileprivate func heard(_ body: Any) {
        guard let body = body as? [String: Any], let what = body["what"] as? String else { return }
        switch what {
        case "keep": if let text = body["text"] as? String { saves.write(text) }
        case "feel": if let beats = body["beats"] as? [[Double]] { haptics.play(beats) }
        case "awake":
            awake = body["on"] as? Bool ?? false
            UIApplication.shared.isIdleTimerDisabled = active && awake
        case "shop":
            switch body["do"] as? String {
            case "buy": Task { await shop.buy(over: self) }
            case "restore": Task { await shop.restore() }
            default: Task { await shop.refresh(); await shop.fetch() }
            }
        case "ad":
            let token = body["token"] as? String ?? ""
            switch body["do"] as? String {
            case "load": ads.ready()
            case "show": ads.show(token, over: self)
            case "stop": ads.stop(token)
            case "consent": Task { tell("choices", await ads.choices(over: self)) }
            default: break
            }
        case "spent": ads.spend(body["token"] as? String ?? "")
        case "open":
            if let url = page(body["page"] as? String == "privacy" ? "ValleyPrivacyPage" : "ValleySupportPage") { UIApplication.shared.open(url) }
        case "again": web?.load(URLRequest(url: BundleSchemeHandler.start))
        #if DEBUG
        case "report":
            if let text = body["text"] as? String {
                let at = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("report.json")
                try? text.write(to: at, atomically: true, encoding: .utf8)
            }
        #endif
        default: break
        }
    }

    private func show(_ text: String, button: String?) {
        notice.arrangedSubviews.forEach { $0.removeFromSuperview() }
        notice.axis = .vertical
        notice.alignment = .center
        notice.spacing = 20
        let words = UILabel()
        words.text = text
        words.numberOfLines = 0
        words.textAlignment = .center
        words.textColor = UIColor(red: 0.91, green: 0.89, blue: 0.86, alpha: 1)
        words.font = .preferredFont(forTextStyle: .title3)
        notice.addArrangedSubview(words)
        if let button {
            var look = UIButton.Configuration.bordered()
            look.title = button
            look.baseForegroundColor = words.textColor
            notice.addArrangedSubview(UIButton(configuration: look, primaryAction: UIAction { [weak self] _ in
                self?.falls.removeAll()
                self?.open()
            }))
        }
        notice.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(notice)
        NSLayoutConstraint.activate([
            notice.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            notice.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            notice.widthAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.widthAnchor, multiplier: 0.8),
        ])
    }
}

extension GameViewController: WKNavigationDelegate {
    /// The game stays in its own files. Anything else (the privacy policy, the support page) opens outside, in the browser.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == BundleSchemeHandler.scheme { return decisionHandler(.allow) }
        if action.navigationType == .linkActivated, ["https", "mailto"].contains(url.scheme) { UIApplication.shared.open(url) }
        decisionHandler(url.scheme == "about" || url.scheme == "blob" ? .allow : .cancel)
    }

    /// The phone took the page's memory back. The run is on the disk, so the game opens again where he stood.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        falls = falls.filter { $0.timeIntervalSinceNow > -120 } + [Date()]
        web?.removeFromSuperview()
        web = nil
        if falls.count >= 3 { show("Your iPhone ran out of memory for the valley. Close other apps, then go on. Your run is kept.", button: "Go on") } else { open() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        show("The valley could not be opened. Please try again.", button: "Try again")
    }
}

/// WebKit holds on to whoever listens. This one lets go of the game.
private final class Messenger: NSObject, WKScriptMessageHandler {
    private weak var game: GameViewController?
    init(_ game: GameViewController) { self.game = game }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) { game?.heard(message.body) }
}
