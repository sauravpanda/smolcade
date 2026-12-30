// What the pages know about each game in games/. A game's files do not say
// which buttons it uses, so that is set here.
//
//   controls  rows for the start page: what it does, keys and mouse, touch
//   pad       directions on the on-screen pad
//   actions   the other on-screen buttons, as [button, label]
//   picture   a file in pictures/, 16:9 and at least 640 x 360. A list without it works too
//   hold      how to hold a phone: "sideways", or "either" if both ways are good (the default)
//   featured  true for the game that a list shows first and larger
//   takeOver  lets people send a game as a link, in which others watch it and take over (see
//             takeover.js). {} is enough. These are places in the script's `state`, such as "match.over":
//     begun     something there means that a game is on, for a game with a menu
//     over      true there means that it has ended
//     result    what was reached, the most important first, as [label, place]. {person} in a place
//               stands for the value of `state.person`. [label, place, other, [no, yes]] shows a
//               word instead: whether the values at both places are the same
//
// bundle.mjs writes the same list to games.json, for programs that cannot read this file.

export const GAMES = {
  pong: {
    title: "Pong",
    about: "Keep the ball away from your side, on the left.",
    picture: "pong.png",
    hold: "sideways",
    controls: [["Move", "Up and Down, W and S, or hold the mouse button", "Touch or drag"]],
    pad: [],
    actions: [],
  },
  platformer: {
    title: "Platformer",
    about: "Collect every coin. Jump on the enemy, and mind the gap.",
    picture: "platformer.png",
    hold: "either",
    controls: [
      ["Walk", "Left and Right, or A and D", "Arrow buttons"],
      ["Jump", "Up or W", "Jump button"],
      ["Restart", "Z or Space", "A button"],
    ],
    pad: ["left", "right"],
    actions: [["up", "Jump"], ["a", "A"]],
  },
  shooter: {
    title: "Shooter",
    about: "Survive waves of enemies among the walls.",
    picture: "shooter.png",
    hold: "either",
    controls: [
      ["Walk", "Arrow keys or WASD", "Direction pad"],
      ["Shoot the way you walk", "Z or Space", "A button"],
      ["Shoot anywhere", "Hold the mouse button", "Touch the game"],
      ["Restart", "Z or Space", "A button"],
    ],
    pad: ["up", "down", "left", "right"],
    actions: [["a", "A"]],
    takeOver: { over: "over", result: [["Score", "score"], ["Wave", "wave"]] },
  },
  smolony: {
    title: "Smolony",
    about: "Gather, build, train and take the rival town center. A match lasts about 10 to 15 minutes.",
    picture: "smolony.jpg",
    hold: "sideways",
    featured: true,
    controls: [
      ["Look around", "Drag the land, arrow keys or WASD, or click the small map", "Drag the land, or touch the small map"],
      ["Closer or further away", "ZOOM button", "ZOOM button"],
      ["Select", "Click a unit or building", "Tap a unit or building"],
      ["Select many", "BOX button, then drag a box", "BOX button, then drag a box"],
      ["Select all of a kind", "Double-click a unit", "Tap a unit twice"],
      ["Walk, gather or attack", "Click where to go or what to use", "Tap"],
      ["Build, train and ship", "Buttons below the map", "Buttons below the map"],
      ["Place a building", "Press on the map to aim, let go to build", "Hold a finger on the map to aim, let go to build"],
      ["Select the army, twice to go there", "Z or Space", "ARMY button"],
      ["Select idle settlers, twice to go there", "X", "IDLE button"],
    ],
    pad: [],
    actions: [],
  },
  factory: {
    title: "Wickwork",
    about: "Dig, melt and join until the lighthouse shines. A small factory game of about 15 to 25 minutes.",
    picture: "factory.jpg",
    hold: "either",
    controls: [
      ["Lay a belt", "Drag from a machine to where its goods should go", "Drag from a machine to where its goods should go"],
      ["Set down a machine", "Click it below, then click the map or a belt", "Tap it below, then tap the map or a belt"],
      ["Turn, improve or remove", "Click a machine, then a button", "Tap a machine, then a button"],
      ["Cross two belts", "Drag straight across", "Drag straight across"],
    ],
    pad: [],
    actions: [],
  },
  arena: {
    title: "Kettle Clash",
    about: "Two kettles fight, each driven by a small script. Pick two and watch, or take a side yourself.",
    picture: "arena.jpg",
    hold: "either",
    controls: [
      ["Choose and start", "Click, or arrow keys, X and Z", "Tap"],
      ["Walk", "Arrow keys or WASD", "Direction pad"],
      ["Shoot", "Z or Space, or hold the mouse button to aim", "Shoot button, or touch the table"],
      ["Lid", "Hold X while you stand", "Lid / dash button while you stand"],
      ["Dash", "X while you walk", "Lid / dash button while you walk"],
    ],
    pad: ["up", "down", "left", "right"],
    actions: [["b", "Lid / dash"], ["a", "Shoot"]],
    takeOver: {
      begun: "match",
      over: "match.over",
      result: [["Match", "match.winner", "person", ["Lost", "Won"]], ["Health left", "match.sides.{person}.health"]],
    },
  },
  lawn: {
    title: "Lawn",
    about: "Mow the grass, or sow some more.",
    picture: "lawn.png",
    hold: "either",
    controls: [
      ["Drive", "Arrow keys or WASD", "Direction pad"],
      ["Sow", "Z or Space", "A button"],
    ],
    pad: ["up", "down", "left", "right"],
    actions: [["a", "A"]],
  },
};

// For a game that is not listed: every button, since any could be needed.
export const ALL_BUTTONS = {
  pad: ["up", "down", "left", "right"],
  actions: [["b", "B"], ["a", "A"]],
};
