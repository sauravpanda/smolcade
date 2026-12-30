import SwiftUI
import WebKit

/// Plays one game on the whole screen.
final class GameController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    let game: Game
    private let seed: UInt32?
    private(set) var web: WKWebView!
    private(set) var isPaused = false
    private var pauseView: UIView?
    private let loading = UIActivityIndicatorView(style: .large)
    private let vibration = UIImpactFeedbackGenerator(style: .light)

    /// The tests fix the seed. People get a random one.
    init(game: Game, seed: UInt32? = nil) {
        self.game = game
        self.seed = seed
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
        modalTransitionStyle = .crossDissolve
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        game.hold == .sideways ? .landscape : .allButUpsideDown
    }
    override var prefersStatusBarHidden: Bool { true }
    // The first swipe from an edge goes to the game. Hiding the home bar would switch this off.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { isPaused ? [] : .all }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        loading.color = .white
        loading.center = CGPoint(x: view.bounds.midX, y: view.bounds.midY)
        loading.autoresizingMask = [
            .flexibleTopMargin, .flexibleBottomMargin, .flexibleLeftMargin, .flexibleRightMargin,
        ]
        view.addSubview(loading)
        start()
        let center = NotificationCenter.default
        center.addObserver(
            self, selector: #selector(leaving), name: UIApplication.willResignActiveNotification, object: nil)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = !isPaused
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        UIApplication.shared.isIdleTimerDisabled = false
        // The configuration holds this object, so it would never go away.
        web.configuration.userContentController.removeAllScriptMessageHandlers()
    }

    /// Loads the game afresh.
    private func start() {
        web?.configuration.userContentController.removeAllScriptMessageHandlers()
        web?.removeFromSuperview()
        loading.startAnimating()
        let configuration = WKWebViewConfiguration()
        configuration.preferences.isTextInteractionEnabled = false
        let script = try! String(contentsOf: Bundle.main.url(forResource: "player", withExtension: "js")!, encoding: .utf8)
        configuration.userContentController.addUserScript(
            WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        configuration.userContentController.add(self, name: "app")
        web = .forAppFiles(configuration)
        web.navigationDelegate = self
        web.scrollView.isScrollEnabled = false
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.translatesAutoresizingMaskIntoConstraints = false
        view.insertSubview(web, at: 0)
        // Inside the safe area, so that no notch, island or home bar covers a button.
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: safe.topAnchor),
            web.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
        ])
        web.load(URLRequest(url: WebFiles.address("play.html", game: game.name, seed: seed)))
    }

    // MARK: Pause

    @objc private func leaving() { pause() }

    func pause(stopped: Bool = false) {
        guard !isPaused else { return }
        setPaused(true)
        let panel = PausePanel(
            game: game, stopped: stopped,
            resume: { [weak self] in self?.resume() },
            restart: { [weak self] in self?.restart() },
            leave: { [weak self] in self?.dismiss(animated: true) })
        let host = UIHostingController(rootView: panel)
        host.view.backgroundColor = .clear
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addChild(host)
        view.addSubview(host.view)
        host.didMove(toParent: self)
        pauseView = host.view
    }

    func resume() {
        guard let host = children.first else { return }
        host.willMove(toParent: nil)
        pauseView?.removeFromSuperview()
        host.removeFromParent()
        pauseView = nil
        setPaused(false)
    }

    func restart() {
        start()
        resume()
    }

    private func setPaused(_ on: Bool) {
        isPaused = on
        web.accessibilityElementsHidden = on
        // Fails if the page has not loaded yet; didFinish then does it.
        web.evaluateJavaScript("smolcadeApp.pause(\(on))")
        UIApplication.shared.isIdleTimerDisabled = !on
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }

    // MARK: The page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.body as? String {
        case "pause": pause()
        case "started": loading.stopAnimating()
        case "press": vibration.impactOccurred()
        default: break
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if isPaused { web.evaluateJavaScript("smolcadeApp.pause(true)") }
        vibration.prepare()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.request.url?.scheme == WebFiles.scheme ? .allow : .cancel
    }

    // iOS ends the page's process if memory runs out, often in the background.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if isPaused { resume() }
        pause(stopped: true)
    }
}
