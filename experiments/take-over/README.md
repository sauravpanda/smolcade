# Take over from here

**The idea:** a game ends, and the player gets a link. Whoever opens it sees the real game played again, not a
video, and can grab the controls at any moment. From there it is their own game, and they can send that on.

**The answer:** it works for Shooter and Kettle Clash. The whole game is in the link, after the `#`, so it reaches no
server. In 240 of 240 random games, a taken-over game ended exactly as the native engine ended it with the same
input. A link that fits into chat apps holds 2 to 3 minutes of steady aiming, or more than 10 minutes with buttons only.
Whether people find it fun, nobody has tried yet.

| Opened on a phone | Watching: the ring and the lit button are the other player | Taking over | How it compares |
|---|---|---|---|
| ![The panel of a link: somebody sent you a game](pictures/shooter-phone-3-opened.jpg) | ![A replay with a bar of time below it](pictures/shooter-phone-4-watching.jpg) | ![A large 2 over the game](pictures/shooter-phone-5-count.jpg) | ![A table with their score and yours](pictures/shooter-phone-7-both.jpg) |

| The end of a game | Watching at 1280 x 800 | Your turn |
|---|---|---|
| ![The end of a match, with the button Send this game](pictures/arena-desk-1-end.jpg) | ![A match of Kettle Clash in a dashed yellow frame](pictures/arena-desk-4-watching.jpg) | ![The same match in a solid blue frame](pictures/arena-desk-6-yours.jpg) |

## Try it

Build as in [the main README](../../README.md#play-in-a-browser), and serve the repository:

```bash
python3 -m http.server
```

Open <http://localhost:8000/crates/web/play.html?game=shooter>, play, and choose **Send this game**. These are two
examples. Both were played by the script `hand.lua`:

- [Shooter, 88 seconds, score 109](http://localhost:8000/crates/web/play.html?game=shooter#t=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).
  Take over 10 seconds before the end, with ten enemies closing in and three lives left.
- [Kettle Clash, a match lost after 44 seconds](http://localhost:8000/crates/web/play.html?game=arena#t=0KCredmynGnKQ3uiIHzpjn3o7QBkS8aTt70fP06d362B0Ti2MIwv6vSulLI6Tevrum7kxWc0uR2t8GwbH1BkwMoavnfpLsEgnGQrByFbY4ac6hCWfnRWGGbNEApdL1EtTaoi4OXwdDqC0CGtIDUl7i3xNnaId3H8VSYxfylEviLrtWJFQ4TCf9TY7xURiXhrjfxAiND9UpAPJ8yzYFkODKgOYmnXUcMkNisKe0uq168nRyu5A7QMwF3UwjDi4kEoRBOEJSzgOZfGTOuhXOXu6T1ZXRbTx29POUfSv9o23qkgoqCRTGL5l1EDSuwz0tr7CqAfGJGvlxAXY8aqF8X33bhw8eZxq2nm53cRcA0wxEQp0P9qhaN6T5yoxEcPoc0SpHkphxN5fZ5XyumVcBemLHFVs81XrIrKMhK2uiVkz032mi8TWjV6y4cXUHMAYYu4jlH9HojcFpVlREcTa61GsacIT58VadsutAuMmrzdx1WTLbyVPMELkDECzBK6otIfogggPeWBlQnW4Mo2lP0VCLvDec62s3MhCDl9AMQKZmKBSpWOOhr1GX34frKp4qfrHlDNGC1zMYBZivTuXnLz8U0DT7YAvFD1E0DCN1FWVX0cLiz50raIFrNT09NjXby1UQaLfqnV8IPOFN7yFRcoE5erpovYqyTLhXBCkIJVaRvH9UYr97IWiBGbe4RaTcmkq1lkKkYvsNae489UOiFaTQsq1NYCfcmIlcA1QZN8IA0sLx5DTJYpHMcy7rLMJ8nMsJRgempxAaFpdDa6HSUARkpmw3Otpg90WTf3onMTRa1J71nHL96FofaYrFzVYYuBxRaAL6fp4F18akUFtccjvhVCduv0WpKiXNoR4pNIUE4rj1Ur9Tmz50boo62MlWimBr3r3wAGEAQPuwoJnY2moBRE3v).
  Turn it around: the other kettle still had 69 of 120 health.

A link works only with the engine and the game it was made with, down to the byte. Another computer or another version
of Rust builds another engine, and the link then says that it was made with an older version. That is on purpose. To get
these two for your own build:

```bash
node experiments/take-over/examples.mjs
```

## How it works

- `crates/web/tape.js` records what the game gets on each tick, joins equal ticks, and packs that.
- `crates/web/takeover.js` is the rest: the bar, the panels, jumping, the count of 3.
- A game switches it on with `takeOver` in `crates/web/games.js`. `{}` is enough. If it also names places in the
  script's `state`, the page knows when the game ends and what was reached.
- `crates/core` did not change. `crates/web` got one more call, `state`, which returns the script's `state` table.
- In these games, each new game has a new random seed, like every load of any game. `?seed=5` in the address fixes it, also for "New game".
- The website has it too. The iPhone app does not: its pages have an address that opens nowhere else.

A pointer costs the most room, so what the player does is made a little calmer *before the game gets it*: a
pointer that is down moves at most every second tick, by whole pixels, and only by 2 or more. Aim is up to 17 ms
late and up to 2 of 320 pixels off. That makes links about a third shorter. The buttons are never late.

## How long the links are

Characters after the `#`, the middle of 6 games. The address of the page adds about 45. No person played: `hand.lua` stands in for one. It decides
2 to 6 times a second, and its pointer glides and trembles.

| | 1 minute | 2 minutes | 3 minutes | 5 minutes |
|---|---|---|---|---|
| Shooter, buttons only | 401 | 742 | 1,094 | 1,802 |
| Shooter, short touches | 1,438 | 2,747 | 3,991 | 6,429 |
| Shooter, mouse held all the time | 1,770 | 3,459 | 5,136 | 8,476 |
| Kettle Clash, buttons only | 408 | 768 | 1,120 | 1,831 |
| Kettle Clash, short touches | 1,260 | 2,390 | 3,467 | 5,675 |
| Kettle Clash, mouse held all the time | 1,531 | 2,902 | 4,288 | 7,075 |

The packer is an adaptive range coder, as in LZMA. The same runs as a zip in base64 are 1.4 to 3.2 times as long. Letters and
digits only, because some apps end a link at other signs.

**What fits:** Discord takes [2,000 characters](https://support.discord.com/hc/en-us/articles/33694251638295) in a message,
Telegram 4,096, and X counts [every link as 23](https://docs.x.com/resources/fundamentals/counting-characters). We found no
limit of X for the link itself. So:

- Up to 4,000 characters, the game is sent as a link. From 1,900 on, the panel warns about Discord.
- Above that, the panel says so and offers a file. **Pause > Open a saved game** opens it.
- A link with only the last part cannot work: a replay has to begin at the start. A copy of the engine's memory would solve
  that, but it is 1 to 2 MB, and memory from a stranger must never get into the engine.
- Half an hour is the most, also for a file.

Playing on after "Game over" inside the game, without **New game**, keeps the earlier rounds in the recording. The replay
starts at the last one, but the link gets longer.

## How fast it is

In headless Chromium 159 on a Mac that was very busy with other work (load above 500), with a game of 5 minutes:

| | Shooter | Kettle Clash |
|---|---|---|
| Replay all of it, without drawing | 1.6 s | 3.7 s |
| Keep one moment | 0.2 ms, 1.2 MB | 0.2 ms, 1.5 MB |
| Jump, with 30 kept moments: middle, worst | 54 ms, 70 ms | 124 ms, 135 ms |
| Record a tick | 0.0001 ms | 0.0001 ms |
| Ask whether the game is over, 10 times a second | 0.01 ms | 0.09 ms |

So jumping back from the start is too slow, and from kept moments it is fine. Between two calls, all that the engine knows is in its memory, so
a moment is a plain copy of that. A second copy of the game runs ahead while you watch, and keeps them. It uses at most
64 MB for them, and until it is done, 6 ms of each frame, or 30 ms while the game stands still.

## Is it the same game?

`equal.mjs` lets the real page code play in Chromium: random buttons and touches, send, open the link, jump four
times, take over, play on, send. Then the native engine plays what is in the last link.

| | Equal to native | Distinct results |
|---|---|---|
| Shooter | 120 of 120 | 120 |
| Kettle Clash | 120 of 120 | 120 |

In 34 of the 240 the game had started again inside itself, so that the last link has no takeover in it.
CI plays 10 more of each on every change, in Node.

## A link from a stranger

A link can only become numbers: buttons, positions, ticks and a seed. It is never read as HTML or code. The packer checks its length,
the number of ticks, every position and a checksum, before the game gets anything. While you watch, the second copy
plays to the end and compares the final state with the one in the link. If it differs, the replay stops and says so.

`crates/web/tests/take-over.mjs` tries a link cut off at every length, 2,000 with a wrong sign, 50 million characters, HTML, forged
links with a right checksum, and noise. All fail with a message, and none takes longer than 50 ms.

The seed, the results and the ticks of takeovers can be forged by whoever makes the link, as by anyone who plays with a program.
The page shows a result only after playing it, so a score is always one that the input really reaches.

## Not proven, and weak spots

- **No real phone.** Touch was tested with simulated fingers in Chromium at 390 x 844 and 844 x 390. Safari and Firefox were not tried.
- **Nobody has said that it is fun.** No person has taken over a game from another one yet.
- **Not sent through a real app.** Whether WhatsApp, iMessage, Discord or X keep a link of 4,000 characters whole is not tested.
- **Links die with every new version** of the game or the engine, even if only a comment changed. For the
  website that means with nearly every publishing. Keeping old versions there would solve it: their addresses already have a hash in them.
- The hand that measured the lengths is a script. A real mouse may tremble more or less.
- The seed of the last player's dice is part of the game, so the same input gives the same luck. Whoever takes over at the same
  moment meets the same enemies, until they do something else.
- Only the last player's result is compared. What those before them reached is not in the link, as nobody could check it.
- In a game of only touches on the picture, a tap on the replay takes over. "Not yet" goes back.
- While a match between two bots runs in Kettle Clash, there is little to take over.
- 30 minutes of Kettle Clash take about 20 s to check in the background. We did not try such a link in the page.

## The scripts

| | |
|---|---|
| `browser.mjs` | Uses it like a person at three window sizes, checks links against native, and takes the pictures |
| `equal.mjs` | The 240 games |
| `sizes.mjs`, `speed.mjs` | The tables above |
| `examples.mjs` | Finds two games worth taking over |

They need Chrome, or another Chromium named in `CHROME`, and nothing else.
