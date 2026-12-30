// The games on the website, in the order in which it shows them. This list makes the home page,
// a landing page and a play page for each. docs/website.md says how to add a game.
// Titles and controls come from crates/web/games.js.
//
//   color    the ground of its page. Dark text has to be easy to read on it
//   line     one line that makes you want to play
//   about    what it is, for the page, for search engines and for shared links
//   length   how long a game takes. Only what was measured or follows from the rules
//   painted  true if it has pictures, so that they are packed smaller
//   wait     true if it should wait for a click once it has loaded
//   focus    for a game that is not wide: which part of its picture stays in a wide frame, from
//            0 (top) to 1 (bottom)
//   players  who plays, if it is not one person
//   extra    a part of its page about what is special: title, text, and maybe code and a link.
//            The text is HTML
//   hold     "sideways" if a phone has to be turned to play it well
//   play     the simulated player for the pictures: a Lua file, its skill, and the random seed
//   shots    what to take a picture of: the tick (60 a second), and what it shows. The first
//            is the large one, and the preview of shared links

export const SITE_GAMES = {
  smolony: {
    color: "#b4d169",
    line: "Two towns, one valley. Take theirs before they take yours.",
    about:
      "A strategy game against the computer. Pick what your ships will bring, send settlers for berries, wood and gold, fight over the landing places on the river, and bring your soldiers to the town center of your rival.",
    length: "10 to 15 minutes, and never more than 20",
    painted: true,
    wait: true,
    hold: "sideways",
    play: { player: "experiments/smolony/player.lua", skill: "quick", seed: 82037 },
    shots: [
      { tick: 34500, alt: "Blue soldiers with rifles stand among the red houses and attack a red town center with a golden dome" },
      { tick: 27000, alt: "Blue cavalry and pikemen meet red soldiers on the bank of a river, below a red landing place" },
      { tick: 33900, alt: "A blue town center with a golden dome, with houses, barracks and a foundry around it" },
      { tick: 37200, alt: "The red town center burns while blue soldiers keep shooting" },
    ],
  },
  snooze: {
    color: "#c6b2ff",
    line: "It is 5:20 in the morning. Everything wants you awake. You want five more minutes.",
    about:
      "A tower defense game on a patchwork quilt. Toys keep the noises of the morning from your pillow, and they are walls too: build a maze. If a wave goes wrong, hit snooze. Time runs back half a minute, and the toys of your first try fight on as ghosts.",
    length: "About 13 minutes for a night, and as long as you like in endless mode",
    painted: true,
    focus: 0.35,
    play: { player: "experiments/snooze/player.lua", skill: "good", seed: 33 },
    shots: [
      { tick: 32300, alt: "Pale ghosts of toys stand among the real ones and shoot at a flock of yellow birds and running clocks on a purple quilt" },
      { tick: 44350, alt: "A big red alarm clock pushes a crowd of bins, bells and drips through a maze of toys" },
      { tick: 31493, alt: "Time runs back: a round clock over the bed, and streaks of light" },
      { tick: 12200, alt: "The rooster, the first boss, walks into a maze of toys" },
    ],
  },
  arena: {
    color: "#ff9f66",
    line: "Two kettles, one kitchen table. Win by hand, or write the script that wins for you.",
    about:
      "Shoot boiling drops, hide behind your lid, or ram the other kettle. Choose two of the seven bots and watch them fight, or take a side yourself.",
    length: "90 seconds at most",
    players: "One, or none: bots fight each other too",
    painted: true,
    focus: 0.3,
    play: { player: "experiments/arena/chooser.lua", skill: "potlid,percolator,1", seed: 1 },
    shots: [
      { tick: 3080, alt: "An orange cooking pot fires a drop at a blue coffee pot, past sugar cubes on a kitchen table" },
      { tick: 1, alt: "The menu: eight kettles to choose from, and a big FIGHT button" },
      { tick: 4400, alt: "The edge of the table glows hot, and both kettles crowd into the cool middle" },
      { tick: 5280, alt: "Percolator wins, with a count of shots, rams and blocks for both sides" },
    ],
    extra: {
      title: "Write a bot of your own",
      text: [
        "A bot is one Lua file. Ten times a second it gets to see both kettles, the walls and the drops in the air. It answers where to walk, where to aim, and whether to shoot, shield or dash.",
        "One page explains all of it. To test that page, we gave it to an AI agent and nothing else. The bot it wrote is not in the game, because it wins too often.",
        "This website plays with the bots that come with the game. To add yours, get the source code. Only run bots that you have read.",
      ],
      code: `return {
  name = "Hothead",
  about = "Walks up and shoots.",
  think = function(view)
    local foe = view.foe
    local dx, dy = view.way(foe.x, foe.y)
    return {
      move = { dx, dy },
      aim = { foe.x, foe.y },
      act = "shoot",
    }
  end,
}`,
      codeSays: "A complete bot",
      link: ["Read how to write a bot", "games/arena/BOTS.md"],
    },
  },
  pudding: {
    color: "#ffb3c7",
    line: "Your best throw starts with your worst ones.",
    about:
      "Fling a pudding off a spoon and steer it across a land made of food. Your earlier throws fly along as leftovers: catch them, and hop off them when you run out of bounce. Buy upgrades, and go again until there is a cherry on top.",
    length: "Simulated players needed 6 to 35 minutes",
    painted: true,
    play: { player: "experiments/pudding/player.lua", skill: "good", seed: 108 },
    shots: [
      { tick: 18310, alt: "A yellow pudding in a bubble bounces off a red jelly, ten in a row, with a green leftover of an earlier throw behind it" },
      { tick: 17140, alt: "The pudding dives onto a leftover high over a green meadow, for a second helping" },
      { tick: 18600, alt: "The pudding and a leftover ride a tea trolley through a desert of toast" },
      { tick: 21240, alt: "A cherry on top: the pudding sits on a tall ice cream sundae at night" },
    ],
  },
  underknock: {
    color: "#f2a65e",
    line: "Three knocks last night. From below.",
    about:
      "A digging game with a new underground every time. Dig down, bring up what was lost, and turn home before your air runs out. Whoever stays below leaves an echo that shows the next one the way.",
    length: "Most simulated players needed 23 to 40 minutes",
    painted: true,
    focus: 0.5,
    play: { player: "experiments/underknock/player.lua", skill: "average", seed: 6 },
    shots: [
      { tick: 99386, alt: "Deep below, a digger in a small pod stands on an old door with three knockers, beside the glowing echoes of two earlier trips" },
      { tick: 35450, alt: "A digger in a pod follows the orange echo of a lost digger down through tunnels in brown earth" },
      { tick: 41450, alt: "A pale worm bites at a pod where the purple earth ends and the hot stone begins" },
      { tick: 51500, alt: "A pod hovers in a hall of cracked, glowing stone, right beside a tall jet of fire" },
    ],
  },
  factory: {
    color: "#bdb6ff",
    line: "The lighthouse is dark. Dig, melt and join until it shines again.",
    about:
      "A small factory on a bay. Lay belts from the fields to your machines and on to the pier, and deliver what each of nine goals asks for, from wax to beacons.",
    length: "Simulated players needed 11 to 33 minutes",
    painted: true,
    focus: 0.45,
    play: { player: "experiments/factory/player.lua", skill: "quick", seed: 101 },
    shots: [
      { tick: 37950, alt: "Belts loop all over a green bay, past diggers, kilns and benches, and carry beacons to a pier by the lighthouse" },
      { tick: 6600, alt: "Three lines of belts bring glass from a field of sand to the pier" },
      { tick: 26400, alt: "One line joins sand, wax and ore into lanterns" },
      { tick: 39600, alt: "The lighthouse is lit, and a sign says THE LIGHT IS LIT" },
    ],
  },
  platformer: {
    color: "#ffc62e",
    line: "Five coins, one enemy, one gap. Our script gets every coin in 7 seconds.",
    about: "A tiny platform game: run, jump, land on the enemy and collect all five coins.",
    length: "As short as you can make it",
    play: { player: "site/players/platformer.lua", seed: 3 },
    shots: [
      { tick: 92, alt: "The blue player jumps over a pink enemy on a platform, with coins above and below" },
      { tick: 34, alt: "The player lands on the first platform" },
      { tick: 216, alt: "The player jumps up to the highest platform for a coin" },
      { tick: 430, alt: "All five coins collected, and the text YOU WIN" },
    ],
  },
  shooter: {
    color: "#ff85b3",
    line: "Every wave brings one more of them. You have three lives.",
    about: "Hold your ground among four walls while more and more enemies walk in from every side.",
    length: "Until your third life is gone",
    wait: true,
    play: { player: "site/players/shooter.lua", seed: 3 },
    shots: [
      { tick: 3000, alt: "Wave 12: ten pink enemies close in on the blue player from both sides" },
      { tick: 750, alt: "Wave 4: shots fly at enemies to the left and below" },
      { tick: 1650, alt: "Enemies wait behind walls while the player shoots past them" },
      { tick: 3600, alt: "Wave 14: enemies walk in from every edge of the screen" },
    ],
  },
  pong: {
    color: "#7fdcf7",
    line: "You know this one. Your rival is slow, but it never looks away.",
    about: "The classic with two paddles and a ball, against the computer.",
    length: "As long as you like",
    play: { player: "site/players/pong.lua", seed: 3 },
    shots: [
      { tick: 260, alt: "The ball flies between a blue paddle on the left and a pink one on the right" },
      { tick: 910, alt: "The ball on its way to the pink paddle" },
      { tick: 2990, alt: "The score is 1 to 0 for the player" },
      { tick: 1500, alt: "The blue paddle waits for the ball to come back" },
    ],
  },
  lawn: {
    color: "#6fd3c4",
    line: "128 squares of grass and one mower. Nobody is in a hurry.",
    about: "Mow it all, or sow it again behind you. This is also the example that the manual teaches with.",
    length: "As long as you like",
    play: { player: "site/players/lawn.lua", seed: 3 },
    shots: [
      { tick: 300, alt: "A yellow mower has cut a wide lane through rows of green squares" },
      { tick: 60, alt: "The mower starts its first lane" },
      { tick: 480, alt: "Half of the lawn is mown" },
      { tick: 660, alt: "Only a few squares are left" },
    ],
  },
};
