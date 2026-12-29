// The games on the website, in the order in which it shows them. This list makes the home page,
// a landing page and a play page for each. docs/website.md says how to add a game.
// Titles and controls come from crates/web/games.js.
//
//   color    the ground of its page. Dark text has to be easy to read on it
//   line     one line that makes you want to play
//   about    what it is, for the page, for search engines and for shared links
//   length   how long a match takes. Only what was measured or follows from the rules
//   painted  true if it has pictures, so that they are packed smaller
//   wait     true if it should wait for a click once it has loaded
//   hold     "sideways" if a phone has to be turned to play it well
//   play     the simulated player for the pictures: a Lua file, its skill, and the random seed
//   shots    what to take a picture of: the tick (60 a second), and what it shows. The first
//            is the large one, and the preview of shared links

export const SITE_GAMES = {
  smolony: {
    color: "#b4d169",
    line: "Two towns, one valley. Take theirs before they take yours.",
    about:
      "A strategy game against the computer. Send settlers for berries, wood and gold, build up your town, train an army and march on the town center of your rival.",
    length: "10 to 15 minutes, and never more than 20",
    painted: true,
    wait: true,
    hold: "sideways",
    play: { player: "experiments/smolony/player.lua", skill: "quick", seed: 8 },
    shots: [
      { tick: 27200, alt: "Blue soldiers on foot and on horseback attack a town of red houses" },
      { tick: 8500, alt: "A blue town center with a house and a barracks, and one more building going up" },
      { tick: 28900, alt: "Cavalry rides past a windmill and a wheat field at the edge of the blue town" },
      { tick: 39100, alt: "The red town center is on fire while blue pikemen surround it" },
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
