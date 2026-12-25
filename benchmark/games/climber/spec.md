# Climber

Jump from platform to platform, collect 5 coins and reach the door.

All places are centres, in pixels, and all speeds are per tick. There are 60 ticks per second.

| Thing | x, y | Size |
|---|---|---|
| Player at the start | 20, 154 | 10 by 12 |
| Left ground | 60, 170 | 120 by 20 |
| Right ground | 255, 170 | 130 by 20 |
| Platforms | 90, 123 and 275, 83 and 160, 48 and 40, 63 | 40, 50, 40 and 40 wide, all 6 high |
| Moving platform | starts at 140, 103 | 30 by 6 |
| Coins 1 to 5 | 90, 110 and 275, 70 and 160, 35 and 40, 50 and 285, 150 | 8 by 8 |
| Spikes | 240, 156 | 20 by 8 |
| Door | 312, 150 | 12 by 20 |

**Each tick** does these things in this order:

1. The moving platform moves 1 pixel. It starts to the right, and turns around whenever its x is 200 or 140. If the player is standing on it, the player moves 1 pixel with it.
2. While `left` or `right` is held, but not both, the player moves 2 pixels that way. The player's x always stays from 5 to 315.
3. **Jump.** The player jumps if both of these are true. Then the player's speed becomes 5 pixels upwards, and that press is used up.
   - `a` was pressed down in this tick or in one of the 6 ticks before it, and that press has not been used up. Holding `a` is one press.
   - The player is standing, or was standing in one of the last 6 ticks and has not jumped since. So a jump still works just after walking off an edge.
4. If `a` is not held and the player is moving up faster than 2, the speed becomes 2 upwards. So a short press makes a low jump.
5. Falling adds 0.25 downwards to the speed, up to a speed of 5 downwards. Then the player moves up or down by the speed.
6. **Landing.** If the player is moving down, was completely above a platform or ground before this move (touching its top counts as above), is not above it any more now, and overlaps it sideways, the player is put on top of it and stands there with speed 0. In every other case the player is not standing. Nothing else stops the player: platforms and ground can be passed from below and from the sides.
7. A coin that overlaps the player is collected.
8. If the player overlaps the spikes, or the player's y is more than 200 (below the screen), the player loses 1 of 3 lives. Even after the last life, the player is then back at the start, standing, with speed 0 and no press to use up. Collected coins stay collected, and the moving platform carries on.
9. If the player overlaps the door and has all 5 coins, the game is won.

At 0 lives the game is over. After the game is over or won, nothing moves until `a` is pressed, which starts a new game from the beginning, also with the moving platform at its start. That press does not make the player jump.

Draw everything in the table; collected coins disappear. Show the lives as text anywhere.

`state` must hold:

| Name | Value |
|---|---|
| `x`, `y` | centre of the player |
| `platform_x` | x of the moving platform |
| `coins` | list of 5 true or false: which coins are collected, coins 1 to 5 |
| `lives` | number |
| `over`, `won` | true or false. `over` stays false when the game is won |
