# Catch

Catch falling balls with a paddle.

- The paddle is 40 wide and 8 high. Its centre starts at (160, 170). It moves left and right while those buttons are held, at 4 pixels per tick (240 per second), and stops at the screen edges so that all of it stays visible.
- There is one ball, 8 by 8. It starts with its centre at y = 10, at a random x where all of it is on screen. It falls straight down at 2 pixels per tick (120 per second).
- When the ball touches the paddle, the score goes up by 1.
- When the ball is completely below the screen, the player loses 1 of their 3 lives.
- After either, the ball goes back to y = 10 at a new random x.
- At 0 lives the game is over. Nothing moves and nothing changes until `a` is pressed, which starts a new game with score 0 and 3 lives.
- Show the score as text in the top left corner.

`state` must hold:

| Name | Value |
|---|---|
| `paddle_x` | x of the paddle's centre |
| `ball_x`, `ball_y` | centre of the ball |
| `score`, `lives` | numbers |
| `over` | true or false |
