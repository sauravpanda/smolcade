# Defend

Build towers beside a path to stop the enemies that walk along it, using the pointer.

The field is a grid of 14 columns and 7 rows of squares, 20 by 20 pixels each. Its top left corner is at (20, 30). Columns and rows are counted from 0, and a square is written as (column, row).

The path has 24 squares, numbered 1 to 24:

- 1 to 10 are (0, 1) to (9, 1), going right,
- 11 to 13 are (9, 2) to (9, 4), going down,
- 14 to 19 are (8, 4) to (3, 4), going left,
- 20 is (3, 5) and 21 is (3, 6), going down,
- 22 to 24 are (4, 6) to (6, 6), going right.

There are 6 places for towers: place 1 is (3, 2), place 2 is (6, 2), place 3 is (8, 2), place 4 is (10, 3), place 5 is (6, 5) and place 6 is (2, 5).

The game moves in steps. The first step comes 15 ticks after the start of a game, and then there is one every 15 ticks. `steps` counts them. A game starts with 12 money, 5 lives, no towers and no enemies.

**Touching a place** counts once, where the touch starts. It works at any time while a game goes on:

- In build mode, touching an empty place builds a tower of level 1 for 5 money. Touching a tower of level 1 makes it level 2 for 8 money. Without enough money, or at level 2, nothing happens.
- In sell mode, touching a tower removes it and gives back money: 2 for level 1, 6 for level 2.
- `b` switches between the two modes. A game starts in build mode.

**Enemies**

| Kind | Health | Moves | Money for destroying it |
|---|---|---|---|
| walker | 4 | 1 square in every step | 2 |
| runner | 2 | 2 squares in every step | 1 |
| giant | 12 | 1 square in every step whose number is even | 5 |

They come in this order, one in step 5 and then one in every 3rd step after that (8, 11, 14 and so on):

walker, walker, runner, walker, runner, runner, giant, walker, walker, runner, giant, runner, walker, runner, giant, giant

**Each step** does these things in this order:

1. All enemies move. An enemy that would go past square 24 disappears, and the player loses 1 life, but `lives` never goes below 0.
2. If an enemy comes in this step, it is put on square 1.
3. The towers shoot, in the order of their places, place 1 first. A tower shoots if there is an enemy in its range and it did not shoot in the step before. Level 1 takes 1 health and reaches 2 squares, level 2 takes 3 health and reaches 3 squares. An enemy is in range if (column difference)² + (row difference)² is at most the reach times itself: 4 or 9.
   - The tower shoots at the enemy in its range that is on the path square with the highest number. If there are several, it takes the one that came first.
   - An enemy at 0 health or below is destroyed at once. It gives its money, and the towers after this one do not see it any more.
   - Making a tower level 2 does not change whether it shot in the step before. A new tower has not shot yet.
4. If there are no lives left, the game is over. Otherwise, if all 16 enemies have come and none is left, the game is won.

After the game is over or won, nothing changes until `a` is pressed, which starts a new game from the beginning. `a` does nothing during a game.

Draw the path, the places, the towers, so that the two levels look different, and the enemies. Show the money and the lives as text above y = 30.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `money`, `lives` | numbers |
| `towers` | list of 6 numbers: the level of the tower on each place, 0 for none |
| `selling` | true in sell mode, otherwise false |
| `enemies` | text: for each enemy its path square, a colon and its health, in the order they came, with one space between enemies. For example `12:4 3:2`. `""` if there are none |
| `destroyed` | number of enemies destroyed in this game |
| `over`, `won` | true or false. `over` stays false when the game is won |
