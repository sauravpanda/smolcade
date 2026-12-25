# Snake

Guide a growing snake through walls and portals.

- The field is 12 columns by 8 rows of squares, 20 by 20 pixels each. Its top left corner is at (40, 18). Columns and rows are counted from 0, and a square is written as (column, row).
- The game moves in steps. The first step comes 15 ticks after the start of a game, and then there is one every 15 ticks. `steps` counts them.
- The snake starts 3 squares long: its head at (3, 4), then (2, 4) and (1, 4). It moves to the right.
- There are walls at (6, 1), (6, 2), (5, 6) and (9, 5).
- There are two portals, at (9, 1) and (2, 6).

**Turning.** Each press of a direction button is remembered, up to 2 of them. Every step uses up the oldest remembered press, if there is one, and the snake turns that way. A press is ignored if 2 are already remembered. It is also ignored if it is the same as, or the opposite of, the last remembered press, or of the direction the snake is moving in if none is remembered. Holding a button counts as one press.

**In each step**, after turning:

1. The next square is the one in front of the head. Leaving the field on one side leads to the square on the opposite side. If the next square is a portal, the head goes to the square of the other portal instead.
2. If there is food in the next square, it is eaten. Food makes the snake 1 square longer and scores 1 point. Every 4th food of a game (the 4th, the 8th and so on) makes it 2 squares longer and scores 3 points instead.
3. The snake grows by leaving its last square where it is: one square longer in the step in which it eats, and one more in the next step if it still has to grow. In a step without growing, the last square moves away before the head arrives, so the head may enter it.
4. If the next square is a wall or a part of the snake, the snake crashes: the game is over and the snake stays as it was before this step. `steps` still counts this step.
5. Otherwise the head moves there and the rest follows.
6. If food was eaten, the next food appears. If the snake is now 12 or more squares long, the game is won.

**Food** appears at the places in this list, one after the other. After the last one, the list starts again. A place that is covered by the snake at that moment is left out, and the next one is taken.

(7, 4), (7, 0), (1, 1), (10, 6), (4, 3), (11, 2), (3, 7), (8, 3)

After a crash or a win nothing moves until `a` is pressed, which starts a new game from the beginning. `a` does nothing during a game. Directions pressed after the end are not remembered.

Draw the walls, the portals, the food and all squares of the snake, with the head in its own colour. Show the score as text above y = 18.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score` | numbers |
| `snake` | list of the snake's squares, head first, each a list of two numbers: column and row |
| `food` | list of two numbers: column and row. Not checked after a win |
| `over` | true after a crash, otherwise false |
| `won` | true after a win, otherwise false |
