# Flappy

Fly through the gaps between pipes.

- The bird is 10 by 10. Its centre starts at (60, 90) and x never changes. It starts falling straight away.
- Gravity adds 0.1 pixels per tick to its downward speed every tick (360 pixels per second, per second).
- Each press of `a` sets its speed to 2.4 pixels per tick upwards (144 per second), whatever its speed was. Holding `a` does not flap again.
- There is one pair of pipes, 30 wide, one from the top of the screen and one from the bottom, with a gap 70 high between them. The pair starts with its centre at x = 335 and moves left at 1.5 pixels per tick (90 per second).
- The y of the gap's centre is random, from 55 to 125.
- When the pair is completely off the left side, it goes back to x = 335 with a new random gap.
- The score goes up by 1 each time the centre of the pair passes the bird's centre.
- The game is over when the bird touches a pipe, or touches the top or bottom of the screen. Nothing moves and nothing changes until `a` is pressed, which starts a new game from the beginning.
- Show the score as text in the top left corner, on top of the pipes.

`state` must hold:

| Name | Value |
|---|---|
| `bird_y` | y of the bird's centre |
| `pipe_x` | x of the pipes' centre |
| `gap_y` | y of the gap's centre |
| `score` | number |
| `over` | true or false |
