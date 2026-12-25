# Gems

Swap neighbouring gems to make lines of three or more, using the pointer.

- The board is 6 by 6 squares of 26 by 26 pixels. Its top left corner is at (100, 16). Squares are numbered 1 to 36, left to right and then top to bottom.
- Every square always holds one gem of colour 1 to 5. A game starts with these colours:

```
1 2 3 4 5 1
3 4 1 2 2 3
5 5 2 1 3 4
2 1 4 4 1 5
4 3 5 1 2 2
1 2 2 3 4 1
```

- Touching a gem selects it, if none is selected. With a gem selected:
  - touching the same gem again leaves nothing selected,
  - touching a gem that is not directly left, right, above or below it selects that one instead,
  - touching a gem directly left, right, above or below it tries to swap the two, and then nothing is selected.
- Touches outside the board do nothing. Each touch counts once, where it starts.
- A **line** is 3 or more gems of one colour next to each other in a row or in a column, as long as it goes.
- If a swap makes no line anywhere, the two gems go back, nothing is selected, and nothing else changes. Otherwise `moves_left` goes down by 1, and rounds follow until there are no lines:
  1. All gems that are part of any line are removed together.
  2. Each removed gem scores 10 points times the number of the round: 10 in the first round of this swap, 20 in the second, and so on. A gem that is part of two lines scores once. Each line of 4 or more scores 20 points extra, whatever the round.
  3. The gems above empty squares fall straight down.
  4. The squares that are still empty get new gems, column by column from left to right, and in each column from the bottom up. The colours of new gems come from the list below, one after the other. After the last one it starts from the front again. Every new game starts at the front of the list.

```
3 1 4 1 5 2 2 5 3 4 4 2 1 5 3 3 2 4 5 1 2 3 5
```

- All rounds of a swap happen at once, within the same tick as the touch.
- A game has 12 moves. At `moves_left` 0 the game is over, and touches do nothing. Pressing `a` at any time starts a new game.
- Draw each gem as a square in the colour of its number, and mark the selected one, so that the mark can be seen on every square of the board. Show the score and the moves left as text, left of the board (x below 96).

`state` must hold:

| Name | Value |
|---|---|
| `board` | list of 36 numbers: the colour of the gem in each square |
| `selected` | number of the selected square, or 0 |
| `score`, `moves_left` | numbers |
| `rounds` | number of rounds of the last swap in this game that made a line, 0 before the first |
| `over` | true or false |
