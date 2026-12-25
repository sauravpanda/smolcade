# Draughts

A small game of draughts (checkers) for two players on the same screen, using the pointer.

- The board is 6 by 6 squares of 28 by 28 pixels. Its top left corner is at (76, 6). Rows and columns are counted from 0, and row 0 is at the top. Squares are numbered 1 to 36, left to right and then top to bottom.
- A square is dark if its row and column add up to an odd number. Pieces stand and move only on dark squares.
- White has a man on each dark square of rows 4 and 5, black on each dark square of rows 0 and 1. White goes first. White's forward is up, black's is down.
- **Steps.** A man moves one square diagonally forward, onto an empty square. A king moves one square diagonally in any direction.
- **Captures.** A piece captures by jumping diagonally over an enemy piece right next to it, onto the empty square right behind it. The enemy piece is removed. Men capture only forward, kings in any direction.
- **Captures come first.** If a player can capture with any piece, that player must capture: no steps are allowed in that turn.
- **Chains.** If the piece that captured can capture again from where it landed, the turn goes on, and that same piece must capture again. The turn ends when it cannot.
- **Kings.** A man that reaches the last row (row 0 for white, row 5 for black) becomes a king, and the turn ends at once, even if the new king could capture again.

How the pointer works:

- Touching one of the current player's pieces that has an allowed move selects it. It stays selected if touched again. Touching another such piece selects that one instead.
- With a piece selected, touching a square it may move to makes that move. After the move nothing is selected, unless a chain goes on: then the capturing piece stays selected, and every touch does nothing except on a square where it can capture again.
- Outside a chain, touching anything else, also outside the board, leaves nothing selected.
- Holding the pointer down, or sliding it, does nothing more: each touch counts once, where it starts.

How a game ends, looked at after every turn:

1. If the player who is next has no allowed move, or no pieces, the other player wins.
2. Otherwise, if 16 turns in a row had no capture, it is a draw. `quiet` counts these turns, at the end of each one. Every capture sets it to 0 at once.

After the end, the next touch anywhere starts a new game. That touch does not select anything.

Draw the board with dark and light squares, the pieces in two colours, and mark kings with the text K.

`state` must hold:

| Name | Value |
|---|---|
| `board` | list of 36 texts, one per square: `""` for empty, `"w"` and `"b"` for men, `"W"` and `"B"` for kings |
| `turn` | `"w"` or `"b"`: who is next. Not checked after the game ends |
| `selected` | number of the selected square, or 0 |
| `quiet` | number of turns in a row without a capture |
| `winner` | `""` while playing, then `"w"`, `"b"` or `"draw"` |
