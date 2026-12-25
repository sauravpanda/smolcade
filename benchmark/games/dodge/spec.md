# Dodge

Stay away from three moving blocks for as long as possible.

- The player is 12 by 12. Its top left corner starts at (154, 84). It moves in all four directions while those buttons are held, at 2 pixels per tick (120 per second) along each axis, so two buttons together move it diagonally. All of it always stays on screen.
- There are three blocks, 16 by 16. Their top left corners start at x = 0 and at y = 30, 80 and 140. They move right at 1, 1.5 and 2 pixels per tick (60, 90 and 120 per second). Each block turns around when it reaches a side of the screen, so it keeps moving back and forth.
- When a block touches the player, the game is over. Nothing moves and nothing changes until `a` is pressed, which starts a new game from the beginning.
- Show the number of whole seconds survived as text in the top left corner.

`state` must hold:

| Name | Value |
|---|---|
| `player_x`, `player_y` | top left corner of the player |
| `blocks_x` | list of three numbers: x of each block's left edge, in the order above |
| `seconds` | whole seconds survived in this game |
| `over` | true or false |
