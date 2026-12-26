# Runner

Run to the goal through a world that scrolls by itself, and jump over, duck under or break what is in the way.

The world is made of squares, 16 by 16 pixels each. A square is written as (column, height). Columns are counted from 0 and go on to the right without an end. Height 0 is the row just above the ground, height 1 the row above that, and so on.

The runner is always in column `distance`. Upright, the runner fills two squares: the one at `height` and the one above it. While ducking, the runner fills only the one at `height`.

**The view.** Column c is drawn from x = 16 × (c - `distance` + 3) to 16 pixels further right, so the runner is always at x = 48 to 64, and the columns from `distance` - 3 to `distance` + 16 are seen. Height h is drawn from y = 132 - 16 × h to 16 pixels further down. The ground is drawn from y = 148 to 164.

**Things** stand or float in one square each. None of them ever falls, and two may be in the same square.

| Letter | Thing | What happens when the runner meets it |
|---|---|---|
| `c` | crate | It is gone. If the runner is ducking (also in the air), this scores 5. Otherwise the runner is hit |
| `b` | bar | The runner is hit. The bar stays |
| `f` | bird | If this happens while the runner moves **down** in part 3 of a step, in either square of the runner, the bird is gone, this scores 10, and the runner bounces (see part 3), whether `safe` is above 0 or not. If it happens at any other moment, the runner is hit; the bird is gone, but if `safe` was above 0 it stays |
| `o` | coin | It is collected and gone |
| `m` | magnet | It is gone, and `magnet` becomes 12 |
| `s` | shield | It is gone, and `shield` becomes true |

**Meeting.** The runner meets things only at these moments: each time the runner has moved by one square (parts 2 and 3), and when a bird has moved into a square of the runner (part 4). After moving, the runner meets all things that are in the squares the runner fills now, in the order in which they are in `things`. When a bird has moved, only that bird is met. Ducking or standing up alone meets nothing.

**A hit.** If `safe` is above 0, a hit does nothing at all. Otherwise, if `shield` is true, it becomes false; if not, the runner loses 1 life and `streak` becomes 0. In both of these cases `safe` becomes 6.

**Collecting a coin** adds 1 to `coins` and then 1 to `streak`. Then it scores 1 if `streak` is now 1 to 5, 2 if it is 6 to 10, and 3 if it is more than 10. If `coins` can now be divided by 15 and the runner has 1 or 2 lives, the runner gets 1 more life.

**Standing.** The runner stands if `rise` is 0 or less and one of these is true: `height` is 0 and there is ground in the runner's column, or there is a crate in the runner's column at `height` - 1.

The game moves in steps. The first step comes 6 ticks after the start of a game, and then there is one every 6 ticks. `steps` counts them. **Each step** does these things in this order:

1. **Buttons.** The runner ducks in this step if `down` is held down at this moment, and is upright if it is not.
   - If the runner ducks and does not stand, `rise` becomes -2.
   - `up` counts as pressed if it is held down in this step and was not in the step before. In the first step of a game it is enough that it is held down. A press that begins and ends between two steps does not count.
   - If `up` is pressed and the runner is not ducking: a standing runner jumps, so `rise` becomes 2. A runner that does not stand can do the same once, the second jump. After that no other jump is possible until the second jump is given back (part 3).
   - If `up` is pressed while the runner is ducking, the press is lost.
2. **Running.** The runner moves to the right, one column at a time, at the same height. The number of columns depends on `distance` at the start of this step: 1 if it is below 80; if it is 80 to 179, 2 in steps with an even number and 1 in the others; 2 if it is 180 or more. After each column the runner meets what is there.
3. **Height.**
   - If `rise` is above 0, the runner moves up that many squares, one at a time, and meets things after each one. The runner never gets above height 6: a move that would do so is left out.
   - If `rise` is below 0, the runner moves down, one square at a time, 1 square for -1 and 2 squares for -2, and meets things after each one. Before each square, look whether the runner stands. If so, the moving ends.
   - If the runner meets a bird while moving down, the runner bounces: after everything in these squares is met, the moving ends, `rise` becomes 2 and the second jump is given back.
   - If the runner moves down from height 0, the runner has **fallen into a gap** and loses 1 life, even with a shield or while `safe` is above 0. The shield stays. The moving ends, `height` becomes 4, `rise` 0, `streak` 0 and `safe` 6, and the second jump is given back. The runner meets nothing at this new place.
   - At the end of this part, unless the runner bounced or fell into a gap in this step: if the runner stands, `rise` becomes 0 and the second jump is given back. Otherwise `rise` goes down by 1, but never below -2.
4. **Birds.** In steps with an even number, every bird moves one column to the left, in the order of `things`. They fly through everything else. A bird that has moved into a square of the runner is met.
5. **Magnet.** If `magnet` is above 0, all coins in the columns `distance` to `distance` + 3 are collected, at any height, in the order of `things`. Then `magnet` goes down by 1. This also happens in the step in which a magnet was met.
6. **Safe time.** If `safe` is above 0, it goes down by 1, also in the step in which it became 6.
7. **Track.** All things and gaps in columns below `distance` - 3 are removed. If a coin is among them, `streak` becomes 0. Then new pieces are added, see below.
8. **The end.** If there are no lives left, the game is over. Otherwise, if `distance` is 300 or more, the game is won, and each life left scores 50.

A step is always done to its end, also if the last life is lost in the middle of it. `lives` never goes below 0.

So a jump from the ground with nothing in the way gives the heights 2, 3, 3, 2, 0 at the end of the five steps, and `rise` is then 1, 0, -1, -2, 0.

**The track** is made of pieces, one right after the other. The first piece starts at column 10. The columns before it have ground and nothing else. Pieces are added at the start of a game and in part 7 of each step: as long as the column where the next piece starts is `distance` + 16 or less, that piece is added as a whole, even if it goes on beyond the view.

A number chooses each piece. It is 55 at the start of a game. For each piece, first the number becomes (number × 13 + 7) mod 64, and then the piece is number / 8, rounded down. So the first four pieces are 2, 6, 0 and 7.

| Piece | Length | Gaps in columns | Things, in this order |
|---|---|---|---|
| 0 | 8 | | `o2,0 o3,0 o4,0 o5,0` |
| 1 | 11 | 4 5 6 | `o4,3 o5,3 o6,3` |
| 2 | 11 | | `c4,0 c8,0 o8,1` |
| 3 | 10 | | `b4,1 o4,0 b5,1 o5,0` |
| 4 | 12 | | `c5,0 c5,1 o5,2 o6,2` |
| 5 | 13 | | `m3,0 o6,4 o7,5 o8,4 o9,0` |
| 6 | 13 | 5 6 7 8 | `s6,4 o10,0` |
| 7 | 14 | | `f9,1 o4,1 f13,0 o11,3` |

A thing is written here as its letter, its column and its height. Columns are counted from the start of the piece: 0 is its first column. Columns that are not gaps have ground.

**A new game** starts with 3 lives, at `distance` 0 on the ground, upright, with the second jump possible, no shield, and 0 for everything else. After the game is over or won, nothing changes until `a` is pressed, which starts a new game from the beginning, with the same track. `a` counts as pressed only at the moment it goes down: if it was already held down when the game ended, it must be let go and pressed again. `a` does nothing during a game.

Draw the ground, with the background showing in the gaps, and in the squares that are seen the runner and all things. In each square fill at least the middle 12 by 12 pixels. The runner, the six kinds of things and an empty square must all look different from each other. Where two are in the same square, either may be on top. Show the score and the lives as text above y = 20.

`state` must hold these values, and after the end they stay as they were at the end of the last step:

| Name | Value |
|---|---|
| `steps`, `distance`, `height`, `rise`, `lives`, `coins`, `streak`, `score` | numbers |
| `magnet`, `safe` | numbers: the steps that are left, 0 for none |
| `ducking`, `shield` | true or false |
| `things` | text: the letter, the column in the world, a comma and the height of each thing, in the order they were added, with one space between two. For example `c14,0 c18,0 o18,1`. `""` if there are none. Things beyond the view that are already added are in it too |
| `gaps` | text: the column in the world of each column without ground, from left to right, with one space between two. `""` if there are none |
| `over`, `won` | true or false. `over` stays false when the game is won |
