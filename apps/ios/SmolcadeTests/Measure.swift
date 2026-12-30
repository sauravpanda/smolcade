import WebKit
import XCTest

@testable import Smolcade

/// How fast the largest game starts and runs. Takes 25 seconds, so only on request:
/// TEST_RUNNER_MEASURE=1 apps/ios/build.sh --test NAME
@MainActor
final class Measure: XCTestCase {
    func testSmolony() async throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["MEASURE"] == "1")
        let game = try XCTUnwrap(Game.all.first { $0.name == "smolony" })
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let begin = ContinuousClock.now
        let page = GameController(game: game, seed: 1)
        scene.windows.first?.rootViewController = page
        while (try? await page.web.evaluateJavaScript("smolcadeApp.frames > 1") as? Bool) != true {
            guard ContinuousClock.now - begin < .seconds(60) else { return XCTFail("It did not start.") }
            try await Task.sleep(for: .milliseconds(20))
        }
        let start = ContinuousClock.now - begin
        // Touches the title to begin, then times each frame and the work in it.
        let result = try await page.web.callAsyncJavaScript(
            """
            Element.prototype.setPointerCapture = () => {};
            const touch = (type) => document.getElementById("stage").dispatchEvent(
              new PointerEvent(type, { pointerId: 1, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true }));
            touch("pointerdown");
            await new Promise((done) => setTimeout(done, 200));
            touch("pointerup");
            const inner = window.requestAnimationFrame;
            const times = [], work = [];
            window.requestAnimationFrame = (callback) => inner((now) => {
              const start = performance.now();
              callback(now);
              times.push(now);
              work.push(performance.now() - start);
            });
            await new Promise((done) => setTimeout(done, 20000));
            window.requestAnimationFrame = inner;
            const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => a - b);
            work.sort((a, b) => a - b);
            const at = (list, share) => list[Math.floor(list.length * share)].toFixed(1);
            const seconds = (times.at(-1) - times[0]) / 1000;
            return `${(gaps.length / seconds).toFixed(1)} frames per second over ${seconds.toFixed(0)} s; ` +
              `ms between frames: median ${at(gaps, 0.5)}, 99% ${at(gaps, 0.99)}, most ${gaps.at(-1).toFixed(0)}; ` +
              `ms of work in a frame: median ${at(work, 0.5)}, 99% ${at(work, 0.99)}`;
            """, contentWorld: .page)
        print("MEASURED Smolony: first picture after \(start); \(result ?? "nothing")")
    }
}
