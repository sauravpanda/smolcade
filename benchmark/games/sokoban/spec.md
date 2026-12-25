# Box pusher

Push two boxes onto their targets.

The level is a grid of 10 columns and 7 rows. Each square is 20 by 20 pixels, and the top left corner of the grid is at (60, 20). Columns and rows are counted from 0.

```
##########
#........#
#..B..T..#
#P...#...#
#..B..T..#
#........#
##########
```

`#` is a wall, `P` the player, `B` a box, `T` a target and `.` is empty.

- Each press of a direction button moves the player one square, at once. Holding the button does not move it again.
- The player cannot walk into walls. Walking into a box pushes it one square, if the square behind it has no wall and no other box. Otherwise nothing happens.
- `moves` counts the presses that moved the player.
- When both boxes are on targets, the level is won and the direction buttons do nothing.
- Pressing `b` at any time puts everything back to the start.
- Draw the walls, targets, boxes and player. Show the number of moves as text in the band between y = 0 and y = 20.

`state` must hold:

| Name | Value |
|---|---|
| `player` | list of two numbers: column and row |
| `boxes` | list of two lists of two numbers: column and row of the box that starts in row 2, then of the one that starts in row 4 |
| `moves` | number |
| `won` | true or false |
