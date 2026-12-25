# Breakout

Clear all the bricks with a bouncing ball.

- There are 10 bricks, 56 by 10, in 2 rows of 5. The brick centres are at x = 32, 96, 160, 224 and 288, and at y = 40 and 56.
- The paddle is 48 wide and 6 high. Its centre starts at (160, 170). It moves left and right while those buttons are held, at 4 pixels per tick (240 per second), and stops at the screen edges so that all of it stays visible.
- The ball is 6 by 6. Its centre starts at (160, 140). It starts moving straight away, right and up, at 2 pixels per tick (120 per second) along each axis.
- The ball bounces off the left, right and top of the screen.
- When it hits the paddle, it goes back up at 2 pixels per tick. Its sideways speed becomes (ball centre x - paddle centre x) / 8 pixels per tick, so the player can aim.
- When it hits a brick, that brick disappears and the ball's up or down direction reverses. At most one brick disappears per hit.
- When the ball is completely below the screen, the player loses 1 of their 3 lives. The ball goes back to its start, moving as at the start.
- At 0 lives the game is over. When the last brick disappears the game is won. In both cases nothing moves until `a` is pressed, which starts a new game with 10 bricks and 3 lives.
- Show the number of lives as text somewhere in the band between y = 0 and y = 30.

`state` must hold:

| Name | Value |
|---|---|
| `paddle_x` | x of the paddle's centre |
| `ball_x`, `ball_y` | centre of the ball |
| `bricks` | number of bricks left |
| `lives` | number of lives left |
| `over`, `won` | true or false |
