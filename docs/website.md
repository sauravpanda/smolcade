# The website

smolcade.com has a home page, and for each game a landing page (`/games/pong`) and a page that plays it
(`/games/pong/play`). All of it is built from this repository into plain static files. Everything runs in the
visitor's browser: there is no server code and no database.

| Where | What |
|---|---|
| `site/games.mjs` | **The list of games.** It makes the home page and every page of a game |
| `crates/web/games.js` | Titles and controls, shared with the player |
| `site/pages.mjs`, `site/pages/` | The HTML, the styles and the scripts of the pages |
| `site/pictures/NAME/` | Screenshots, and `share.jpg` for links on X. Made by `site/capture.mjs` |
| `site/players/NAME.lua` | Simulated players, which play for the screenshots |
| `site/build.mjs` | Builds the site into `target/site` |
| `site/serve.mjs` | Shows the built site on your computer |
| `site/publish.sh` | Puts the built site on the branch `site-build`, from which the host takes it |

## Add a game

Every game in `games/` gets a page. The build stops if one has none.

1. Add the game to `crates/web/games.js`, as for the player.
2. Add an entry to `site/games.mjs`. The top of that file explains each field. Leave `shots` for the next step.
   Say only what was measured or follows from the rules, above all about how long a match takes.
3. Write a player, `site/players/NAME.lua` ([GAMES.md](../GAMES.md#the-loop) says how), and choose what to show:

   ```bash
   cargo build --release
   WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
   node site/capture.mjs NAME --look 300     # one picture every 300 ticks, in target/look/NAME
   ```

   Put 4 of those ticks into `shots`, the best one first, each with a sentence for people who cannot see it. Then take them:

   ```bash
   node site/capture.mjs NAME
   ```

4. Build it and look at it, on a wide and on a narrow window:

   ```bash
   node site/build.mjs
   node site/serve.mjs target/site           # http://localhost:5000
   ```

The same recording always gives the same picture. After a change of a game's rules or looks, take its pictures again.

The scripts need Chrome (or another Chromium, named in `CHROME`), `cwebp` and `avifenc`
(on a Mac: `brew install webp libavif`).

## Publish a new version

```bash
site/publish.sh
```

It pushes the built site to the branch `site-build`, which holds nothing but the built files and the server. That is because
the engine needs WASI SDK, which the host does not have. Then, in the Replit project, open the Shell and run `./update.sh`,
look at the preview, and press **Republish**.

## How it is served

- `node serve.mjs` reads the folder `public` once and answers from memory. It sends `.wasm` as `application/wasm`, and texts
  and the engine packed with brotli.
- Everything under `/static/` has an address that changes with its content, so browsers keep it for a year. Pages are asked
  for again each time.
- `www.smolcade.com` leads to `smolcade.com`.
- The site loads nothing from other sites, and sets no cookies.

## Smolony's pictures

The PNG files take 16.0 MB. The build makes them smaller and leaves `games/smolony` as it is. The player finds the parts in a
team's color by their exact shade of magenta, so we compared the pictures after coloring them blue. The table shows how far a
color channel (0 to 255) is off, in 1 of 100 cases, and at worst:

| All pictures as | Size | People: 1 in 100 | People: worst |
|---|---|---|---|
| Lossless WebP | 11.4 MB | 0 | 0 |
| Lossy WebP, quality 88 | 5.1 MB | 30 | 168 |
| **AVIF 4:4:4, quality 70** | 5.9 MB, with `screen.png` lossless | 10 | 61 |

Lossy WebP keeps color at half the resolution, which smears the edges of the uniforms. AVIF can keep all of it. Every browser
that can run the engine can show AVIF.
