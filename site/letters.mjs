// The letters of the logo and of the titles, five squares high. Made of rectangles, like
// everything in a game that has no pictures.
const LETTERS = {
  A: ".##. #..# #### #..# #..#", B: "###. #..# ###. #..# ###.", C: ".### #... #... #... .###",
  D: "###. #..# #..# #..# ###.", E: "#### #... ###. #... ####", F: "#### #... ###. #... #...",
  G: ".### #... #.## #..# .###", H: "#..# #..# #### #..# #..#", I: "# # # # #",
  J: "..## ...# ...# #..# .##.", K: "#..# #.#. ##.. #.#. #..#", L: "#... #... #... #... ####",
  M: "#...# ##.## #.#.# #...# #...#", N: "#..# ##.# #.## #..# #..#", O: ".##. #..# #..# #..# .##.",
  P: "###. #..# ###. #... #...", Q: ".##. #..# #..# #.## .###", R: "###. #..# ###. #.#. #..#",
  S: ".### #... .##. ...# ###.", T: "### .#. .#. .#. .#.", U: "#..# #..# #..# #..# .##.",
  V: "#...# #...# #...# .#.#. ..#..", W: "#...# #...# #.#.# ##.## #...#", X: "#.# #.# .#. #.# #.#",
  Y: "#.# #.# .#. .#. .#.", Z: "#### ...# .##. #... ####", 0: ".##. #..# #..# #..# .##.",
  1: "##. .#. .#. .#. ###", 2: "###. ...# .##. #... ####", 3: "###. ...# .##. ...# ###.",
  4: "#..# #..# #### ...# ...#", 5: "#### #... ###. ...# ###.", 6: ".### #... ###. #..# .##.",
  7: "#### ...# ..#. .#.. .#..", 8: ".##. #..# .##. #..# .##.", 9: ".##. #..# .### ...# ###.",
  "-": "... ... ### ... ...", " ": ".. .. .. .. ..",
};

// The runs of squares in a text as [x, y, length], and how wide it is.
export function squares(text) {
  const runs = [];
  let left = 0;
  for (const letter of text.toUpperCase()) {
    if (!LETTERS[letter]) throw new Error(`site/letters.mjs has no letter ${letter}`);
    const rows = LETTERS[letter].split(" ");
    rows.forEach((row, y) => {
      for (const run of row.matchAll(/#+/g)) runs.push([left + run.index, y, run[0].length]);
    });
    left += rows[0].length + 1;
  }
  return { runs, width: left - 1 };
}

// As a picture in the color of the text around it. Screen readers get the text beside it.
export function lettersSvg(text, className) {
  const { runs, width } = squares(text);
  const path = runs.map(([x, y, length]) => `M${x} ${y}h${length}v1h-${length}z`).join("");
  return `<svg class="${className}" viewBox="0 0 ${width} 5" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="${path}"/></svg>`;
}
