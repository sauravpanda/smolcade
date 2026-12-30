# Smolcade for iPhone

A small app that holds the engine and the games of this repository. It needs no internet, shows no
page from outside and collects nothing. The games are the ones from the browser player; a small
Swift app adds the list of games, pausing, and a light vibration when a button on the screen goes
down.

| iPhone, upright | Smolony | Paused |
|---|---|---|
| ![The list of games](screenshots/large-menu.jpg) | ![Smolony on a small iPhone](screenshots/small-smolony.jpg) | ![The pause panel](screenshots/large-paused.png) |

| Wickwork | Kettle Clash |
|---|---|
| ![A first factory on a small iPhone](screenshots/small-wickwork.jpg) | ![A match on a small iPhone](screenshots/small-kettle-clash.jpg) |

It needs iOS 18.6 or newer. The engine uses WebAssembly exceptions with `exnref`, and 18.6 is the oldest
version on which we saw it run. Every iPhone that has iOS 18 can update to it.

## Build it

You need a Mac with Xcode, and what the [browser build](../../README.md#play-in-a-browser) needs:
Rust, WASI SDK 34 and Node.

```bash
WASI_SDK_PATH=/path/to/wasi-sdk apps/ios/build.sh
```

This builds the games, puts them into the app and builds the app for the simulator. With `--web` it
builds only the games, which is what Xcode needs before it can build the app. Run the tests in a
simulator like this:

```bash
WASI_SDK_PATH=/path/to/wasi-sdk apps/ios/build.sh --test "iPhone 16"
```

They check that every file in the app is served with the right type, that no page can reach the
internet, that every game in the list starts and runs without an error, that each load has a new random seed,
and that a pause stops it. They play with a fixed seed.

**To add a game,** put it in `games/`, add it to `crates/web/games.js`, and put its picture in
`crates/web/pictures/`. Then run `build.sh`. The app itself does not change.

`swift apps/ios/art/draw.swift` draws the icon and the launch screen again.

## Put it on your own iPhone

1. Tell Xcode who you are, once: open Xcode, then **Xcode > Settings > Accounts** (or **Apple Accounts**), and add your
   Apple account.
2. Find your team id: sign in at <https://developer.apple.com/account> and look under **Membership
   details**. It has ten letters and digits.
3. Write it into a file that git ignores, so that it stays out of this public repository. In the
   folder of the repository, with your id instead of `ABCDE12345`:

   ```bash
   echo "DEVELOPMENT_TEAM = ABCDE12345" > apps/ios/Local.xcconfig
   ```

   (You can also choose the team in Xcode, under **Signing & Capabilities**. But that writes it into
   `project.pbxproj`, which you must then not commit.)
4. Build the games:

   ```bash
   WASI_SDK_PATH=~/.local/wasi-sdk-34.0-arm64-macos apps/ios/build.sh --web
   ```

5. Open the project:

   ```bash
   open apps/ios/Smolcade.xcodeproj
   ```

6. Connect the iPhone with a cable, unlock it, and tap **Trust** if it asks.
7. On the iPhone, switch on **Settings > Privacy & Security > Developer Mode**. It restarts. If the
   switch is not there, connect the iPhone to Xcode first.
8. In Xcode, choose your iPhone at the top of the window, next to **Smolcade**, and press the play
   button. The first time, Xcode registers the app's id `com.smolcade.app` with your account.

If Xcode says that the id is not available, somebody else has it. Change `PRODUCT_BUNDLE_IDENTIFIER`
in `Config.xcconfig`.

## Give it to friends with TestFlight

### Once: create the app at Apple

1. Go to <https://appstoreconnect.apple.com>, then **Apps > + > New App**.
2. Platform **iOS**, name **Smolcade**, language **English**, bundle id **com.smolcade.app** (it is in
   the list after step 8 above), SKU `smolcade`. The name has to be free in the whole App Store. If it
   is taken, use for example "Smolcade Games". The name under the icon stays Smolcade.

### For each version

1. Raise `CURRENT_PROJECT_VERSION` in `Config.xcconfig` by one. Apple refuses a number it has seen. The first upload can
   use 1.
2. Run `apps/ios/build.sh --web` as above, so that the newest games are inside.
3. In Xcode, choose **Any iOS Device (arm64)** at the top of the window.
4. **Product > Archive**. A window with the archive opens. (**Window > Organizer** opens it again.)
5. **Distribute App > TestFlight & App Store** (some versions of Xcode call it **App Store Connect**)
   **> Distribute**. Xcode signs the app and uploads it.
6. Wait for Apple's email that the build is processed. It often takes 10 to 30 minutes.

Apple's question about encryption is already answered in `Info.plist`: the app has no encryption of
its own and makes no connections.

### Invite people

In App Store Connect, open the app and its tab **TestFlight**. There are two ways:

- **Internal testers**, at most 100. They must be users of your team: add them first under **Users
  and Access**, which also lets them see parts of your account. Then **Internal Testing > +**, make a group, and add them.
  They can install at once, without a review.
- **External testers**, at most 10,000. This is the way for friends. **External Testing > +**, make a group, add the build,
  and fill in **Test Information** with the text below. Apple reviews the first build of a version,
  often within a day or two. After that, invite friends by email, or switch on the **public link** and send it
  to them. You can limit how many people may use the link.

Your friends install Apple's app **TestFlight** and open the invitation or the link. A build works
for 90 days.

### Text for the testers

**Beta app description**

> Smolcade is a handful of small games. The largest is Smolony: gather, build, train an army and take
> the rival town in 10 to 15 minutes. In Wickwork you build a factory until the lighthouse shines, in
> 15 to 25 minutes. In Kettle Clash two kettles fight, and you can be one of them. The others are
> short: Pong, Platformer, Shooter and Lawn.
> Everything works without internet.

**What to test**

> - Play one whole match of Smolony. Was anything too small to hit, or slow? Did the phone get warm?
> - Lay a few belts in Wickwork. Do they go where you want them?
> - In Kettle Clash choose "You" and fight. Do your thumbs find the buttons?
> - Try the other games upright and sideways. Only Smolony and Pong always lie sideways.
> - Take a call or change to another app in the middle of a game, then come back.
> - Pause with the button at the top left. "All games" is in there.
>
> Known: there is no sound, and games are not saved. If iOS closes the app, the game is lost.
> Please say which iPhone you have. To report something, take a screenshot and share it with TestFlight.

**For Apple's review:** no account is needed, so leave **Sign-in required** off. You also have to give an email address
for feedback and a phone number for Apple. Only enter them there, not in this repository.

For the public App Store, Apple also asks for a privacy policy, screenshots and an age rating. TestFlight does
not need the screenshots. For the question about privacy, the answer is **Data Not Collected**.

## How it works

- `WebFiles.swift` serves the folder `web` of the app as `smolcade://app/`, because pages from
  `file://` cannot load modules. A content policy lets pages load only from there.
- `player.js` runs before the page's own scripts. It holds back `requestAnimationFrame` during a pause,
  and makes the page's link to the list the pause button. The files in `crates/web` do not know about the app.
- `GameController.swift` shows the page inside the safe area, so the notch, the island and the home
  bar cover nothing. The first swipe from an edge goes to the game.
- `hold` in `crates/web/games.js` says whether a game always lies sideways. Smolony and Pong do. An
  iPad does not turn by itself; there the game fits the screen or the window as you hold it.

**What is lost:** the engine cannot save a game. Leaving the app pauses it, and coming back goes on at
the same moment. But if iOS ends the app, or only the part that runs the game, to free memory, the match is gone. In the second case
the app says so and offers to start again.

## Measurements

All in simulators on a Mac that was very busy with other work. **A simulator is not a phone:** it uses the
Mac's processor and graphics chip, so speed, heat and battery on a real iPhone are still unknown.

| | |
|---|---|
| App, Release build for a phone | 30.2 MB, 28.8 MB compressed |
| Start of Smolony, from the tap to the first picture | iPhone SE, iOS 18.6: 1.5 to 2.8 s. iPhone 18 Pro Max, iOS 27: 2.1 to 4.9 s |
| Smolony in the first 20 seconds of a match | 60 frames per second; the work for a frame takes 1 to 2 ms, and 2 to 6 ms in the slowest 1% (16.7 are allowed) |
| Memory in a match of Smolony | 86 MB: the app 29, the page 44, its graphics 13. Measured before Smolony got siege guns |

The memory does not include Smolony's pictures, because the simulator keeps them outside the app. They have
31.1 million pixels, so on a phone add up to about 124 MB. Measure again with:

```bash
TEST_RUNNER_MEASURE=1 apps/ios/build.sh --test "iPhone 16"
```

## Not tested, and weak spots

- **No real iPhone yet.** So also not the vibration, a phone call during a game, heat, or a full match with thumbs.
- Smolony's buttons are drawn for 640 x 360. On the smallest iPhone, BOX and ZOOM are about 41 x 24 points and the lower
  buttons about 59 x 33. Apple advises 44 x 44. Larger ones need a change in the game.
- The pause button takes a strip of 52 points beside the game. On an iPhone SE that makes the picture 8% smaller.
- The first start after a restart of the simulator once took 11 seconds. The app shows a turning wheel while it loads.
- Once, just after the simulator itself had started, Smolony showed black in place of its pictures, and the pause
  button was invisible but worked. "Start again" repaired it. Eight more starts, the first right after a restart of the
  simulator, were all fine, so the cause is unknown. Watch for it on a real phone.
- Wickwork's tiles are 25 points on an iPhone SE held upright and 27 sideways. Taps and belts hit them in the simulator,
  also from the very edge of the screen, but nobody has tried it with a real finger.
- Kettle Clash names keys in its own help ("Z shoots. X: lid"), also on a phone. The pause panel names the buttons.
  Better words need a change in the game.
- By hand we played Smolony, Pong, Platformer, Shooter, Wickwork (its first two goals) and Kettle Clash on an iPhone SE, and Smolony and Lawn on an iPad. On the large
  iPhone we looked at the list, Smolony, the pause and the licences. The tests started every game on
  both iPhones, and on the iPad every game but Wickwork and Kettle Clash, which came later.
- We did not switch the network off. Instead, a test shows that a page cannot reach the internet, and the running app
  had no network connection open.
- An iPhone Duo was not tried.
- Nobody has checked whether the name Smolcade is free in the App Store.
