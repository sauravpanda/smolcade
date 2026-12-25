# Reversi

Play a small game of reversi (Othello) against the computer, using the pointer.

- The board is 6 by 6 squares of 28 by 28 pixels. Its top left corner is at (76, 6). Squares are numbered 1 to 36, left to right and then top to bottom.
- The player is B and the computer is W. A game starts with W in squares 15 and 22 and B in squares 16 and 21.
- A move puts a disc of your own on an empty square, so that at least one enemy disc is caught. Discs are caught in a straight line, in any of the 8 directions, if every square between the new disc and another disc of yours holds an enemy disc. All discs caught by the move, in all directions, change to your side at once. A move that catches nothing is not allowed.
- On the player's turn, touching a square where a move is allowed makes that move. Any other touch does nothing. Each touch counts once, where it starts.
- On the computer's turn, touches do nothing. The computer moves half a second (30 ticks) after its turn begins. It chooses like this:
  1. If it can move into a corner of the board, it does. If it can move into several, it takes the one with the lowest number.
  2. Otherwise it takes the move that catches the most discs. If several catch the same number, it takes the one with the highest number.
- After a move, the other side is next. If the other side has no allowed move but the side that just moved has one, the other side passes: `passes` goes up by 1 and the side that just moved is next again, all at once with that move. For the computer, that is a new turn of 30 ticks.
- If neither side has an allowed move, the game is over. The side with more discs wins, and equal numbers are a draw.
- Pressing `a` at any time starts a new game, with `passes` at 0. The player moves first in the first game, the computer in the second, the player in the third, and so on, whether or not a game was played to its end.
- Draw the board so that the squares can be told apart, and the discs in two colours. Show the number of B discs as text left of the board (x below 72) and the number of W discs right of it (x above 248).

`state` must hold:

| Name | Value |
|---|---|
| `board` | list of 36 texts, one per square: `""`, `"B"` or `"W"` |
| `turn` | `"B"` or `"W"`. Not checked after the game is over |
| `black`, `white` | number of discs of each side on the board |
| `passes` | how often a side has passed in this game, both sides together |
| `winner` | `""` while playing, then `"B"`, `"W"` or `"draw"` |
