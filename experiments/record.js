// Added to the player page by real-browsers.mjs. Records what the page feeds
// the engine and reports it once a second. The player itself is unchanged.
{
  const inputs = [];
  let seed = 1;
  const errors = [];
  let core = null;
  let frames = [];
  let gestures = {};
  let sent = 0;

  addEventListener("error", (event) => errors.push(event.message));
  addEventListener("unhandledrejection", (event) => errors.push(String(event.reason)));
  for (const level of ["error", "warn"]) {
    const log = console[level];
    console[level] = (...args) => {
      errors.push(`${level}: ${args.join(" ")}`);
      log.apply(console, args);
    };
  }
  const count = (event) => {
    const name = `${event.pointerType ?? "key"} ${event.type}${event.isTrusted ? "" : " (script)"}`;
    gestures[name] = (gestures[name] ?? 0) + 1;
  };
  for (const type of ["pointerdown", "pointerup", "pointercancel", "keydown", "keyup"]) {
    addEventListener(type, count, true);
  }

  const instantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = async (...args) => {
    const { instance, module } = await instantiate.apply(WebAssembly, args);
    core = instance.exports;
    const tick = (buttons, pointing, x, y) => {
      inputs.push(pointing ? [buttons, x, y] : [buttons]);
      return core.tick(buttons, pointing, x, y);
    };
    // A new game starts a new record.
    const load = (length, newSeed) => {
      seed = Number(newSeed);
      inputs.length = sent = 0;
      return core.load(length, newSeed);
    };
    return { module, instance: { exports: { ...core, tick, load } } };
  };

  const frame = (now) => {
    frames.push(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // The on-screen buttons that overlap the picture or leave the window.
  const covered = () => {
    const picture = document.getElementById("screen").getBoundingClientRect();
    return [...document.querySelectorAll("#pad button, #actions button, #back a")]
      .filter((element) => {
        const { left, right, top, bottom, width } = element.getBoundingClientRect();
        if (width === 0) return false;
        const apart =
          right <= picture.left || left >= picture.right ||
          bottom <= picture.top || top >= picture.bottom;
        const outside = left < 0 || top < 0 || right > innerWidth || bottom > innerHeight;
        return !apart || outside;
      })
      .map((element) => element.textContent);
  };

  const report = async () => {
    const canvas = document.getElementById("screen");
    const { left, top, width, height } = canvas.getBoundingClientRect();
    core?.hash();
    const hash =
      core && new TextDecoder().decode(new Uint8Array(core.memory.buffer, core.text_ptr(), core.text_len()));
    const gaps = frames.slice(1).map((time, i) => time - frames[i]);
    const body = JSON.stringify({
      from: sent,
      seed,
      inputs: inputs.slice(sent),
      hash,
      time: performance.now(),
      frames: gaps.length,
      longestFrame: Math.max(0, ...gaps),
      visible: document.visibilityState === "visible",
      focused: document.hasFocus(),
      window: [innerWidth, innerHeight, devicePixelRatio],
      canvas: [canvas.width, canvas.height],
      box: [left, top, width, height],
      covered: covered(),
      moved: [scrollX, scrollY, visualViewport.scale],
      gestures,
      message: document.getElementById("error").textContent,
      errors: errors.splice(0),
    });
    frames = frames.slice(-1);
    gestures = {};
    sent = inputs.length;
    await fetch("/play" + location.search, { method: "POST", body }).catch(() => {});
  };
  setInterval(report, 1000);

  // With `&keys`, holds up and down in turn, for browsers a tool cannot type in.
  if (new URLSearchParams(location.search).has("keys")) {
    const press = (type, code) =>
      dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
    let down = "ArrowUp";
    setInterval(() => {
      press("keyup", down);
      down = down === "ArrowUp" ? "ArrowDown" : "ArrowUp";
      press("keydown", down);
    }, 700);
  }
}
