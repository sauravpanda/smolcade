# Merge

Slide numbered tiles so that equal ones merge, around a stone that never moves.

- The board is 4 by 4 squares of 40 by 40 pixels. Its top left corner is at (80, 16). Squares are numbered 1 to 16, left to right and then top to bottom.
- Square 7 holds a stone. It never moves, and no tile can enter it or pass it.
- A game starts with two tiles of value 2, in squares 6 and 11. All other squares are empty.
- Each press of a direction button slides every tile as far as it can go that way, at once. Holding the button does not slide again. Tiles stop at the side of the board, at the stone and at other tiles.
- When a tile slides into another of the same value, the two become one tile with their sum. A merged tile does not merge again in the same press. Of three equal tiles in a line, the two that are closest to the side they move to merge. Tiles with the stone between them never merge.
- Every merge adds the value of the new tile to `score`.
- If a press changes nothing on the board, it is ignored: `moves` stays the same and no tile is added.
- Otherwise `moves` goes up by 1, and then one new tile appears. Its value is 4 if `moves` is now a multiple of 5, and 2 if not. To find its square, count the empty squares: there are E of them. Take K = (`moves` × 7) mod E + 1. The tile goes into the K-th empty square, counted in the order of the square numbers.
- Pressing `b` takes back the last slide: the board, `score` and `moves` become what they were before it. Up to 3 slides can be taken back, one per press. A new slide after that can be taken back too, but there are never more than 3 to take back. With nothing to take back, `b` does nothing.
- The game is over when no press of a direction button would change the board. `b` still works then, and the game goes on after it.
- Pressing `a` at any time starts a new game, with nothing to take back.
- Draw the board so that the squares can be told apart, the stone as a plain square, and every tile with its value as text. Show the score as text left of the board, at x below 76.

`state` must hold:

| Name | Value |
|---|---|
| `board` | list of 16 numbers, one per square: the tile's value, 0 for empty, -1 for the stone |
| `score`, `moves` | numbers |
| `undos` | how many slides can be taken back now, 0 to 3 |
| `over` | true or false |
