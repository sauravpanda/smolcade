# Sparks

Touch the field to make a burst. Dots that it reaches burst too, and set off others: a chain reaction. Set off enough dots with few touches, in three levels.

The field covers the whole screen below y = 20. The 20 pixels above it are for text. All positions and speeds are whole numbers of pixels, and the position (x, y) of a thing is always its centre.

The game moves in steps. The first step comes 10 ticks after the start of a game, and then there is one every 10 ticks. `steps` counts them, through all levels.

**Dots** are 8 by 8 pixels. There are seven kinds, each with a letter:

| Letter | Kind | What happens when it is hit |
|---|---|---|
| `p` | plain | it is set off, and leaves a small burst |
| `b` | big | it is set off, and leaves a big burst |
| `s` | splitter | it is set off, and leaves three sparks but no burst |
| `d` | delayed | it becomes a lit dot, `l`, with its timer at 7 |
| `l` | lit | it cannot be hit. It stands still. When its timer reaches 0 it is set off, and leaves a small burst |
| `h` | hard | it becomes a cracked dot, `c`, with its timer at 8, and turns around: both its speeds change their sign |
| `c` | cracked | while its timer is above 0 it cannot be hit. After that, a hit sets it off, and it leaves a small burst |

The timer of all other dots is 0. A dot that changes its kind keeps its place in the order of the dots. A dot that is set off is removed at once. What it leaves appears at its position.

**Bursts** are squares around their centre. The reach of a burst is half the length of its sides, so a burst with reach 7 is 14 by 14 pixels. A burst does not move. It has these reaches, one after the other:

- burst of a touch: 9, 18, 27, 27, 18, 9
- small burst: 7, 14, 21, 21, 14, 7
- big burst: 12, 24, 36, 36, 24, 12

It appears with the first reach, and goes on to the next one in part 3 of every later step. When it has no next one, it is removed.

**Sparks** are 6 by 6 pixels. The three sparks of a splitter appear in this order, with these speeds (x, y): (-5, -8), (0, -11), (5, -8).

**Chain numbers.** Every burst and every spark has a number that is not shown. A burst of a touch has number 0. A dot that is set off gets the number of the burst or spark that hit it, plus 1, and what it leaves has the same number as the dot. For a delayed dot, that is the hit that lit it: if a burst with number 2 lights it, it is set off later with number 3, and dots that its burst hits then get number 4. For a hard dot, only the second hit counts. A dot that is set off scores 10 × its number.

The first dot in each level that is set off with number 5 or higher gives 1 more touch at once, so this touch is already there when part 7 of the step looks at the touches left.

**A touch** in the field (y of 20 or more) while there are touches left uses up one, and a burst of a touch appears right away, with its centre at the touched place. It counts once, where the touch starts. It works at any time during a game, also while other things are bursting. A touch above the field, or without touches left, does nothing.

**Levels**

| Level | Kinds of its dots, in order | There at the start | Goal | Touches |
|---|---|---|---|---|
| 1 | `pbpsphpdpbpspphpspbd` | 14 | 10 | 3 |
| 2 | `psdpbhpsdpbphspdphbpspdp` | 17 | 15 | 3 |
| 3 | `hpsbdphspdbphsdpbshpdpsbhpdp` | 20 | 21 | 4 |

Number the dots of a level i = 1, 2, 3 and so on, in this order. With L for the level, dot i starts like this:

- x = 20 + ((i × 67 + L × 31) mod 280)
- y = 30 + ((i × 43 + L × 17) mod 140)
- its speed (x, y) depends on i mod 5: (3, 2) for 0, (-2, 3) for 1, (4, -1) for 2, (-3, -2) for 3 and (2, -4) for 4.

The first dots, as many as "There at the start" says, are there when the level starts. The others come later, one in the 8th step of the level, one in the 16th, one in the 24th and so on, until all have come. The 1st step of a level is the one after the step in which it started, or step 1 of the game. The dots that come later start in the same way, but their x is 4.

**Each step** does these things in this order:

1. **Dots.** Every dot that is not lit moves by its speed. If its x is then below 4 or above 316, x becomes 4 or 316 and the x speed changes its sign. In the same way, y stays from 24 to 176.
2. **Sparks.** Every spark moves by its speed, and then its y speed grows by 2. A spark with x below 0 or above 320, or y below 20 or above 180, is removed.
3. **Bursts.** Every burst goes on to its next reach or is removed.
4. **Timers.** Every timer above 0 goes down by 1. Lit dots whose timer reaches 0 are set off, in the order of the dots.
5. **Hits.** Look at every dot once, in the order of the dots. If it can be hit, look for the oldest burst that touches it. If there is none, look for the oldest spark that touches it, and this spark is removed. The burst or spark that is found hits the dot.
   - A burst touches a dot if the distance between their x and the distance between their y are both less than its reach + 4. For a spark both must be less than 7. Only the places at this moment count, not the way that a spark has flown.
   - Bursts that appeared in part 4 of this step take part. Bursts and sparks that appear in part 5 hit nothing before the next step.
   - Bursts never get used up by hitting. A spark flies on through dots that cannot be hit.
6. **New dot.** If a dot comes in this step, it appears at the end of the order, and does nothing more in this step.
7. **End.** If there are any bursts, sparks or lit dots now, the step is finished. Otherwise it is quiet, and one of these happens:
   - If at least as many dots as the goal were set off in this level, the level is done. Every touch that is left scores 50, but `touches` does not change because of this. Then the next level starts right away with its own dots, and `touches` becomes the number in the table: touches that were left are not added. After level 3 the game is won instead, and `level` stays 3, and `count`, `clock` and `touches` keep the values they have at this moment.
   - Otherwise, if no touches are left, the game is over.
   - Otherwise, `clock` goes down by 1. If it is 0 now, the game is over. `clock` starts at 40 in every level, and stands still in steps that do not end quiet.

So a level goes on after the goal is reached, until it is quiet, and everything still scores.

After the game is over or won, nothing changes until `a` is pressed, which starts a new game from the beginning. All values stay as they were at the end of the last step, and touches do nothing. `a` does nothing during a game.

**Drawing.** Draw every dot, burst and spark as a filled square of its size, in one plain colour. Use nine different colours: one for each of the seven kinds of dots, one for bursts and one for sparks. Any of them may be on top where they overlap. The part of a burst that is outside the field may be drawn or left out. Draw nothing else in the field. Above the field, show the score, the touches left, and how many dots were set off in this level, as text.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `level`, `score`, `touches`, `clock` | numbers |
| `count` | number of dots set off in this level |
| `chain` | the highest number of a dot that was set off in this game, 0 if there was none |
| `dots` | text: for each dot its letter, x, y and timer with commas between them, in the order of the dots, with one space between two dots. For example `p,87,90,0 l,154,133,5` |
| `bursts` | text: for each burst its x, y and reach, oldest first, in the same form. For example `160,90,27 40,52,7`. `""` if there are none |
| `sparks` | text: for each spark its x and y, oldest first, in the same form. `""` if there are none |
| `over`, `won` | true or false. `over` stays false when the game is won |
