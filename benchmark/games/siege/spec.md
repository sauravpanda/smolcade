# Siege

Attackers walk along five lanes from right to left. Place defenders in their way, using the pointer, and hold out for three waves.

The field has 5 lanes and 8 columns of squares, each 30 pixels wide and 28 pixels high. Its top left corner is at (50, 36). Lanes are counted from 0 at the top, columns from 0 at the left. So column C covers the x from 50 + 30 × C up to and including 79 + 30 × C, and its middle is at x = 65 + 30 × C. The middle of lane L is at y = 50 + 28 × L. When squares are taken "in the order of the squares", lane 0 comes first, from left to right, then lane 1 and so on.

The game moves in steps. The first step comes 10 ticks after the start of a game, and then there is one every 10 ticks. `steps` counts them, through all waves. All timers count steps.

**Touching** counts once, where the touch starts, and works at any time during a game.

Above the field are five buttons, numbered 0 to 4 from left to right. Button B covers x from 8 + 40 × B to 43 + 40 × B and y from 4 to 23. Touching one chooses it, and it stays chosen until another one is touched. A game starts with button 0 chosen.

| Button | Places | Letter | Cost | Health | Rest |
|---|---|---|---|---|---|
| 0 | producer | `p` | 10 | 8 | 10 |
| 1 | shooter | `s` | 20 | 8 | 15 |
| 2 | block | `b` | 10 | 40 | 30 |
| 3 | mine | `m` | 5 | 8 | 25 |
| 4 | nothing: it removes a defender | | | | |

Touching a square does only the first of these that fits:

1. If an energy piece lies there, it is picked up and gives 5 energy.
2. If button 4 is chosen, the defender in the square is removed, if there is one. Nothing is given back.
3. If there is no defender in the square, the rest of the chosen kind is 0 and there is enough energy, the defender is placed and its cost is paid. Then the rest of this kind is set to the number in the table. Attackers in the square do not matter.

Any other touch does nothing.

**Defenders.** At most one stands in each square.

- A **shooter** has a timer, which is 3 when it is placed.
- A **producer** has a timer, which is 15 when it is placed.
- A **mine** has a timer, which is 20 when it is placed. When it reaches 0, the mine is armed, and its letter is `a` from then on.
- A **block** only stands in the way.

**Energy.** A game starts with 20 energy. Energy pieces lie in squares, at most one in each, with or without a defender. A new piece has a timer of 40, and vanishes when it reaches 0.

**Attackers** have their place given by x, a whole number of pixels, and their lane.

| Attacker | Letter | Health | Speed | Bite |
|---|---|---|---|---|
| walker | `w` | 5 | 4 | 1 |
| runner | `r` | 3 | 6 | 1 |
| jumper | `j` | 4 | 5 | 1 |
| giant | `g` | 14 | 3 | 3 |

They come in three waves, in this order. Each one is written as its letter and its lane:

- Wave 1, one every 15 steps: `w2 w0 r3 w4 j1 w2`
- Wave 2, one every 10 steps: `w1 j3 g2 r0 r2 w4 j1 r3 w0 g4`
- Wave 3, one every 6 steps: `g1 w3 j0 r2 g4 w1 j2 r4 w0 g3 r1 w2`

**Guards.** Every lane has one guard at its left end, which works only once in a game.

**Each step** does these things in this order:

1. **Timers.** The rest of every kind that is above 0 goes down by 1. The timer of every energy piece goes down by 1. The timer of every mine that is not armed goes down by 1.
2. **Shots.** Every shot, the oldest first, flies 12 pixels to the right. It hits if there is an attacker in its lane whose x is at least the x of the shot before it flew, and at most its new x + 6. If there are several, it hits the one with the smallest x, and if there are several of these, the one that came first. The attacker loses 1 health, and is destroyed at once if it has none left. The shot is gone. A shot that hits nothing is gone when its x is above 300.
3. **Attackers.** Each attacker acts, in the order in which they came. If there is no defender in the square that its x is in, or its x is outside the columns, it moves left by its speed. If its x is then below 40, the guard of the lane destroys all attackers in this lane, wherever they are, also the one that set it off, and is used up. All of them count in `destroyed`. If the guard was used up before, the attacker has got through: the game will be over at the end of this step. Getting through does not destroy it: it stays in `attackers` with its x, and does not count in `destroyed`.
   If there is a defender in the square that its x is in, the attacker does not move by its speed, but does the first of these that fits:
   - If the defender is an armed mine, the mine explodes. All attackers in this lane whose x is at most 30 away from the middle of the mine's square are destroyed, and so is the mine.
   - If the attacker is a jumper, it jumps over the defender: its x becomes the left edge of the square minus 1, so 49 + 30 × C (from column 0 it lands at x = 49, outside the columns), and it is a walker from now on, with the health it has left.
   - Otherwise it bites: the defender loses health as in the table, and is removed at once if it has 0 or less.

   An attacker that is destroyed before its turn does not act.
4. **Shooters**, in the order of the squares. If the timer of a shooter is above 0, it goes down by 1. If it is 0 then, fewer than 12 shots are flying and there is an attacker in its lane whose x is at least the middle of the shooter's square, it shoots: a new shot appears in its lane at the middle of its square, and its timer is set to 6. Otherwise the timer stays at 0 until it can shoot.
5. **Producers**, in the order of the squares. While a piece lies in its square, no matter if a producer made it or it fell there, the timer of a producer stands still. Otherwise it goes down by 1. When it reaches 0, a new piece appears in its square, and its timer is set to 20.
6. **Falling energy.** In every step whose number can be divided by 15, a new piece appears in square N. Number the squares from 0 to 39 in the order of the squares, so N = lane × 8 + column. The first N is 34, and each one after it is (N before × 21 + 7) mod 40. If a piece lies there already, it stays as it is, and no new one appears, but N still goes on to the next number next time.
7. **Coming.** `next` is the number of steps until the next attacker comes. It is 24 at the start of a game. While attackers of this wave are still to come, it goes down by 1. When it reaches 0, the next attacker comes: it appears at x = 300 in its lane, and does nothing more in this step. Then `next` is set to the number of steps between two attackers of this wave, or stays 0 if this was the last one of the wave.
8. **End.** If an attacker got through in this step, the game is over. Otherwise, if all attackers of this wave have come and none is left, the next wave begins: `next` becomes 20 and everything else stays as it is. After wave 3 the game is won instead.

There are never more than 12 attackers, 12 shots, 40 defenders and 40 energy pieces at a time.

After the game is over or won, nothing changes until `a` is pressed, which starts a new game from the beginning, also with all guards and the first N. Until then all values stay as they were at the end of the last step, also an attacker that got through. Touches do nothing then. `a` does nothing during a game.

**Drawing.** Everything is a filled rectangle in one plain colour, with its centre at the place given here:

| Thing | Size | Centre |
|---|---|---|
| defender | 14 by 14 | the middle of its square |
| energy piece | 6 by 6 | 4 to the right and 5 below the top left corner of its square |
| attacker | 10 by 16 | its x, and the middle of its lane |
| shot | 6 by 6 | its x, and the middle of its lane |
| guard that is not used up | 10 by 16 | x = 30, and the middle of its lane |

Use a different colour for each of the letters `p`, `s`, `b`, `m`, `a`, `w`, `r`, `j` and `g`, for energy pieces, for shots and for guards: twelve in all. Any of them may be on top where they overlap. Draw nothing else below y = 36, also no lines between the squares. Draw the five buttons in their places, with any text or picture on them, so that the chosen button looks different from how it looks when it is not chosen. Show the energy and the wave as text to the right of the buttons, above y = 36.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `wave`, `next`, `energy` | numbers |
| `chosen` | number of the chosen button, 0 to 4 |
| `rests` | list of 4 numbers: the rest of the producer, the shooter, the block and the mine |
| `guards` | list of 5 numbers, one per lane: 1 for a guard, 0 if it is used up |
| `defenders` | text: for each defender its letter, column, lane and health with commas between them, in the order of the squares, with one space between two. For example `p,0,1,8 a,4,1,3`. `""` if there are none |
| `pieces` | text: for each energy piece its column, lane and timer, in the order of the squares, in the same form |
| `shots` | text: for each shot its x and lane, oldest first, in the same form |
| `attackers` | text: for each attacker its letter, x, lane and health, in the order in which they came, in the same form |
| `destroyed` | number of attackers destroyed in this game, in any way |
| `over`, `won` | true or false. `over` stays false when the game is won |
