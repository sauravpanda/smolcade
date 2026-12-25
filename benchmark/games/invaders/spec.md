# Invaders

Shoot down a formation of invaders before it lands.

The field is a grid of 20 columns and 12 rows of squares, 14 by 14 pixels each. Its top left corner is at (20, 11). Columns and rows are counted from 0, and a square is written as (column, row).

- The ship is always in row 11. It starts in column 9, and a game starts with 3 lives.
- There are 4 shields in row 9, in columns 3, 7, 12 and 16. Each one starts with 3 strength.
- The formation has 15 invaders in 3 lines of 5. Its position is the square of its top left invader. The invader in line L (0 to 2) and place P (0 to 4) is 2 × P columns to the right of that position and L rows below it. Destroyed invaders leave gaps, and the position does not change because of them.
- The first wave starts at position (1, 0), marching right.

The game moves in steps. The first step comes 10 ticks after the start of a game, and then there is one every 10 ticks. `steps` counts them, through all waves.

**Each step** does these things in this order:

1. **Ship.** If `left` or `right` is held down at this moment, but not both, the ship moves one column that way, if it stays in the field.
2. **Shots.** Every shot moves up 2 rows, but one row at a time. After each row it hits what is in its square: an invader is destroyed, and a shield loses 1 strength. In both cases the shot is gone. A shot that leaves the field at the top is gone too. A shield without strength stops nothing. If there are several shots, the oldest one makes its whole move first.
3. **Firing.** If `a` is held down at this moment, fewer than 2 shots are flying, and no shot was fired in the step before (also if that shot is gone already), a new shot appears in row 10, in the ship's column. So with `a` held down from the start, and as long as nothing is hit, shots come in steps 1, 3, 7, 9, 13, 15 and so on.
4. **Marching.** The formation moves only in steps whose number can be divided by 4 while more than 10 invaders are left, by 3 while 6 to 10 are left, and by 2 while 5 or fewer are left. It moves one column in its direction. But if that would take any invader that is left out of the field, the formation moves one row down instead and turns around.
5. **Meeting.** After marching, a shot in the same square as an invader is gone, and the invader is destroyed. A shield in the same square as an invader loses all its strength.
6. **Bombs.** Every bomb moves down 1 row. If there is a shield with strength in its new square, the shield loses 1 strength and the bomb is gone. If the ship is there, the ship is hit. A bomb below row 11 is gone.
7. **Dropping.** In every step whose number can be divided by 6, one bomb is dropped. Take the lines of invaders standing above each other, P = 0 to 4. The turn goes to P = (`steps` / 6) mod 5. If no invader is left there, the turn goes to the next P, and after 4 comes 0. The lowest invader left in that place drops the bomb, which appears in the square below it, and does nothing more in this step.
8. **Hit.** If the ship was hit in this step, by one bomb or more, the player loses 1 life, and all shots and bombs disappear, also the one that was just dropped. The ship stays where it is.

Destroying an invader scores 30 in line 0, 20 in line 1 and 10 in line 2.

**At the end of a step**, look at these in this order:

- If no lives are left, or any invader is in row 10 or lower, the game is over.
- If no invaders are left in wave 1, wave 2 starts: a full formation at position (1, 2), marching right. All shots and bombs disappear. The shields, the ship and the lives stay as they are.
- If no invaders are left in wave 2, the game is won.

After the game is over or won, nothing changes until `b` is pressed, which starts a new game from the beginning. `b` does nothing during a game.

If a wave has no invaders left in the middle of a step, there is nobody to march and no bomb is dropped.

Draw the ship, the shields that have strength, the invaders, the shots and the bombs. Show the score and the lives as text anywhere.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `lives`, `wave` | numbers |
| `ship` | column of the ship |
| `position` | list of two numbers: column and row of the formation's position. The column can be below 0 when the invaders at the left are gone. Not checked after the game is won |
| `invaders` | list of 3 texts of 5 letters, one per line: `x` for an invader that is left, `.` for a gap |
| `shields` | list of 4 numbers: the strength of each shield, from left to right |
| `shots`, `bombs` | texts: the column and row of each one with a comma between them, oldest first, with one space between two. For example `9,10 4,2`. `""` if there are none |
| `over`, `won` | true or false. `over` stays false when the game is won |
