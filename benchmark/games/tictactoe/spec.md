# Tic-tac-toe

Two players take turns on the same screen, using the pointer.

- The board is 3 by 3 squares of 50 by 50 pixels. Its top left corner is at (85, 15). Squares are numbered 1 to 9, left to right and then top to bottom.
- X goes first. Touching an empty square puts the current player's mark there, and the other player is next. Holding the pointer down, or sliding it to another square without letting go, does nothing more.
- Touching a taken square, or outside the board, does nothing.
- Three equal marks in a row, column or diagonal win. If the board is full without a winner, it is a draw.
- After a win or a draw, the next touch anywhere clears the board for a new game, with X first. That touch does not place a mark.
- Draw the board so that the squares can be told apart, and draw each mark in its square as the text X or O.

`state` must hold:

| Name | Value |
|---|---|
| `board` | list of 9 texts, one per square: `""`, `"X"` or `"O"` |
| `turn` | `"X"` or `"O"`: who is next. Not checked after the game ends |
| `winner` | `""` while playing, then `"X"`, `"O"` or `"draw"` |
