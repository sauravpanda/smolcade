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

Each load of a game starts with a random seed, so its map and its dice differ. `/games/smolony/play?seed=5` always starts the
same way, for tests, bug reports and playing the same map as a friend. It takes whole numbers from 0 to 4294967295; anything
else is ignored. The seed of the game on the screen is in `data-seed` of the canvas. The local player (`play.html?game=smolony&seed=5`)
works the same way.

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
node site/build.mjs && site/publish.sh
```

It pushes the built site to the branch `site-build`, which holds nothing but the built files. That is because the engine
needs WASI SDK, which the host does not have. Then, in the Replit project Smolcade in the
owner's account:

1. Open the Shell and run `./update.sh`. It takes the files from `site-build`. **After a new game it stops** and lists the
   rewrites that are missing, because Replit lets no script edit them. Ask Replit's Agent to "add these production rewrites
   to artifact.toml and change nothing else", with that list, and run `./update.sh` again.
2. Look at the preview. It is private: you have to be signed in to Replit.
3. Press **Republish**.

## Publish for the first time

Replit's names for buttons may have changed since this was written, from its documentation, in December 2026.

1. Open the Replit project and press **Publish** at the upper right (or **Tools > Publishing**).
2. Check that the type is **Static**, under **Adjust settings**, and that the sharing is **Public**. If Replit offers only
   another type, or asks for a payment you do not expect, stop there.
   If it asks for a public directory, that is `publicDir = "artifacts/smolcade-site/public"` under `[deployment]` in `.replit`.
3. Press **Publish**, and open the `.replit.app` address it gives. Check what the preview cannot show:

   ```bash
   site=https://NAME.replit.app
   curl -sI $site/games/pong/play        # 200, cache-control: no-cache
   curl -sI $site/nope                   # 404
   curl -s $site/ | grep -o '/static/[^"]*' | head -1      # an address for the next line
   curl -sI $site/static/...             # cache-control: public, max-age=31536000, immutable
   ```

   Then play each game once, and Smolony on a phone.

## Connect smolcade.com

After the first publishing:

1. In Replit, open **Tools > Domains** and choose **Use a domain you already own** (or **Connect a domain manually**).
   Enter `smolcade.com`. Replit shows two values, an address and a text that starts with `replit-verify=`.
2. At the registrar of the domain, in its DNS settings, add these records with the values Replit shows:

   | Type | Host | Value |
   |---|---|---|
   | A | `@` (if refused: `smolcade.com`) | the address from Replit |
   | TXT | `@` (if refused: `smolcade.com`) | `replit-verify=...` |

   Remove every other A record and every AAAA record of the same host: often the registrar's parking page. Leave MX records
   alone. On Cloudflare, set the A record to **DNS only**. The TXT record has to stay for good.
3. For `www.smolcade.com`, either forward it to `https://smolcade.com` at the registrar, or add it in Replit as a second
   domain, which gives an A and a TXT record for the host `www`.
4. Wait until Replit says the domain is verified. It can take from minutes to 48 hours.

Share pictures and the site map name `https://smolcade.com`, so links on X show a picture only after this.

## How it is served

- The host sends plain files; no program of ours runs there. The settings are in the Replit project, in `.replit` and
  `artifacts/smolcade-site/.replit-artifact/artifact.toml`.
- Everything under `/static/` has an address that changes with its content, so browsers may keep it for a year. Pages are
  asked for again each time.
- An unknown address shows `404.html`.
- Replit's documentation does not say whether a static site is compressed, or how `.wasm` is labeled. The player also
  works without the label. Without compression, pages are larger than `site/serve.mjs` shows, as that one compresses.
- Replit adds a script of its own to every page, which counts visitors and sends the whole address. Our pages forbid every
  script but ours (`OWN_SCRIPTS` in `site/pages.mjs`), so browsers do not load it. To count visitors after all, remove that line
  and the sentence at the foot of every page.
- The site loads nothing else from other sites, and sets no cookies.
- Measured on 29 December 2026: Replit did not send the `Cache-Control` headers that `.replit` asks for, and does not compress
  `.wasm`. The site works without both, but a browser may show an old page for a while after an update.

## The painted games

The PNG files of Smolony take 18.8 MB. The build makes them smaller and leaves `games/` as it is. The player finds the parts in a
team's color by their exact shade of magenta, so we compared the pictures after coloring them blue. The table shows how far a
color channel (0 to 255) is off, in 1 of 100 cases, and at worst:

| All pictures as | Size | People: 1 in 100 | People: worst |
|---|---|---|---|
| Lossless WebP | 11.4 MB | 0 | 0 |
| Lossy WebP, quality 88 | 5.1 MB | 30 | 168 |
| **AVIF 4:4:4, quality 70** | 5.9 MB, with `screen.png` lossless | 10 | 61 |

Lossy WebP keeps color at half the resolution, which smears the edges of the uniforms. AVIF can keep all of it. Every browser
that can run the engine can show AVIF.

The two other painted games, packed the same way. Only the kettles take a team's color, so they are compared in blue and in
orange, and the rest as it is:

| Picture | PNG | Packed | 1 in 100 | Worst |
|---|---|---|---|---|
| Kettle Clash, `kettles.png` | 2.79 MB | 0.83 MB | 14 | 68 |
| Kettle Clash, `kitchen.png` | 0.34 MB | 0.21 MB, lossless | 0 | 0 |
| Wickwork, `land.png` | 2.68 MB | 0.33 MB | 9 | 58 |
| Wickwork, `works.png` | 2.33 MB | 0.66 MB | 10 | 44 |
| Wickwork, `screen.png` | 0.95 MB | 0.10 MB | 7 | 90 |

The kettles are the furthest off in 1 of 100 cases, but side by side with the originals we saw no difference.
