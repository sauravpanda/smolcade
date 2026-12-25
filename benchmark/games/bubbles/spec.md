# Bubbles

Shoot coloured bubbles up into a hanging field. Three or more of one colour pop, and what does not hang any more falls into a moving basket.

**Places.** The field has 12 rows, numbered 0 (top) to 11. A place is written as (x, y), where y is the row and x counts half bubble widths, from 0 to 18. Rows are of two sorts, which take turns from top to bottom:

- a straight row has 10 places, at x = 0, 2, 4 and so on to 18,
- a shifted row has 9 places, at x = 1, 3, 5 and so on to 17.

A place (x, y) has up to 6 neighbours: (x - 2, y) and (x + 2, y) in its own row, (x - 1, y - 1) and (x + 1, y - 1) in the row above, (x - 1, y + 1) and (x + 1, y + 1) in the row below. The centre of a place is drawn at (90 + 7 × x, 16 + 12 × y) on the screen.

**Bubbles.** Each kind has a letter:

| Letter | Kind |
|---|---|
| `R`, `G`, `B`, `Y` | the four colours |
| `r`, `b` | frozen `R` and frozen `B`. A frozen bubble does not count as a bubble of its colour until it thaws |
| `#` | stone |
| `X` | blaster |
| `*` | joker, only as a bubble to shoot |
| `!` | bomb, only as a bubble to shoot |

**A new row** pushes the field down: every bubble in it moves down one row and keeps its x. Row 0 becomes a shifted row if it was a straight one before, and a straight one if it was shifted, and so do all other rows. A bubble that was in row 11 has no row to go to: it leaves the field and is gone, without points. Then every place of row 0 gets a bubble, from left to right. There is a number for rows, which is 3 at the start of a game. For each bubble it first changes to (number × 13 + 7) mod 64. Then the bubble is the letter at place (number / 4, rounded down) of this text, where the first letter has place 0:

`RGBYRGBYRGBYrbX#`

A game starts with an empty field in which row 0 is shifted. Then 5 new rows come, one after the other. So at the start the rows 0 to 4 are `bBbGBYBBYr`, `BYRY#RGRR`, `GrRGBGbXYB`, `BYBB#R#YR` and `YYRGRRGBGG`. In them nothing pops, although some bubbles of one colour are together.

**Drawing a bubble to shoot** ("draw" here means to choose the next one) works like this:

1. If `prizes` is above 0, it falls by 1 and the bubble is a bomb. Nothing else happens.
2. Otherwise the bubble is counted. The 6th, 12th, 18th counted bubble of a game and so on is a joker.
3. Any other bubble gets a colour. Take the colours that are in the field at this moment, normal or frozen, in the order R, G, B, Y. If there are none, take all four. There is a number for shots, which is 5 at the start of a game. It changes to (number × 21 + 17) mod 100. The bubble is the colour at place (number × how many colours there are / 100, rounded down) among them, where the first has place 0. It is never frozen.

After the 5 rows of the start, `loaded` is drawn and then `next`. They are `R` and `Y`.

The game moves in steps. The first step comes 8 ticks after the start of a game, and then there is one every 8 ticks. `steps` counts them. A **fresh press** of a button in a step means: it is held down in this step and was not in the step before. In the first step of a game, `a` and `b` count as having been held down in the step before.

**Each step** does these things in this order:

1. **Basket.** The basket covers 5 values of x: from `basket` to `basket` + 4. It starts at 0, moving right. In every step it moves by 1. If that would take `basket` below 0 or above 14, it turns around first and then moves by 1 the other way.
2. **Falling.** Every falling bubble moves down one row and keeps its x. One that comes to row 12 is gone. If the basket covers its x, it is caught: it gives 50 points, `caught` goes up by 1, and if `caught` can be divided by 5 now, `prizes` goes up by 1. If it is not caught, it gives 10 points.
3. **Aiming.** If `left` or `right` is held down at this moment, but not both, `aim` goes down by 1 (`left`) or up by 1 (`right`). It stays between 1 and 7, and starts at 4.
4. **Swapping.** With a fresh press of `b`, `loaded` and `next` change places. This works also while a bubble is flying.
5. **Shooting.** If a bubble is flying, it makes 2 moves, one after the other, see below. If it sticks, it lands at once and makes no more moves. A fresh press of `a` does nothing and is not remembered. If no bubble is flying at the beginning of this point, the waiting time, which is 0 at the start of a game, goes up by 1. Then, with a fresh press of `a`, or if the waiting time is 40 now, the loaded bubble is fired and the waiting time becomes 0:
   - It appears in row 11 and does not move in this step. If row 11 is shifted, it appears at x = 9. Otherwise it appears at x = 8 if `aim` is 1 to 4, and at x = 10 if `aim` is 5 to 7.
   - `loaded` becomes what `next` was, and a new `next` is drawn.
6. **End.** If there is a bubble of the field in row 11, the game is over. Otherwise, if the score is 1500 or more, the game is won.

**Flying.** The aim at the moment of firing gives a list of moves, which is repeated until the bubble sticks. Each move goes to a neighbour: UL is (x - 1, y - 1), UR is (x + 1, y - 1), L is (x - 2, y) and R is (x + 2, y).

| `aim` | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Moves | UL, L | UL | UL, UL, UR | UL, UR | UR, UR, UL | UR | UR, R |

- If a move would take x below 0 or above 18, the bubble bounces: from now on, beginning with this move, left and right are swapped in all its moves (UL and UR, L and R), until it bounces again. The place in the list goes on as usual.
- If the place that the move leads to (after bouncing) has a bubble of the field, or is above row 0, the bubble does not make the move. It sticks where it is.
- Falling bubbles do not stop it.

**Landing.** The bubble is put into the field where it sticks. Then these things happen, all in the same step:

1. What pops first depends on its kind.
   - A colour: take its group, which is the bubble, its neighbours of the same colour, their neighbours of the same colour, and so on. If the group has 3 bubbles or more, all of them pop.
   - A joker first becomes a colour, and then it is treated like a bubble of that colour. It becomes the colour with which its group is the largest. If several are equal, it takes the first of them in the order R, G, B, Y. So without any neighbour of a normal colour it becomes `R`. If nothing pops, it stays in the field as the letter of its new colour.
   - A bomb pops, together with all its neighbours, of whatever kind.
2. A blaster that has a neighbour which pops explodes: the blaster and all its neighbours pop too, of whatever kind. This can make further blasters explode, and so on until no more do.
3. All bubbles that pop are removed at the same time. Each one gives 10 points, whatever its kind. That includes the bubble that was shot.
4. Every frozen bubble that is still in the field and is a neighbour of a place where a bubble popped thaws: `r` becomes `R` and `b` becomes `B`. It does not pop now, even if it is in a group of 3 or more.
5. A bubble hangs if it is in row 0 or is a neighbour of a bubble that hangs, of whatever kind. If anything popped, all bubbles that do not hang leave the field and become falling bubbles, at the same x and row. They move for the first time in the next step. They are added to the falling ones row by row from top to bottom, and in a row from left to right.
6. If nothing popped, it was a miss and `misses` goes up by 1. If it is 4 now, it becomes 0 and a new row comes. This is also done if the bubble stuck in row 11: then that bubble is pushed out of the field, and point 6 of the step looks at the field after the new row has come. A new row does not move the falling bubbles. A shot that pops something does not change `misses`.

After the game is over or won, nothing changes until `b` is pressed, which starts a new game from the beginning.

**Drawing.** These must be drawn, each inside its area, so that it can be seen well:

- Every bubble in the field, the flying one and the falling ones: 10 by 10 pixels around the centre of its place. If two are in the same place or overlap, it does not matter which is on top.
- The loaded bubble, 10 by 10 pixels around (153, 172), and the next one, 10 by 10 pixels around (60, 172).
- All kinds of bubbles in the table at the top must look different from each other, also a frozen one from the normal one of its colour, and all of them from an empty place.
- The basket, 8 pixels high around y = 160, from x = 85 + 7 × `basket` to x = 123 + 7 × `basket`.
- The aim: there are 7 places for a mark, 8 by 8 pixels around (230 + 10 × number, 172) for the numbers 1 to 7. The place whose number is `aim` must look different from the 6 others.
- The score, the misses and the prizes as text above y = 160, and left of x = 84 or right of x = 222.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `misses`, `caught`, `prizes`, `aim`, `basket` | numbers. All but `aim` are 0 at the start of a game |
| `loaded`, `next` | texts of one letter |
| `field` | list of 12 texts, one for each row from top to bottom: a letter for each place from left to right, and `.` for an empty one. So a straight row has 10 letters and a shifted row has 9 |
| `flying` | text: the letter, a colon, and x and y of the flying bubble with a comma between them, for example `R:9,11`. `""` if none is flying |
| `falling` | text: the same for each falling bubble, those that have been falling longest first, with one space between two, for example `G:4,7 #:5,8`. `""` if there are none |
| `over`, `won` | true or false. `over` stays false when the game is won |
