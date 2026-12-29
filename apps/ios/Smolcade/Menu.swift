import SwiftUI
import WebKit

/// The list of games.
final class MenuController: UIHostingController<Menu> {
    init() {
        super.init(rootView: Menu(play: { _ in }, showLicences: {}))
        rootView = Menu(
            play: { [weak self] game in self?.play(game) },
            showLicences: { [weak self] in
                self?.present(UINavigationController(rootViewController: LicencesController()), animated: true)
            })
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        traitCollection.userInterfaceIdiom == .pad ? .all : .allButUpsideDown
    }

    private func play(_ game: Game) {
        guard presentedViewController == nil else { return }
        present(GameController(game: game), animated: true)
    }
}

struct Menu: View {
    let play: (Game) -> Void
    let showLicences: () -> Void
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        GeometryReader { space in
            let wide = space.size.width > space.size.height
            let columns = Array(
                repeating: GridItem(.flexible(), spacing: 16, alignment: .top), count: typeSize.isAccessibilitySize ? 1 : 2)
            ScrollView {
                VStack(spacing: 20) {
                    Image("Wordmark")
                        .accessibilityLabel("Smolcade")
                        .accessibilityAddTraits(.isHeader)
                    let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 20)) : AnyLayout(VStackLayout(spacing: 20))
                    layout {
                        ForEach(Game.all.filter { $0.featured == true }) { card($0, large: true) }
                        LazyVGrid(columns: columns, spacing: 20) {
                            ForEach(Game.all.filter { $0.featured != true }) { card($0, large: false) }
                        }
                    }
                    Button("Licences", action: showLicences)
                        .font(.footnote)
                        .frame(minHeight: 44)
                }
                .frame(maxWidth: wide ? 1100 : 640)
                .padding(.horizontal, 16)
                .padding(.top, 12)
                .frame(maxWidth: .infinity)
            }
        }
        .background(Color("Back").ignoresSafeArea())
    }

    private func card(_ game: Game, large: Bool) -> some View {
        Button { play(game) } label: {
            VStack(alignment: .leading, spacing: 4) {
                picture(game)
                    .aspectRatio(16 / 9, contentMode: .fit)
                    .clipShape(.rect(cornerRadius: 6))
                    .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(.white.opacity(0.18)))
                    .padding(.bottom, 4)
                Text(game.title).font(large ? .title2.bold() : .headline)
                Text(game.about)
                    .font(large ? .subheadline : .footnote)
                    .foregroundStyle(Color(white: 0.75))
                    .fixedSize(horizontal: false, vertical: true)
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(.rect)
        }
        .buttonStyle(CardStyle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(game.title). \(game.about)")
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier(game.name)
    }

    @ViewBuilder private func picture(_ game: Game) -> some View {
        if let name = game.picture,
            let image = UIImage(contentsOfFile: WebFiles.folder.appending(path: "pictures/\(name)").path)
        {
            Image(uiImage: image).resizable()
        } else {
            Color(white: 0.16).overlay(Text(game.title).font(.headline))
        }
    }
}

private struct CardStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(.white)
            .opacity(configuration.isPressed ? 0.6 : 1)
    }
}

/// The licence notices that bundle.mjs collects for everything in the engine.
final class LicencesController: UIViewController, WKNavigationDelegate {
    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Licences"
        navigationItem.rightBarButtonItem = UIBarButtonItem(
            systemItem: .done, primaryAction: UIAction { [weak self] _ in self?.dismiss(animated: true) })
        let web = WKWebView.forAppFiles()
        web.navigationDelegate = self
        view = web
        web.load(URLRequest(url: WebFiles.address("notices.html")))
    }

    // Only this page. Its link to the web list of games closes it, which shows the app's own list.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        let path = action.request.url?.path()
        if path == "/index.html" { dismiss(animated: true) }
        return path == "/notices.html" ? .allow : .cancel
    }
}
