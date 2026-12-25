# Cavern

Run and jump through a cave that is four screens wide, seen from the side, and reach the exit with enough gems.

The cave is a grid of 64 columns and 8 rows of squares, 20 by 20 pixels each. Columns and rows are counted from 0, and a square is written as (column, row). This is the map of the cave at the start of a game, row 0 first:

```
################################################################
#...............................................#......o.....#.#
#.......oC...........o..F..........oo........K..#......#..F..#.#
#......###...o............................o.###.#......#o...o#.#
#..........................o....................#....C.#..o..#.#
#.S.oo....W......C.......P....N..==..==.........D.P..C.#.K.W.DX#
#############^^#####^^^#####=###^^^^^^^^########################
################################################################
```

| Letter | Meaning |
|---|---|
| `#` | rock |
| `.` | an empty square |
| `S` | where the player starts (otherwise an empty square) |
| `o` | gem |
| `K` | key |
| `D` | door |
| `P` | checkpoint. The one in column 25 is checkpoint 1, the one in column 50 is checkpoint 2 |
| `X` | exit |
| `^` | spikes |
| `=` | crumbling floor |
| `C` | crate |
| `W` | walker |
| `F` | flyer |
| `N` | nest |

The player, crates, creatures and stones each take up one square and move from square to square. Walkers and flyers are called creatures. **Solid** squares are those with rock, a door, a crumbling floor that is not gone, or a crate. Nothing can move into a solid square, except as described for doors and crates below. The player and creatures do not make a square solid. Gems, keys, spikes, checkpoints, the nest and the exit do not either: other things can be in the same square and do nothing to them, unless a rule says so.

The view shows 16 columns: those from `view` to `view` + 15. The square (column, row) is drawn with its top left corner at ((column − `view`) × 20, 20 + row × 20). What is in other columns is not seen. A game starts with `view` 0, 3 lives, 0 points, no gems and no keys.

The game moves in steps. The first step comes 8 ticks after the start of a game, and then there is one every 8 ticks. `steps` counts them. Buttons are looked at only in steps.

**Coming to a square.** Each time the player moves to a new square, also in the middle of a longer move, look at these in this order:

1. If a stone or spikes are there, the player is hurt. The stone is gone. Then 2 and 3 are left out: nothing is taken, and a creature in the same square is not stomped, but stays.
2. If one or more creatures are there and the player came from above, the player stomps them: they are all destroyed. Each one gives 20 points and leaves a dropped gem in this square. The player's speed becomes −3 and the player moves no further in this step. If the player came from the side or from below, the player is hurt instead, and the creatures stay.
3. If the player was not hurt, the player takes what is in the square: a gem from the map or a gem dropped in an earlier step gives 10 points and counts as 1 in `gems`, and each time `gems` reaches a number that can be divided by 8, the player gets 1 more life. A key counts as 1 in `keys`. A checkpoint becomes the active one, in place of the one before, also if that one had the higher number. A gem that was dropped by the stomp just now stays.

Things are taken only when the player comes to their square, not by staying in it.

**Being hurt.** The player is also hurt when a stone, a crate or a creature comes to the player's square or appears in it. A player who was hurt does nothing more in this step, but stays in that square until the end of the step, and everything else goes on. `speed` keeps the value it has at that moment. So if the player is hurt in part 2 of the step, part 3 is left out and `speed` does not change. Being hurt several times in one step counts once.

**Each step** does these things in this order:

1. **Timers.** A dropped gem that appeared in step s disappears in step s + 15, if it was not taken. A crumbling floor that began to crumble in step s is gone in step s + 4. It comes back in step s + 19, whole again. But if the player, a crate or a creature is in its square then, it comes back in the first later step in which none of them is there at this moment.
2. **Sideways.** If `left` or `right` is held down in this step, but not both, the player moves one column that way, if the square there is not solid. This works in the air too. Two solid things can give way:
   - A door: if the player has a key, the door is gone for the rest of the game, `keys` goes down by 1, and the player moves into its square.
   - A crate: if the square below the player is solid, and the next square behind the crate is not solid and has no creature in it, the crate moves one column that way and the player moves into the square where it was. A crate that stands on the pushed one does not move with it. A stone or anything else that is not solid and not a creature does not stop the crate: it is then in the same square as the crate, and a stone there goes on falling from that square in part 5.
3. **Up and down.** The player has a whole-number `speed`. Below 0 is up. It is 0 at the start of a game.
   - If `speed` is 0 or more and the square below the player is solid, the player is standing: `speed` becomes −2 if `a` is held down in this step and was not in the step before, otherwise 0. In the first step of a game, `a` counts as not held in the step before.
   - Otherwise 1 is added to `speed`, but it never goes above 2.
   - Then the player moves as many rows as `speed` says, one row at a time, up if it is below 0 and down if it is above 0. If the next square is solid, the player stops before it and `speed` becomes 0. If nothing stops the player, `speed` keeps its value, also when the player has just reached the ground.
   - After that, also if the player has stomped a creature in this step, if the square directly below the player has a crumbling floor that is not gone and does not crumble yet, it begins to crumble.
4. **Crates.** Every crate with a square below it that is not solid falls 1 row. The crates in the lowest row go first, so a crate that stands on a falling one falls with it. The player and creatures do not hold a crate up. Creatures in its new square are destroyed: each gives 50 points and leaves no gem.
5. **Stones.** Every stone falls 2 rows, one row at a time. It is gone when its next square is solid, or when it hits the player. It falls past everything else.
6. **Creatures.** The walkers act first and then the flyers, each in the order of `state`. A creature acts only if its column is in the view (as it was left by the step before). Otherwise it waits. This is looked at once for each creature, before it acts: a flyer that moves out of the view can still drop a stone in the same step. Creatures do not get in each other's way.
   - A **walker** with a square below it that is not solid falls 1 row, in every step. Otherwise it does something only in steps with an even number: it moves one column in its direction. But if the next square is solid, or the square below that next square is not solid, it stays and turns around instead.
   - A **flyer** moves one column in its direction in every step. But if the next square is solid, or is more than 4 columns away from the column where the flyer started, it stays and turns around instead. After that, in steps whose number can be divided by 8, the flyer drops a stone if the player is in a lower row than the flyer (a greater row number), at most 3 columns to the left or right, and the square below the flyer is not solid. The stone appears in the square below the flyer. It falls from the next step on. If the player is in that square, the player is hurt and the stone is gone at once.
7. **Nest.** In steps whose number can be divided by 20, if the nest's column is in the view (as it was left by the step before) and fewer than 2 walkers that came from the nest are alive, a new walker appears in the nest's square.
8. **End of the step.** If the player was hurt, the player loses 1 life. A life that was gained earlier in this step has already been added then. If no lives are left, the game is over and everything stays as it is. If lives are left, the cave is put back, see below. If the player was not hurt, is in the square of the exit and has 10 `gems` or more, the game is won, and the player gets 50 points for each life left. With fewer gems the exit does nothing.
9. **View.** If the player's column is less than `view` + 6, `view` becomes the column − 6. If it is more than `view` + 9, `view` becomes the column − 9. But `view` is never below 0 or above 48. This happens in every step, also in the last one of a game.

All creatures begin by going left, also those that come from the nest and those that are put back.

**The cave is put back** after a life is lost:

- The player is in the square of the active checkpoint, or in the square `S` if there is none yet, with `speed` 0.
- All crates, and the walkers and flyers from the map, are back in their places from the map, also those that were destroyed. The walkers from the nest are gone.
- All stones and dropped gems are gone. All crumbling floors are whole, and none of them crumbles.
- Everything else stays as it is: points, `gems`, `keys`, the active checkpoint, `steps`, `view` until it follows the player. Gems and keys that were taken do not come back, and doors that were opened stay open. If `a` was held down in the last step, it still counts as held.

After the game is over or won, nothing changes until `b` is pressed, which starts a new game from the beginning, with the whole cave as in the map. `b` does nothing during a game.

**Drawing.** Draw everything that is in the view, at least 8 by 8 pixels large and inside its square. These must all look different from each other: rock, crumbling floor, door, crate, spikes, gem, key, the active checkpoint, any other checkpoint, nest, exit, walker, flyer, stone, the player and an empty square. A dropped gem looks like a gem. A crumbling floor that is gone looks like an empty square. If several things are in one square, any of them may be on top. Show the lives, the points, the gems and the keys as text above y = 20, and draw nothing else there.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `lives`, `score`, `gems`, `keys`, `view` | numbers |
| `column`, `row`, `speed` | numbers: the square of the player and the speed |
| `doors` | number of doors that are still there |
| `checkpoint` | number of the active checkpoint, 1 or 2, or 0 if there is none yet |
| `crates` | text: the column and row of each crate with a comma between them, with one space between two crates. The crates stay in the order of the columns they have in the map, the upper one first in the same column. So it starts as `9,2 17,5 53,4 53,5` |
| `walkers` | text of the same form: first those from the map, in the order of their columns in the map, then those from the nest, oldest first |
| `flyers` | text of the same form, in the order of their columns in the map |
| `stones`, `dropped` | texts of the same form: the stones and the dropped gems, oldest first. If two appeared in the same step, the order is that in which they appeared |
| `gone` | text of the same form: the crumbling floors that are gone, the one that has been gone for the longest first |
| `over`, `won` | true or false. `over` stays false when the game is won |

Each text is `""` if there are none.
