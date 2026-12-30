// The HTML of every page. build.mjs calls these with what it has built.
import { lettersSvg } from "./letters.mjs";

export const SITE = "https://smolcade.com";
const REPO = "https://github.com/sauravpanda/smolcade";
const FACTS = `${REPO}/blob/main/EXPERIMENTS.md`;

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const megabytes = (bytes) => (bytes < 95_000 ? `${Math.ceil(bytes / 1000)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const list = (items, make) => items.map(make).join("\n");

// Only scripts of this site may run. The host adds one of its own to every page, which counts
// visitors and sends the whole address, and that can hold a game that somebody shared.
const OWN_SCRIPTS = `<meta http-equiv="Content-Security-Policy" content="script-src 'self' 'wasm-unsafe-eval'">`;

function head({ title, description, path, share, pages, color = "#ffc62e", extra = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${OWN_SCRIPTS}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<meta name="theme-color" content="${color}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="#14202b" d="M0 0h8v8H0z"/><path fill="#4cc9f0" d="M1 1h2v3H1z"/><path fill="#ffc62e" d="M4 4h1v1H4z"/><path fill="#f72585" d="M5 5h2v2H5z"/></svg>')}">
${path === null ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE}${path}">
<meta property="og:site_name" content="Smolcade">
<meta property="og:type" content="website">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}${share.at}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escape(share.alt)}">
<meta name="twitter:card" content="summary_large_image">`}
<link rel="stylesheet" href="${pages}site.css">
${extra}</head>`;
}

const header = () => `<a class="skip" href="#main">Skip to the content</a>
<header class="top wide">
  <a class="logo" href="/" aria-label="Smolcade, home page">${lettersSvg("Smolcade", "letters")}</a>
  <nav aria-label="Site">
    <a href="/#games">Games</a>
    <a href="/#start">Quick start</a>
    <a href="${REPO}">GitHub</a>
  </nav>
</header>`;

const footer = () => `<footer class="bottom">
  <div class="wide">
    <p>Smolcade is early. The format of games can still change, and there is no sound yet.</p>
    <p>This site sets no cookies and counts nobody.</p>
    <nav aria-label="More">
      <a href="${REPO}">Source code</a>
      <a href="${REPO}/blob/main/GAMES.md">Manual</a>
      <a href="${FACTS}">Experiments</a>
      <a href="/notices">Licence notices</a>
    </nav>
  </div>
</footer>`;

const picture = (game, i, { sizes, lazy = true, alt = game.shots[i].alt }) => {
  const at = `${game.pictures}${i + 1}`;
  return `<img src="${at}.webp" srcset="${at}-small.webp 640w, ${at}.webp 1280w" sizes="${sizes}" width="1280" height="${Math.round((1280 * game.size[1]) / game.size[0])}" alt="${escape(alt)}"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'} decoding="async">`;
};

// What the styles need to know about a game. A picture that is not wide is cut to a wide one in lists.
const look = ({ color, focus = 0, size, background = "#101820" }) =>
  `--ground: ${color}; --focus: ${focus * 100}%; --ratio: ${(size[0] / size[1]).toFixed(4)}; --back: ${background}`;

const FINDINGS = [
  ["The same input always gives the same game.", "We ran 100 games of Pong ten times each. 0 of 900 reruns differed.", "On one Mac, with one game.", "1-does-the-same-game-always-replay-the-same-way"],
  ["It needs no screen.", "An hour of Pong takes about half a second to simulate.", "Pong is tiny, so bigger games are slower.", "2-how-fast-is-it"],
  ["Errors say what to do.", "We made 1,000 typos in names. Every error gave the right line and listed the valid names.", "Its guess of the one right name was correct 76% of the time.", "4-do-error-messages-help-fix-typos"],
  ["Scripts can play whole matches.", "Smolony was balanced with 420 matches between scripts at three levels of skill and the computer.", "That says nothing about whether it is fun.", "22-smolony-with-packs-of-shipments"],
  ["The browser plays the same game.", "In Firefox, in Safari on a Mac and in two iPhone simulators, 400 of 400 games ended as they did natively.", "No real phone has been tested yet.", "12-real-browsers"],
];

const command = (id, text) => `<div class="command"><pre id="${id}" tabindex="0"><code>${escape(text)}</code></pre><button type="button" data-copy="${id}" hidden>Copy</button></div>`;

export function homePage({ engine, pages, games }) {
  const pong = games.find(({ name }) => name === "pong");
  const [first, ...others] = games;
  const description = "A small 2D game engine built for AI agents to write games with. Play the games in your browser.";
  const preload = `<script type="module" src="${pages}home.js"></script>\n<script type="module" src="${pages}copy.js"></script>\n`;
  return `${head({
    title: "Smolcade: a small game engine for AI agents", description, path: "/", pages, extra: preload,
    share: { at: `${first.pictures}share.jpg`, alt: `${first.title}: ${first.shots[0].alt}` },
  })}
<body>
<div class="ground" style="--ground: #ffc62e">
${header()}
<main id="main">
<section class="hero wide">
  <h1>A small 2D game engine built for AI agents to write games with</h1>
  <p class="lead">A game is text, so an agent can write it, play it and check it without a screen. You play the same game in your browser.</p>
  <div class="both" id="both" data-engine="${engine}" data-game="${pong.at}" style="--split: 50%">
    <div class="screen">
      ${picture(pong, 0, { sizes: "(min-width: 1180px) 1100px, 95vw", lazy: false, alt: "Pong, drawn as a picture on the left and as text on the right" })}
      <canvas id="live" width="1280" height="720" tabindex="0" role="application" aria-label="Pong. The Up and Down arrows move the left paddle." hidden></canvas>
    </div>
    <div class="under">
      <span>What you see</span>
      <input type="range" id="split" min="0" max="100" value="50" aria-label="How much of the game to show as a picture" disabled>
      <span>What an agent reads</span>
    </div>
    <p class="hint"><button type="button" id="pause" disabled>Pause</button> <span>This is Pong, running in the real engine. <span class="mouse">Point at it to take the left paddle.</span><a class="finger" href="/games/pong/play">Play it</a></span></p>
  </div>
</section>
</div>

<section class="games wide" id="games" aria-labelledby="games-title">
  <h2 id="games-title">Play the games</h2>
  <ul class="shelf">
${list([first, ...others], (game, i) => `    <li style="${look(game)}">
      <a href="/games/${game.name}">
        ${picture(game, 0, { sizes: i ? "(min-width: 760px) 46vw, 95vw" : "(min-width: 1180px) 1100px, 95vw", alt: "" })}
        <span class="label"><strong>${escape(game.title)}</strong><span>${escape(game.line)}</span></span>
      </a>
    </li>`)}
  </ul>
  <p>AI agents wrote these games and their tests, and made their pictures.</p>
</section>

<section class="dark" id="why" aria-labelledby="why-title">
  <div class="wide">
    <h2 id="why-title">What we measured</h2>
    <dl class="findings">
${list(FINDINGS, ([claim, result, limit, anchor]) => `      <div><dt>${claim}</dt><dd>${result} <span class="limit">${limit}</span> <a href="${FACTS}#${anchor}" aria-label="How we tested: ${claim}">How we tested</a></dd></div>`)}
    </dl>
    <div class="unproven">
      <h3>What we have not shown</h3>
      <p>That agents do better with Smolcade than with another engine. In our latest small test against Phaser, both made about as many correct games, and Smolcade used <a href="${FACTS}#15-fourth-pilot-14-new-and-longer-games">20% more tokens</a>.</p>
    </div>
  </div>
</section>

<section class="start wide" id="start" aria-labelledby="start-title">
  <h2 id="start-title">Quick start</h2>
  <ol>
    <li>
      <h3>Install the command</h3>
      <p>You need <a href="https://rustup.rs">Rust</a> 1.88 or newer and a C compiler.</p>
      ${command("install", "cargo install --git https://github.com/sauravpanda/smolcade smolcade")}
    </li>
    <li>
      <h3>Give your agent the manual and an idea</h3>
      <p><a href="${REPO}/blob/main/GAMES.md">GAMES.md</a> is one page, and all it has to read.</p>
      ${command("prompt", "Read https://github.com/sauravpanda/smolcade/blob/main/GAMES.md\nWrite a game in games/snake where a snake eats apples and grows.\nWrite tests for it, and run `smolcade check games/snake`\nuntil everything passes.")}
    </li>
    <li>
      <h3>Look at the result as text</h3>
      <p>The agent can do this too, after any input.</p>
      ${command("look", "smolcade sim games/snake --ticks 60 --input right:15 --ascii")}
    </li>
  </ol>
  <p>The <a href="${REPO}#quick-start">README</a> has a whole game to copy, and says how to play your own in a browser.</p>
</section>
</main>
${footer()}
</body>
</html>
`;
}

const controlsTable = ({ title, controls }) => `<div class="table" tabindex="0" role="region" aria-label="Controls of ${escape(title)}"><table>
  <thead><tr><th scope="col">Action</th><th scope="col" class="keys">Keys and mouse</th><th scope="col">Touch</th></tr></thead>
  <tbody>
${list(controls, ([action, keys, touch]) => `    <tr><th scope="row">${escape(action)}</th><td class="keys">${escape(keys)}</td><td>${escape(touch)}</td></tr>`)}
  </tbody>
</table></div>`;

const extraPart = ({ title, text, code, codeSays, link: [says, file] }) => `  <section class="extra" aria-labelledby="extra">
    <div>
      <h2 id="extra">${escape(title)}</h2>
${list(text, (paragraph) => `      <p>${paragraph}</p>`)}
      <p><a href="${REPO}/blob/main/${file}">${escape(says)}</a></p>
    </div>
    <figure>
      <figcaption>${escape(codeSays)}</figcaption>
      <pre tabindex="0"><code>${escape(code)}</code></pre>
    </figure>
  </section>

`;

export function gamePage({ pages, games, wasmBytes }, game) {
  const others = games.filter((other) => other !== game);
  const play = `/games/${game.name}/play`;
  return `${head({
    title: `${game.title}: play it in your browser - Smolcade`, description: `${game.line} ${game.about}`,
    path: `/games/${game.name}`, color: game.color, pages,
    share: { at: `${game.pictures}share.jpg`, alt: `${game.title}: ${game.shots[0].alt}` },
  })}
<body class="ground" style="${look(game)}">
${header()}
<main id="main" class="game wide">
  <h1>${lettersSvg(game.title, "letters")}<span class="hidden">${escape(game.title)}</span></h1>
  <div class="pitch">
    <p class="lead">${escape(game.line)}</p>
    <a class="play" href="${play}">Play</a>
  </div>
  <a class="large" href="${play}" tabindex="-1" aria-hidden="true">${picture(game, 0, { sizes: "(min-width: 1180px) 1100px, 95vw", lazy: false })}</a>

  <div class="columns">
    <section aria-labelledby="about">
      <h2 id="about">The game</h2>
      <p>${escape(game.about)}</p>
      <dl class="facts">
        <div><dt>How long</dt><dd>${escape(game.length)}</dd></div>
        <div><dt>Players</dt><dd>${escape(game.players ?? "One")}</dd></div>
        <div><dt>To load</dt><dd>${megabytes(game.bytes + wasmBytes)} at most</dd></div>
        <div><dt>Source</dt><dd><a href="${REPO}/tree/main/games/${game.name}">${game.lines.toLocaleString("en-US")} lines of Lua</a></dd></div>
      </dl>
    </section>
    <section aria-labelledby="how">
      <h2 id="how">How to play</h2>
      ${controlsTable(game)}
    </section>
  </div>

${game.extra ? extraPart(game.extra) : ""}  <section aria-labelledby="pictures">
    <h2 id="pictures">From the game</h2>
    <ul class="shots">
${list(game.shots.slice(1), (_, i) => `      <li>${picture(game, i + 1, { sizes: "(min-width: 760px) 31vw, 95vw" })}</li>`)}
    </ul>
  </section>

  <section aria-labelledby="more">
    <h2 id="more">More games</h2>
    <ul class="more">
${list(others, (other) => `      <li style="${look(other)}"><a href="/games/${other.name}">${picture(other, 0, { sizes: "(min-width: 760px) 23vw, 46vw", alt: "" })}<span>${escape(other.title)}</span></a></li>`)}
    </ul>
  </section>
</main>
${footer()}
</body>
</html>
`;
}

export function playPage({ engine, pages, wasmBytes }, game) {
  const setup = {
    engine, at: game.at, files: game.files, wasmBytes, wait: Boolean(game.wait),
    buttons: { pad: game.pad, actions: game.actions }, takeOver: game.takeOver,
  };
  return `${head({
    title: `Play ${game.title} - Smolcade`, description: game.line, path: `/games/${game.name}/play`, color: "#000000", pages,
    share: { at: `${game.pictures}share.jpg`, alt: `${game.title}: ${game.shots[0].alt}` },
    extra: `<link rel="stylesheet" href="${pages}play.css">\n<script type="module" src="${pages}play.js"></script>\n`,
  }).replace(`${SITE}/games/${game.name}/play">`, `${SITE}/games/${game.name}">`)}
<body class="play${game.hold === "sideways" ? " hold-sideways" : ""}" style="--ground: ${game.color}">
<nav id="back"><a href="/games/${game.name}">Back to ${escape(game.title)}</a><button type="button" id="full" hidden>Full screen</button></nav>
<main id="stage"><h1 class="hidden">${escape(game.title)}</h1><canvas id="screen" width="0" height="0" role="img" aria-label="${escape(game.title)}"></canvas></main>
${game.hold === "sideways" ? '<p id="turn">Turn your phone sideways for a larger game.</p>\n' : ""}<div id="pad" role="group" aria-label="Direction buttons" hidden></div>
<div id="actions" role="group" aria-label="Action buttons" hidden></div>
<div id="loading">
  <div class="inside">
    ${lettersSvg(game.title, "letters")}
${game.hold === "sideways" ? '    <p class="turn">This game is best with your phone held sideways.</p>\n' : ""}    <progress id="progress" max="1" value="0" aria-label="Loading"></progress>
    <p id="status" role="status">Loading</p>
    <button type="button" id="go" hidden>Start</button>
    <dl>
${list(game.controls, ([action, keys, touch]) => `      <div><dt>${escape(action)}</dt><dd class="keys">${escape(keys)}</dd><dd class="touch">${escape(touch)}</dd></div>`)}
    </dl>
  </div>
</div>
<noscript><p class="message">The game needs JavaScript.</p></noscript>
<script type="application/json" id="setup">${JSON.stringify(setup).replaceAll("<", "\\u003c")}</script>
</body>
</html>
`;
}

export const noticesPage = ({ pages }, notices) => `${head({
  title: "Licence notices - Smolcade", description: "The software inside the Smolcade engine, and its licences.", path: null, pages,
})}
<body>
${header()}
<main id="main" class="notices wide">
${notices}
</main>
${footer()}
</body>
</html>
`;

export const missingPage = ({ pages, games }) => `${head({ title: "Not found - Smolcade", description: "There is no page here.", path: null, pages })}
<body class="ground" style="--ground: #ff85b3">
${header()}
<main id="main" class="game wide">
  <h1>${lettersSvg("404", "letters")}<span class="hidden">Page not found</span></h1>
  <p class="lead">There is no page at this address. These games are real:</p>
  <ul class="names">${list(games, (game) => `<li><a href="/games/${game.name}">${escape(game.title)}</a></li>`)}</ul>
</main>
${footer()}
</body>
</html>
`;
