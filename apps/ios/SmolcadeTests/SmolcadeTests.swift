import WebKit
import XCTest

@testable import Smolcade

@MainActor
final class SmolcadeTests: XCTestCase {
    // MARK: Files

    private func bundledFiles() throws -> [String] {
        let root = WebFiles.folder.resolvingSymlinksInPath().path + "/"
        let all = try XCTUnwrap(
            FileManager.default.enumerator(at: WebFiles.folder, includingPropertiesForKeys: [.isRegularFileKey]))
        return try all.compactMap { $0 as? URL }
            .filter { try $0.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true }
            .map { String($0.resolvingSymlinksInPath().path.dropFirst(root.count)) }
    }

    /// Asks as a page does, so this also covers what WebKit makes of the answers.
    func testEveryFileIsServedWithItsType() async throws {
        let files = try bundledFiles()
        XCTAssertTrue(files.contains("smolcade_web.wasm") && files.contains("play.html"), "\(files)")
        let page = try await openGame("pong")
        let expected = [
            "css": "text/css", "html": "text/html", "jpg": "image/jpeg", "js": "text/javascript",
            "json": "application/json", "lua": "text/plain", "png": "image/png", "wasm": "application/wasm",
        ]
        for file in files {
            let answer = try await page.web.callAsyncJavaScript(
                """
                const response = await fetch(new URL(file, location));
                const { byteLength } = await response.arrayBuffer();
                return [response.status, response.headers.get("Content-Type").split(";")[0], byteLength];
                """, arguments: ["file": file], contentWorld: .page)
            let parts = try XCTUnwrap(answer as? [Any])
            let size = try Data(contentsOf: WebFiles.folder.appending(path: file)).count
            XCTAssertEqual(parts[0] as? Int, 200, file)
            XCTAssertEqual(parts[1] as? String, expected[(file as NSString).pathExtension] ?? "a known type", file)
            XCTAssertEqual(parts[2] as? Int, size, file)
        }
    }

    func testOtherFilesAreNotServed() {
        for path in ["missing.lua", "../Info.plist", "../web/../Info.plist", ""] {
            XCTAssertEqual(WebFiles.response(to: WebFiles.address(path)).0.statusCode, 404, path)
        }
    }

    func testAPageCannotReachTheInternet() async throws {
        let page = try await openGame("pong")
        // The policy refuses it before anything is sent, so this is the same without a network.
        let refused = try await page.web.callAsyncJavaScript(
            """
            const report = new Promise((done) =>
              document.addEventListener("securitypolicyviolation", (event) => done(event.effectiveDirective)));
            await fetch("https://example.com/").catch(() => {});
            return report;
            """, contentWorld: .page)
        XCTAssertEqual(refused as? String, "connect-src")
    }

    // MARK: Games

    func testEveryGameHasAPicture() {
        XCTAssertFalse(Game.all.isEmpty)
        for game in Game.all {
            let path = WebFiles.folder.appending(path: "pictures/\(game.picture ?? "-")").path
            XCTAssertNotNil(UIImage(contentsOfFile: path), "\(game.name) needs a picture in crates/web/games.js")
        }
    }

    func testEveryGameStartsAndRuns() async throws {
        for game in Game.all {
            let page = try await openGame(game.name)
            try await Task.sleep(for: .seconds(1))
            let frames = try await number("smolcadeApp.frames", in: page)
            XCTAssertGreaterThan(frames, 1, game.name)
            let error = try await page.web.evaluateJavaScript("document.getElementById('error').textContent") as? String
            XCTAssertEqual(error, "", game.name)
        }
    }

    func testEachLoadHasANewSeed() async throws {
        let script = "Number(document.getElementById('screen').dataset.seed)"
        let fixed = try await number(script, in: openGame("smolony"))
        XCTAssertEqual(fixed, 1)
        let first = try await number(script, in: openGame("smolony", seed: nil))
        let second = try await number(script, in: openGame("smolony", seed: nil))
        XCTAssertNotEqual(first, second)
    }

    func testPauseStopsTheGame() async throws {
        let page = try await openGame("pong")
        page.pause()
        try await Task.sleep(for: .milliseconds(300))
        let before = try await number("smolcadeApp.frames", in: page)
        try await Task.sleep(for: .milliseconds(700))
        let after = try await number("smolcadeApp.frames", in: page)
        XCTAssertEqual(before, after)
        page.resume()
        try await wait("the game to go on") { try await self.number("smolcadeApp.frames", in: page) > after }
    }

    /// iOS ends the process that runs the page when memory is short.
    func testStartAgainAfterThePageWasEnded() async throws {
        let page = try await openGame("pong")
        // Not a public function, so only the tests may use it.
        page.web.perform(NSSelectorFromString("_killWebContentProcess"))
        try await wait("the app to notice") { page.isPaused }
        page.restart()
        XCTAssertFalse(page.isPaused)
        try await wait("the game to run again") { try await self.number("smolcadeApp.frames", in: page) > 5 }
    }

    // MARK: Helpers

    /// Shows the game in the app's window and waits until it has drawn something.
    private func openGame(_ name: String, seed: UInt32? = 1) async throws -> GameController {
        let game = try XCTUnwrap(Game.all.first { $0.name == name })
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let page = GameController(game: game, seed: seed)
        scene.windows.first?.rootViewController = page
        try await wait("\(name) to start") {
            try await self.number("Number(document.getElementById('screen')?.width > 0 && smolcadeApp.frames > 1)", in: page) == 1
        }
        return page
    }

    private func number(_ script: String, in page: GameController) async throws -> Int {
        try await page.web.evaluateJavaScript(script) as? Int ?? 0
    }

    private func wait(_ what: String, until done: () async throws -> Bool) async throws {
        for _ in 0..<300 {
            // A page that is still loading answers with an error.
            if (try? await done()) == true { return }
            try await Task.sleep(for: .milliseconds(100))
        }
        XCTFail("Waited 30 s for \(what)")
        throw CancellationError()
    }
}
