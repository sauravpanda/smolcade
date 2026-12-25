# Missiles

Defend six cities from falling rockets, using the pointer. Shots fly to the place that is touched and burst there, and what is caught in a blast bursts too.

All places are in pixels, written as (x, y). Every place is a whole number. The ground is at y = 160. On it stand 9 targets, numbered from left to right:

| Target | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| x | 20 | 50 | 80 | 110 | 160 | 210 | 240 | 270 | 300 |
| What | base | city | city | city | base | city | city | city | base |

The game moves in steps. The first step comes 10 ticks after the start of a game, and then there is one every 10 ticks. `steps` counts them, through all waves. A game starts with 0 points, in wave 1, with all cities standing and 8 shots of ammunition in each base.

**Number rule.** Some things are chosen by a row of numbers. A game starts with the number 1. Each time a next number is needed, the number becomes (number × 13 + 7) mod 64, and this new one is used. So the first ones are 20, 11, 22, 37, 40 and 15. The row goes on through all waves, and starts again only in a new game.

**Flying straight.** Shots and rockets fly from a starting place to a goal in n moves. After k moves their place is:

- x = start x + ((goal x − start x) × k / n, rounded down)
- y = start y + ((goal y − start y) × k / n, rounded down)

Rounded down means to the next lower whole number, also below 0: 2.5 becomes 2, and −2.5 becomes −3. After n moves they are exactly at the goal.

**Touching** counts once, where the touch starts, and takes effect at once, between two steps. A touch at y = 150 or lower on the screen (y ≥ 150) does nothing. Otherwise the base that is nearest to the touch fires, looking only at x and only at bases that have ammunition. If two are equally near, the left one fires. If no base has ammunition, nothing happens. Firing takes 1 ammunition from the base, and a shot appears at (x of the base, 160). Its goal is the touched place. It needs n moves: take the greater one of the distances in x and in y between start and goal, divide it by 24 and round up. Any number of shots can fly at the same time.

**Blasts** are squares around a centre. A blast has a size, and reaches everything whose place is at most that many pixels from its centre in x, and also at most that many in y. A blast has size 4 in the step in which it appears. In the steps after that its size is 8, 12, 16, 12, 8 and 4, and in the next step it is gone. Blasts do no harm to cities, bases or shots. Every blast also has a level, which counts for the points.

**Rockets** come in these kinds:

| Kind | Name | What it does |
|---|---|---|
| 1 | plain | gives 10 points |
| 2 | splitter | gives 20 points, and splits when it reaches y = 80 |
| 3 | armoured | is not destroyed by the first blast that reaches it, but becomes kind 4. This gives no points and makes no blast |
| 4 | cracked | gives 30 points. The blast that cracked it can not reach it any more, but every other one can |

**Waves.** `clock` counts the steps of a wave, without those in which things stand still. It is 0 when a wave starts.

| Wave | Rockets | They come when `clock` is | Pixels down in one move | Planes come when `clock` is |
|---|---|---|---|---|
| 1 | 8 | 4, 8, 12 and so on | 4 | no planes |
| 2 | 12 | 4, 8, 12 and so on | 5 | 20 |
| 3 | 16 | 3, 6, 9 and so on | 8 | 12 and 32 |

In each wave, the 5th, 10th and 15th rocket are armoured. Of the others, the 4th, 8th, 12th and 16th are splitters. The rest are plain. Only the rockets of this table are counted here, and when it is asked whether all rockets of the wave have come. Those from splitters and planes are extra. A rocket that comes starts at y = 0. It takes two next numbers: its x is the first one × 5, and its target is 1 + (the second one mod 9). Its goal is (x of the target, 160), and it needs n = (160 − start y) / (pixels down in one move) moves. The same n holds for rockets that start lower, see below.

**Each step** does these things in this order. Everything new goes to the end of its list and makes its first move in the next step, but blasts can already reach it in the step in which it appears.

1. **Blasts** go on to their next size, or are gone.
2. **Shots** move, the oldest first. A shot that reaches its goal is gone, and a blast of level 1 appears there.
3. **Standing still.** If `frozen` is above 0, it goes down by 1, and 4 to 7 are left out in this step, also when it goes from 1 to 0. So after a box is caught, things stand still in the next 8 steps, and move again in the 9th.
4. **Rockets.** First, `clock` goes up by 1. Then all rockets move, the oldest first.
   - A rocket that reaches the ground is gone, whatever its kind, and a blast of level 1 appears there. If its target is a city, the city is destroyed (or stays destroyed). If its target is a base, the base loses all its ammunition, but it is not destroyed and can get new ammunition.
   - A splitter that is now at y = 80 is gone, without a blast. In its place three plain rockets appear, with the target before its own, its own, and the one after its own, in this order. There is no target 0 or 10, so in these cases only two appear. They come after all rockets that were there before.
5. **Planes** move 8 pixels to the right, the oldest first. A plane at x = 320 is gone. If the plane's x can now be divided by 64, a plain rocket appears at its place. Its target is 1 + (the next number mod 9).
6. **New planes.** If a plane comes at this `clock`, it appears at (0, 40).
7. **New rockets.** If a rocket comes at this `clock`, and not all rockets of the wave have come, it appears.
8. **Boxes** move 4 pixels down. A box that reaches y = 160 is gone, and the base nearest to it (looking at x, the left one if two are equally near) gets 3 ammunition. This can be more than 8.
9. **Catching.** Go through all blasts, the oldest first. Blasts that appear during this are at the end of the list and get their turn too, still in this step. Each blast in its turn reaches:
   - first the rockets, the oldest first. A rocket of kind 1, 2 or 4 is destroyed. It gives its points times the level of the blast that reached it, and a new blast appears at its place. The level of the new one is 1 higher than that of the blast that reached it.
   - then the planes. A plane is destroyed and gives 50 points times the level of the blast. It makes no blast, but a box appears at its place.
   - then the boxes, but only those at y = 80 or lower on the screen (y ≥ 80). A box that is reached is gone, without points, and `frozen` becomes 8, also if it was above 0.
10. **End of the step.** If no city stands, the game is over. Otherwise, if all rockets of the wave have come, and no rockets, planes, boxes, shots or blasts are left, the wave ends:
    - There are 5 points for each ammunition left in the bases, and 20 for each city that stands. If these points bring `spare` up, that spare city can already be used right below.
    - After wave 3 the game is won. Nothing else happens then.
    - After wave 1 or 2, as long as `spare` is above 0 and a city is destroyed, the destroyed city furthest to the left stands again and `spare` goes down by 1. Then the next wave starts: `wave` goes up by 1, `clock` and `frozen` become 0, and each base has exactly 8 ammunition.

**Spare cities.** Each time the points reach or pass a multiple of 500 (500, 1000, 1500 and so on), at any moment, `spare` goes up by 1. Spare cities are used only at the end of a wave, as described. They do not save a game in which no city stands.

After the game is over or won, everything stays as it is, and touches do nothing, until `a` is pressed. This starts a new game from the beginning. `a` does nothing during a game.

**Drawing.** A thing at (x, y) is drawn with its centre there.

- Rockets and shots: from 6 by 6 to 12 by 12 pixels. The four kinds of rockets and the shots all look different from each other.
- Planes and boxes: from 8 by 8 to 12 by 12 pixels.
- A blast is a filled square whose sides are twice its size, so from 8 by 8 to 32 by 32 pixels.
- A city or a base is 20 pixels wide and 10 high, with the middle of its top side at (x of the target, 160). A destroyed city looks different from one that stands. It may also not be drawn at all.

Rockets of each kind, shots, planes, boxes, blasts, standing cities and bases must all look different from each other and from the empty background. If things overlap, any of them may be on top. Show the points, the wave and the ammunition of each base as text, all of it below y = 170. Blasts near the ground reach into that part too. Draw nothing else.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `wave`, `clock`, `frozen`, `spare` | numbers |
| `ammo` | list of 3 numbers: the ammunition of each base, from left to right |
| `cities` | text of 6 letters, from left to right: `x` for a city that stands, `.` for a destroyed one |
| `shots`, `planes`, `boxes` | texts: x and y of each one with a comma between them, oldest first, with one space between two. For example `160,136 20,142` |
| `rockets` | text of the same form, but with x, y and kind of each one: `100,0,1 53,16,3` |
| `blasts` | text of the same form, but with x, y and size of each one: `80,64,12` |
| `over`, `won` | true or false. `over` stays false when the game is won |

Each text is `""` if there are none.
