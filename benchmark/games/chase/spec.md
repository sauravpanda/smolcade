# Chase

Eat all the dots in a maze while two ghosts follow you.

The maze is a grid of 11 columns and 7 rows of squares, 20 by 20 pixels each. Its top left corner is at (50, 30). Columns and rows are counted from 0, and a square is written as (column, row).

```
###########
#o.......o#
#.##.#.##.#
.....G.....
#.##.#.##.#
#G...P....#
###########
```

`#` is a wall, `.` a dot and `o` a power dot. The player starts at `P`. Ghost 1 starts at the upper `G`, (5, 3), and ghost 2 at the lower one, (1, 5). There are no dots under `P` and the two `G`. The maze is open at both ends of row 3: going left from (0, 3) leads to (10, 3), and the other way round.

The game moves in steps. The first step comes 15 ticks after the start of a game, and then there is one every 15 ticks. `steps` counts them.

**Each step** does these things in this order:

1. If `scared` is above 0, it goes down by 1.
2. The player remembers the direction button that was pressed last. If there is no wall in that direction, the player now faces that way. Then the player moves one square in the direction it faces, or stays if there is a wall. Before the first press it does not face any way and stays. The button does not have to be held, and a remembered direction stays remembered until another one is pressed, also after the player has turned.
3. If there is a dot in the player's square, it is eaten: 1 point for a dot, 5 for a power dot. A power dot also sets `scared` to 15, and both ghosts turn around to face the opposite way. If no dots of either kind are left, the game is won and the step ends here.
4. If a ghost is in the player's square, they meet.
5. The ghosts move, first ghost 1 and then ghost 2. While `scared` is above 0, they move only in steps whose number in `steps` is even.
6. If a ghost is in the player's square, they meet.

**How a ghost moves.** It looks at the squares next to it that are not walls, but not at the one behind it, opposite to the way it faces. (If that is the only one, it goes there.) It picks the one closest to its target, or, while `scared` is above 0, the one farthest from the player. Then it faces that way and moves there. Closeness is the straight distance between squares, without the open ends: compare (column difference)² + (row difference)². The open ends of row 3 can be used by ghosts too. If several are equally good, it takes the first of up, left, down, right. Ghosts can share a square.

- Ghost 1's target is the player's square.
- Ghost 2's target is the square 2 squares in front of the player, in the direction the player faces. It may be in a wall or outside the maze. If the player does not face any way yet, it is the player's square.
- At the start, ghost 1 faces left and ghost 2 faces right.

**When they meet:**

- While `scared` is above 0, the ghost is caught: 10 points, and the ghost goes back to its start and faces the way it did there. If both ghosts are in the player's square, both are caught.
- Otherwise the player loses 1 of 3 lives. At 0 lives the game is over and everything stays where it is. If lives are left, the player and both ghosts go back to their starts, and all face the way they did there, with no direction remembered for the player. Eaten dots stay eaten, and `steps` goes on as before. The step ends here. Two ghosts in the player's square take only 1 life.

After the game is won or over, nothing changes until `a` is pressed, which starts a new game from the beginning. `a` does nothing during a game. Directions pressed after the end are not remembered.

Draw the walls, dots, power dots, player and ghosts. Scared ghosts have another colour. Show the score and the lives as text above y = 30.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `lives`, `scared` | numbers |
| `player` | list of two numbers: column and row |
| `ghosts` | list of two such lists, for ghost 1 and ghost 2 |
| `dots_left` | number of dots left, with the power dots |
| `over`, `won` | `over` is true when no lives are left, `won` when all dots are eaten |
