# Kalah

Two players sow seeds on the same screen, using the pointer.

- Player 1 has houses 1 to 5, along the bottom from left to right. Their centres are at x = 80, 120, 160, 200 and 240, and y = 130. Player 2 has houses 6 to 10, along the top from right to left: house 6 is at x = 240, house 10 at x = 80, and all have y = 50. Each house is a square of 32 by 32.
- Player 1's store is at the right, with its centre at (290, 90). Player 2's store is at the left, with its centre at (30, 90). Each store is 32 wide and 100 high.
- A game starts with 4 seeds in every house and none in the stores. Player 1 moves first in the first game, player 2 in the second, player 1 in the third, and so on.
- The ring goes: houses 1, 2, 3, 4, 5, player 1's store, houses 6, 7, 8, 9, 10, player 2's store, and back to house 1.
- **Sowing.** Touching one of your own houses that has seeds takes all of them out and puts them one by one into the next places of the ring. The other player's store is skipped, and so is the house the seeds came from.
- **Extra move.** If the last seed falls into your own store, you move again. But nobody gets more than 2 extra moves in a row: if it happens again on the second extra move, the other player is next.
- **Capture.** If the last seed falls into one of your own houses that was empty just before it fell, and the house straight across (same x) has seeds, then that last seed and all seeds across go into your store. If the house across is empty, nothing is captured and the seed stays.
- **End.** After each sowing, with its capture, the game ends if all 5 houses of one player are empty, whoever is next. All seeds still in the other player's houses then go into that other player's store. The player with more seeds wins, and equal numbers are a draw.
- **Taking back.** Pressing `b` takes back the last sowing with everything it caused, also the end of the game. Only one sowing can be taken back: pressing `b` again does nothing until there has been another sowing. A new game has nothing to take back.
- Touching anything else does nothing while a game goes on. Each touch counts once, where it starts.
- After the end, the next touch anywhere starts the next game. That touch does not sow.
- Draw every house and store as a rectangle with its number of seeds as text on it.

`state` must hold:

| Name | Value |
|---|---|
| `houses` | list of 10 numbers: the seeds in houses 1 to 10 |
| `stores` | list of two numbers: the seeds in the stores of player 1 and player 2 |
| `turn` | 1 or 2: who is next. Not checked after the game ends |
| `extra` | how many extra moves in a row the player who is next has got: 0, 1 or 2. Not checked after the game ends |
| `can_undo` | true or false |
| `winner` | 0 while playing, then 1 or 2, or 3 for a draw |
