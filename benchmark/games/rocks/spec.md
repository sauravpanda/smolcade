# Rocks

Fly a ship through open space, shoot rocks to pieces and stay out of their way.

Space is 320 pixels wide and 160 high. Its top left corner is at (0, 20) on the screen. Every thing has a position, which is its centre, in whole numbers: x from 0 to 319 and y from 0 to 159, counted from the top left corner of space. So a thing at position (100, 50) is drawn with its centre at (100, 70) on the screen.

The edges are joined: a ship, shot, bullet or rock that moves out on one side comes in on the opposite side. So x 320 becomes 0, x -3 becomes 317, y 162 becomes 2 and so on. Only the visitor and the capsules never do that.

A speed is two whole numbers (sx, sy): the pixels that a thing moves to the right and down in one step. All things are squares:

| Thing | ship | big rock | middle rock | small rock | iron rock | shot | bullet | visitor | capsule |
|---|---|---|---|---|---|---|---|---|---|
| Size | 12 | 28 | 18 | 10 | 18 | 6 | 6 | 14 | 10 |

**Touching.** Two things touch if the distance between their centres is less than half the sum of their sizes, both in x and in y. Distances are measured the shorter way, which can lead across a joined edge: x 2 and x 317 are 5 apart. A shot (6) and a big rock (28) touch if both distances are less than 17. Only the places where things are after moving count, not the way between.

There are 8 directions, numbered clockwise: 0 is up (0, -1), 1 is (1, -1), 2 is right (1, 0), 3 is (1, 1), 4 is down (0, 1), 5 is (-1, 1), 6 is left (-1, 0) and 7 is (-1, -1).

A game starts with 3 lives, 3 jumps, no points, no shield, and wave 1. The ship is at (160, 80) in direction 0 with speed (0, 0), and it is safe for 20 steps (`safe` is 20).

The game moves in steps. The first step comes 6 ticks after the start of a game, and then there is one every 6 ticks. `steps` counts them, through all waves.

**Each step** does these things in this order:

1. **Counters.** `safe` and `triple` each fall by 1 if they are above 0. A capsule disappears in the 120th step after the one in which it appeared.
2. **Ship.**
   - If `left` or `right` is held down at this moment, but not both, the ship turns by one direction: `right` clockwise, `left` the other way. But it does not turn if it turned in the step before.
   - If `up` is held down at this moment, the two numbers of the ship's direction are added to its speed. Each number of the speed stays between -5 and 5. If `up` is not held down and the number of the step can be divided by 4, each number of the speed that is not 0 gets 1 closer to 0.
   - If `b` is held down in this step and was not in the step before, and there are jumps left, the ship jumps, see below. Otherwise it moves by its speed.
3. **Flying.** All shots and bullets move by their speeds. A shot moves 12 times and a bullet 20 times. In the step after its last move it disappears instead.
4. **Rocks.** All rocks move by their speeds.
5. **Visitor.** The visitor moves, shoots, leaves or comes, see below.
6. **Firing.** If `a` is held down at this moment, no shot was fired in the two steps before, and at most 3 shots are flying, the ship fires. The new shot appears 8 pixels from the ship in its direction: 8 times the direction's two numbers are added to the ship's position. Its speed is the ship's speed plus 8 times the direction's two numbers. If `triple` is above 0, three shots are fired at once: the first in the ship's direction, the second in the direction with the next lower number and the third in the one with the next higher number (7 and 0 are next to each other). All the ship's shots follow the same rules, and shots fired in this step can hit in this step.
7. **Shots hit.** Go through the ship's shots, the oldest first. A shot that touches one or more rocks hits the one among them that appeared first, and only that one. If it touches no rock but the visitor, it destroys the visitor. A shot that hits something is gone.
8. **Bullets hit.** Then go through the visitor's bullets in the same way. They hit rocks just like shots, but do nothing to the visitor.
9. **Capsules.** The ship takes every capsule that it touches, the oldest first.
10. **Harm.** If `safe` is 0 and the ship touches a rock, a bullet or the visitor, the ship is harmed, once, however many things it touches.
11. **End of the step**, see below.

So with `a` held down from the start, and as long as nothing is hit, shots are fired in steps 1, 4, 7, 10, 14, 17, 20, 23, 27 and so on.

**A jump** uses up one jump. There is a number for jumps, which is 5 at the start of a game. A jump first changes it to (number × 13 + 7) mod 64. Then the ship is put at x = number × 5 and y = (number × 37) mod 160, with speed (0, 0) and in the same direction as before. If `safe` is below 8, it becomes 8. In the first step of a game, `b` counts as having been held down in the step before.

**Rocks that are hit**

- A big rock with speed (sx, sy) is destroyed. Two middle rocks appear in its place, the first with speed (-sy, sx) and the second with speed (sy, -sx).
- A middle rock with speed (sx, sy) is destroyed. Two small rocks appear in its place, the first with speed (sx + sy, sy - sx) and the second with speed (sx - sy, sy + sx).
- A small rock is destroyed.
- An iron rock has 3 strength and loses 1. Without strength left it is destroyed, and nothing appears. Otherwise it is pushed: 1 is added to sx if the shot or bullet flies to the right (its own sx is above 0), and 1 is taken away if it flies to the left. The same is done for sy with down and up. Each number of its speed stays between -3 and 3.

For the shots and bullets of a step, the rocks that appeared in that same step are not there: they can not be hit and stop nothing. So a shot that touches such a rock and the visitor, but no older rock, destroys the visitor. But they can harm the ship in that step.

A rock destroyed by a shot of the ship gives points: big 20, middle 50, small 100, iron 150. It is also counted in `destroyed`, and the 4th, 8th, 12th rock and so on that is counted leaves a capsule in its place. A rock destroyed by a bullet gives no points, is not counted and leaves no capsule.

**Capsules** do not move. The ship can take a capsule in the step in which it appeared. The first one of a game is of kind `S`, the second `T`, the third `S` and so on in turn. If there are two capsules already when a new one appears, the older one of the two disappears. Taking `S` gives the ship a shield, or 100 points if it has one already. Taking `T` sets `triple` to 60.

**The visitor.** The game counts the steps in which there is no visitor. In the step in which this count reaches 90, the visitor comes. It does not move or shoot in that step, but it can be hit and can harm the ship in that step already. Steps in which `pause` was above 0 at the beginning are not counted. But a visitor that is there moves and shoots during a pause as always. When the visitor is gone, in whatever way, the count starts from 0 again with the next step. A new wave does not change the count or the visitor.

- The first, third, fifth visitor of a game and so on comes at (0, 30) and moves 4 pixels to the right in every step. The others come at (319, 100) and move 4 pixels to the left. If that would take it out of space, it is gone.
- In its moves 1 to 10 it goes straight. In its moves 11 to 20 it also moves 3 pixels down each time. In 21 to 30 it goes straight, and in 31 to 40 it also moves 3 pixels up each time. Then this begins again, so 41 to 50 are straight.
- After its 12th move, its 24th and so on, it shoots in the same step: a bullet appears at its position. The bullet does not move in this step, but it can hit a rock or harm the ship in this step already. Let dx and dy be the ship's position minus the visitor's, simply subtracted and not across the edges. If |dx| is more than 2 × |dy|, the bullet flies left or right, towards the ship. Otherwise, if |dy| is more than 2 × |dx|, it flies up or down, towards the ship. Otherwise it flies in the slanting direction towards the ship. Its speed is 5 times the direction's two numbers, or (0, 5) if dx and dy are both 0.
- Destroying it gives 200 points.

**An extra life** is given every time the points reach or pass a multiple of 2000 (2000, 4000 and so on), at the moment that happens.

**Harm.** All bullets disappear. If the ship has a shield, the shield is lost and `safe` becomes 15. If not, the player loses 1 life, `triple` becomes 0, the ship goes back to (160, 80) in direction 0 with speed (0, 0), and `safe` becomes 30. This is also done when the last life is lost. Everything else stays, also the ship's shots and what it touched. For the rules about turning and firing, what the ship did in the steps before still counts.

**At the end of a step**, look at these in this order:

- If no lives are left, the game is over.
- Otherwise, if no rocks are left in wave 3, the game is won.
- Otherwise, if no rocks are left and `pause` is 0, `pause` becomes 20.
- Otherwise, if `pause` is above 0, it falls by 1. If it is 0 now, the next wave starts: its rocks appear, the player gets 1 more jump, and `safe` becomes 20 if it is below 20.

| Wave | Rocks, in the order they appear: kind, position, speed |
|---|---|
| 1 | big (40, 30), (2, 1); big (280, 130), (-1, -2) |
| 2 | big (30, 120), (2, -1); big (290, 40), (-2, 1); big (160, 10), (1, 2); iron (60, 20), (1, 1) |
| 3 | big (20, 20), (2, 2); big (300, 20), (-2, 1); big (20, 140), (1, -2); big (300, 140), (-2, -2); iron (160, 5), (0, 2); iron (10, 80), (2, 0) |

The rocks of wave 1 are there from the start of a game. At one time there are never more than 18 rocks, 6 shots, 2 bullets, 2 capsules and 1 visitor.

After the game is over or won, nothing changes until `b` is pressed, which starts a new game from the beginning.

**Drawing.** Space itself has one plain colour everywhere, without stars or other decoration. Draw every thing inside the square of its size around its position, so that it can be seen well. These must look different from each other: the ship in each of its 8 directions (for example by a mark at its front), the ship with and without a shield, a middle rock and an iron rock, a shot and a bullet, and the two kinds of capsules. If a thing sticks out over an edge, the part outside may be shown on the opposite side or not, as you like. It does not matter which of two things is on top. Show the points, the lives, the jumps and the wave as text above y = 20, and no text in space.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `lives`, `jumps`, `wave`, `destroyed` | numbers |
| `safe`, `triple`, `pause` | numbers, as described above. `triple` and `pause` are 0 at the start of a game |
| `ship` | list of 5 numbers: x, y, the two numbers of the speed, and the direction |
| `shield` | true if the ship has a shield, otherwise false |
| `rocks` | text: for each rock a letter, a colon, and x and y with a comma between them. The letter is `B` for big, `M` for middle and `S` for small. For an iron rock there is its strength instead, `3`, `2` or `1`. For example `B:40,30 2:61,21` |
| `shots`, `bullets` | texts: x and y of each one with a comma between them, for example `9,10 114,2` |
| `capsules` | text: the kind, a colon and the position of each one, for example `S:80,31 T:7,120` |
| `visitor` | text: its position, for example `40,30`, or `""` if it is not there |
| `over`, `won` | true or false. `over` stays false when the game is won |

In these texts the things are in the order in which they appeared, with one space between two. A text is `""` if there are none.
