import WebKit

/// Serves the files in the app's folder `web` as smolcade://app/. Pages opened from file://
/// cannot use fetch or module scripts.
final class WebFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "smolcade"
    nonisolated static let folder = Bundle.main.bundleURL.appending(path: "web", directoryHint: .isDirectory)

    static let types = [
        "css": "text/css; charset=utf-8",
        "html": "text/html; charset=utf-8",
        "jpg": "image/jpeg",
        "js": "text/javascript; charset=utf-8",
        "json": "application/json",
        "lua": "text/plain; charset=utf-8",
        "png": "image/png",
        "wasm": "application/wasm",
    ]

    /// Pages may only load what is in the app, whatever they ask for.
    private static let policy = [
        "default-src 'none'", "connect-src 'self'", "img-src 'self' data: blob:",
        "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
    ].joined(separator: "; ")

    /// Without a seed, each load of a game starts with a random one.
    static func address(_ path: String, game: String? = nil, seed: UInt32? = nil) -> URL {
        var parts = URLComponents()
        parts.scheme = scheme
        parts.host = "app"
        parts.path = "/" + path
        if let game { parts.queryItems = [URLQueryItem(name: "game", value: game)] }
        if let seed { parts.queryItems?.append(URLQueryItem(name: "seed", value: String(seed))) }
        return parts.url!
    }

    static func response(to url: URL) -> (HTTPURLResponse, Data) {
        let file = folder.appending(path: url.path(percentEncoded: false)).standardizedFileURL
        let inside = file.path.hasPrefix(folder.standardizedFileURL.path + "/")
        let type = types[file.pathExtension]
        let data = inside && type != nil ? try? Data(contentsOf: file, options: .mappedIfSafe) : nil
        let headers = [
            "Content-Type": data == nil ? "text/plain" : type!,
            "Content-Length": String(data?.count ?? 0),
            "Content-Security-Policy": policy,
            "Cache-Control": "no-store",
        ]
        let head = HTTPURLResponse(
            url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        return (head, data ?? Data())
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        // Done at once, so there is never a task left to stop.
        let (head, data) = Self.response(to: url)
        task.didReceive(head)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}
}

extension WKWebView {
    /// A view for the files in the app. It keeps nothing after it is closed.
    static func forAppFiles(_ configuration: WKWebViewConfiguration = .init()) -> WKWebView {
        configuration.setURLSchemeHandler(WebFiles(), forURLScheme: WebFiles.scheme)
        configuration.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.backgroundColor = .black
        view.allowsLinkPreview = false
        #if DEBUG
            view.isInspectable = true
        #endif
        return view
    }
}
