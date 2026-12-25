# Swarm

Stay alive in the middle of a growing swarm of monsters. The buttons only move the player and use bombs: the shooting goes by itself.

The field is seen from above. It is a grid of 40 columns and 20 rows of squares, 8 by 8 pixels each. Its top left corner is at (0, 20). Columns and rows are counted from 0, and a square is written as (column, row).

The game moves in steps. The first step comes 6 ticks after the start of a game, and then there is one every 6 ticks. `steps` counts them. The player wins by still being alive at the end of step 200.

A game starts with the player on (20, 10), 6 health, level 1, 0 points, 1 bomb, and nothing else in the field.

**Two rules that are used in many places**

- The **distance** between two squares is the column difference or the row difference, whichever is greater. So all 8 squares around a square have distance 1 from it.
- **One square towards** a target means: the column changes by 1 in the direction of the target's column, or stays if the columns are equal, and at the same time the row changes by 1 in the direction of the target's row, or stays if the rows are equal. So it is often diagonal.

"The nearest monster" is the one with the smallest distance. If several have the same distance, it is the oldest of them, which is the one that came first.

**Monsters**

| Kind | Letter | Health | Walks | Bite | Its gem is worth |
|---|---|---|---|---|---|
| crawler | `c` | 1 | in every step whose number can be divided by 2 | 1 | 1 |
| bat | `b` | 1 | in every step | 1 | 2 |
| giant | `g` | 4 | in every step whose number can be divided by 3 | 2 | 3 |

**A monster is destroyed** as soon as its health is 0 or below. This always means the following, whatever destroyed it:

- It is removed at once, and `destroyed` goes up by 1.
- If `destroyed` can now be divided by 12, it leaves a magnet on its square. Otherwise it leaves a gem there, with the worth from the table.
- If it was a giant, two new crawlers come: one on the square to the left of the giant's square, then one on the square to the right of it. A crawler that would be outside the field does not come. The new crawlers are the newest monsters. They are there at once, so everything later in the same step deals with them too.

**Each step** does these things in this order:

1. **Player.** The player moves by one column if `left` or `right` is held down at this moment, and by one row if `up` or `down` is held down at this moment. Both can happen in the same step. `left` and `right` together cancel each other, and so do `up` and `down`. The player stays inside the field: a column or a row that would leave it does not change, but the other one still can.
2. **Bomb.** If `a` is held down in this step and was not held down in the step before, and the player has a bomb, one bomb is used up. (In the first step of a game, `a` counts as not held down in the step before.) Every monster that is in the field at this moment, at a distance of 4 or less from the player, loses 3 health, the oldest first. Crawlers that come out of a giant destroyed by this bomb lose nothing.
3. **Magnets.** If there are one or more magnets on the player's square, all magnets on that square disappear, and all gems that are in the field start to fly. Magnets never disappear in another way.
4. **Gems.** Do this for every gem, the oldest first:
   - A gem that lies still starts to fly if its distance to the player is not greater than the player's reach. The reach is 2 at the start of a game. A gem that has started to fly never stops, however far the player goes.
   - A gem that flies, also one that has just started, moves up to 2 squares, one square after the other, each time one square towards the player. It is collected as soon as it is on the player's square, also if it was there already before moving.
   - A gem that still lies still disappears in the 30th step after the step in which it was left. For example, a gem left in step 10 disappears in step 40, unless it starts to fly in step 40 or earlier.
   - A collected gem disappears and adds its worth to the points. If there are now at least 3 + 2 × level points, the player pays that many points and goes up by one level, which gives the upgrade below at once. It already counts for the next gem in this step.
5. **Shots fly.** Do this for every shot, the oldest first. Each shot is aimed at one monster. It moves up to 3 squares, one square after the other. For each of these squares:
   - If the monster it is aimed at has been removed, the shot is now aimed at the monster nearest to the shot. If there are no monsters, the shot disappears.
   - The shot moves one square towards the monster it is aimed at. (If it is on that monster's square already, it stays there.)
   - If there is any monster on the shot's square now, the oldest one there loses 1 health, and the shot disappears.

   A shot that is still there after moving in 4 steps disappears at the end of its move in the 4th of them. The step in which it was shot does not count.
6. **Shooting.** The player shoots if at least one monster is at a distance of 12 or less, and at least as many steps as the pace have passed since the step in which the player last shot. (With a pace of 5, a player who shot in step 7 can shoot again in step 12 or later.) In a game in which the player has not shot yet, only the distance matters. The pace is 5 at the start of a game. The player shoots as many shots at once as the number of barrels, which is 1 at the start: the first is aimed at the nearest monster, the second at the second nearest, and so on. Every shot needs another monster at a distance of 12 or less. If there are fewer such monsters than barrels, there are only that many shots. New shots appear on the player's square and do nothing more in this step.
7. **Monsters walk.** Do this for every monster that walks in this step, the oldest first. A monster on the player's square stays there. Another monster moves one square towards the player, like this:
   - Bats fly over everything. They always move.
   - A crawler or a giant does not move onto a square where another monster of any kind is at this moment. If the square towards the player is taken, it tries to change only its column, and if that square is taken too, it tries to change only its row. If this is not possible either, or would not move it at all, it stays.
8. **Bites.** If there are monsters on the player's square, and the player was not bitten in one of the 5 steps before this one, the player is bitten: the player loses the bites of all monsters on that square together. `health` never goes below 0. Then all bats on that square disappear. These bats are not destroyed: they leave nothing and do not count. The other monsters stay. If the player is not bitten in this step, because of a bite in the 5 steps before, nothing happens in this part, and the bats stay too.
9. **New monsters.** In every step whose number can be divided by 4, new monsters come: 1 in steps 4 to 40, 2 in steps 41 to 80, 3 in steps 81 to 120, 4 in steps 121 to 160 and 5 in steps 161 to 200. They do nothing more in this step. See below for kinds and places.
10. **End.** If `health` is 0, the game is over. Otherwise, if this was step 200, the game is won.

**Upgrades** come in a fixed order. Going up to level 2 makes the pace 1 smaller. Level 3 gives 1 more barrel, level 4 makes the reach 1 greater, level 5 gives 2 more health (there is no upper limit), and level 6 gives 1 more bomb. After that it starts again: level 7 is like level 2, level 8 is like level 3, and so on.

**Kinds and places of new monsters.** Number the monsters that come in part 9 of a step through the whole game: the first one is number 1. Crawlers that come out of giants have no number and are not counted here.

- The kinds repeat in this order of 8: crawler, crawler, bat, crawler, giant, bat, crawler, bat. So numbers 1 and 9 are crawlers, and number 5 is the first giant.
- Number n comes at the top (row 0) if n mod 4 is 1, at the right (column 39) if n mod 4 is 2, at the bottom (row 19) if n mod 4 is 3, and at the left (column 0) if n mod 4 is 0.
- At the top and at the bottom, its column is (n × 13 + 5) mod 40. At the right and at the left, its row is (n × 7 + 3) mod 20.
- It comes there even if something else is on that square.

After the game is over or won, nothing changes until `b` is pressed, which starts a new game from the beginning. `b` does nothing during a game.

**Drawing.** Draw the player, the monsters, the shots, the gems and the magnets, each one in the middle of its square and at least 6 by 6 pixels large, but not larger than the square. These seven must all look different from each other: the player, a crawler, a bat, a giant, a shot, a gem and a magnet. If several things are on the same square, it does not matter which one is on top. Show the health, the level and the number of bombs as text above y = 20. There is no limit to the number of monsters, shots, gems and magnets.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `health`, `level`, `points`, `bombs`, `destroyed` | numbers |
| `player` | list of two numbers: column and row of the player |
| `monsters` | text: for each monster its letter, column, row and health with commas between them, the oldest first, with one space between two monsters. For example `c,20,3,1 g,0,7,4`. `""` if there are none |
| `shots`, `magnets` | texts: the column and row of each one with a comma between them, the oldest first, with one space between two. For example `9,10 4,2`. `""` if there are none |
| `gems` | text: the column, row and worth of each gem with commas between them, the oldest first, with one space between two. For example `9,10,1 4,2,3`. `""` if there are none |
| `over`, `won` | true or false. `over` stays false when the game is won |
