// Pong on the home page, in the real engine. The left part is drawn as a picture, and the right
// part as text, the way `smolcade sim --ascii` prints it. Until someone plays, it plays itself.

const COLUMNS = 64;
const TICK_MS = 1000 / 60;
const byId = (id) => document.getElementById(id);
const [both, canvas, split, pause] = ["both", "live", "split", "pause"].map(byId);

// What `ascii` in crates/core/src/world.rs prints. Pong has no camera and no layers.
function asText({ size, entities }) {
  const cellW = size[0] / COLUMNS;
  const cellH = cellW * 2;
  const grid = Array.from({ length: Math.ceil(size[1] / cellH) }, () => Array(COLUMNS).fill("."));
  for (const { name, x, y, w, h, text } of entities) {
    if (text) {
      const row = grid[Math.floor((y + h / 2) / cellH)];
      const left = Math.round((x + w / 2) / cellW - text.length / 2);
      [...text].forEach((letter, i) => row && left + i in row && (row[left + i] = letter));
      continue;
    }
    grid.forEach((row, r) => {
      if (r * cellH >= y + h || y >= (r + 1) * cellH) return;
      row.forEach((_, c) => {
        if (c * cellW < x + w && x < (c + 1) * cellW) row[c] = name[0];
      });
    });
  }
  return grid;
}

async function run() {
  const { engine, game: folder } = both.dataset;
  const text = async (file) => (await fetch(folder + file)).text();
  const [{ draw }, { loadGame }, wasm, json, lua] = await Promise.all([
    import(`${engine}player.js`),
    import(`${engine}smolcade.js`),
    fetch(`${engine}smolcade_web.wasm`).then((response) => response.arrayBuffer()),
    text("game.json"),
    text("main.lua"),
  ]);
  const game = await loadGame(wasm, json, lua, 3n);
  const art = { font: "mono", pixelated: false, sprites: {}, sheets: new Map(), webgl: false };
  // The engine says what to draw but not the names, which are the letters in the text.
  const names = nameOf(JSON.parse(json).entities);
  const context = canvas.getContext("2d");
  let scene;
  let pointerY = null;
  const keys = new Set();

  function step() {
    const [ball, player] = ["ball", "player"].map((name) => scene.entities.find((e) => names(e) === name));
    let buttons = (keys.has("ArrowUp") ? 1 : 0) | (keys.has("ArrowDown") ? 2 : 0);
    // The engine leaves out what is outside the screen, as the ball is just before a point.
    if (ball && pointerY === null && !buttons && document.activeElement !== canvas) {
      const gap = ball.y - player.y - player.h / 2;
      if (Math.abs(gap) > 8) buttons = gap < 0 ? 1 : 2;
    }
    game.tick(buttons, pointerY === null ? null : [0, pointerY]);
    scene = game.scene();
  }

  function show() {
    draw(canvas, art, scene);
    const [width, height] = [canvas.width, canvas.height];
    const column = Math.round((split.value / 100) * COLUMNS);
    const [cellW, cellH] = [width / COLUMNS, (width / COLUMNS) * 2];
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "#fff";
    context.fillRect(column * cellW, 0, width, height);
    context.font = `700 ${cellH * 0.8}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const grid = asText({ ...scene, entities: scene.entities.map((e) => ({ ...e, name: names(e) })) });
    grid.forEach((row, r) => {
      for (let c = column; c < COLUMNS; c++) {
        context.fillStyle = row[c] === "." ? "#9fb0be" : "#14202b";
        context.fillText(row[c], (c + 0.5) * cellW, (r + 0.5) * cellH);
      }
    });
  }

  scene = game.scene();
  step();
  show();
  canvas.hidden = false;

  let playing = false;
  let seen = true;
  let last = null;
  let owed = 0;
  let asked = 0;
  const frame = (now) => {
    asked = 0;
    owed += last === null ? TICK_MS : Math.min(now - last, 100);
    last = now;
    for (; owed >= TICK_MS; owed -= TICK_MS) step();
    show();
    next();
  };
  const next = () => {
    if (playing && seen && !asked) asked = requestAnimationFrame(frame);
    else if (!playing || !seen) last = null;
  };
  const setPlaying = (on) => {
    playing = on;
    pause.textContent = on ? "Pause" : "Play";
    next();
  };
  pause.disabled = split.disabled = false;
  pause.addEventListener("click", () => setPlaying(!playing));
  split.addEventListener("input", () => {
    both.style.setProperty("--split", `${split.value}%`);
    if (!playing) show();
  });
  // Nothing moves while nobody can see it.
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    next();
  }).observe(canvas);

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const box = canvas.getBoundingClientRect();
    pointerY = Math.max(0, Math.min(180, ((event.clientY - box.top) / box.height) * 180));
  });
  canvas.addEventListener("pointerleave", () => (pointerY = null));
  canvas.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    keys.add(event.key);
  });
  canvas.addEventListener("keyup", (event) => keys.delete(event.key));
  canvas.addEventListener("blur", () => keys.clear());
  setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// Pong's entities by their color, which is what the engine passes on for drawing.
function nameOf(entities) {
  const byColor = Object.entries(entities).filter(([, e]) => !e.text);
  return (drawn) => (drawn.text ? "score" : (byColor.find(([, e]) => (e.color ?? "#ffffff") === drawn.color)?.[0] ?? "?"));
}

// After the page itself, which works without it.
const later = window.requestIdleCallback ?? ((call) => setTimeout(call, 200));
later(() => run().catch((error) => console.warn("The moving picture did not start.", error)));
