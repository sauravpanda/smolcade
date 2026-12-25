# Crossing

Hop across a road without being hit.

- The player is 16 by 16. Its top left corner starts at (152, 162).
- Each press of a direction button moves the player exactly 20 pixels that way, at once. Holding the button does not move it again. A hop that would put any part of the player off screen does nothing.
- There are four cars, 32 by 16, one in each lane. Their positions are given by the top left corner:

| Car | y | Starts at x | Moves |
|---|---|---|---|
| 1 | 142 | 0 | right, 1 pixel per tick (60 per second) |
| 2 | 122 | 288 | left, 1.5 pixels per tick (90 per second) |
| 3 | 82 | 0 | right, 2 pixels per tick (120 per second) |
| 4 | 62 | 288 | left, 2.5 pixels per tick (150 per second) |

- When a car is completely off one side of the screen, it comes back in from the other side.
- When the player reaches y = 2, the score goes up by 1 and the player goes back to the start.
- When a car touches the player, the player loses 1 of their 3 lives and goes back to the start. The cars carry on.
- At 0 lives the game is over. Nothing moves and nothing changes until `a` is pressed, which starts a new game from the beginning.
- Show the score as text in the top left corner.

`state` must hold:

| Name | Value |
|---|---|
| `player_x`, `player_y` | top left corner of the player |
| `cars_x` | list of four numbers: x of each car's left edge, in the order above |
| `score`, `lives` | numbers |
| `over` | true or false |
