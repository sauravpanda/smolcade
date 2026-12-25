# Barrage

Fly a ship through squads of enemies, collect what they leave behind, and destroy the boss at the end.

The field is a grid of 16 columns and 12 rows of squares, 14 by 14 pixels each. Its top left corner is at (8, 6). Columns and rows are counted from 0, and a square is written as (column, row).

The game moves in steps. The first step comes 8 ticks after the start of a game, and then there is one every 8 ticks. `steps` counts them. Buttons are looked at only in steps.

A game starts with the ship in square (7, 10), 3 lives, 0 score, power 1, 2 bombs, no shield, and nothing else in the field.

## Enemies

Every enemy has an age. It is 0 in the step in which the enemy comes, and grows by 1 in every step after that. In the step in which it comes, an enemy does not move or shoot.

- **Dart**: 1 health, 10 points. It moves 1 row down in every step, and never shoots.
- **Weaver**: 2 health, 20 points. When its age can be divided by 4, it moves 1 row down. At all other ages it moves 1 column in its direction. If that would take it out of the field, it first turns around and then moves 1 column the other way. It starts to the right if it comes in columns 0 to 7, and to the left if it comes in columns 8 to 15. When its age can be divided by 6, it shoots an aimed bullet.
- **Gunner**: 4 health, 40 points. At ages 1, 2 and 3 it moves 1 row down. Then it stays where it is until age 27. From age 28 on it moves 1 row up in every step. At ages 6, 12, 18 and 24 it shoots a straight bullet.
- **Boss**: see below. It is an enemy too, so everything said about enemies holds for it.

An enemy that leaves the field at the top or at the bottom has flown away. It is gone, and gives no points.

**Squads.** The first member of a squad comes in the step given here, and each other member 2 steps after the one before. They come in row 0, in the columns given here, in this order:

| Squad | First step | Kind | Columns of the members | Leaves behind |
|---|---|---|---|---|
| 1 | 3 | dart | 5, 5, 5, 5 | weapon |
| 2 | 16 | dart | 11, 10, 9, 8 | shield |
| 3 | 26 | weaver | 0, 0, 0 | weapon |
| 4 | 44 | gunner | 4, 11 | bomb |
| 5 | 58 | dart | 2, 5, 8, 11, 14 | shield |
| 6 | 66 | weaver | 15, 15, 15, 15 | weapon |
| 7 | 88 | gunner | 3, 8, 13 | bomb |
| 8 | 100 | dart | 1, 14, 1, 14, 1, 14 | shield |
| 9 | 112 | weaver | 0, 15, 0, 15 | bomb |

When every member of a squad has come and every one of them was destroyed, the squad leaves something behind: it appears in the square in which the last of them was destroyed. If even one member flew away, the squad leaves nothing.

**The boss** covers 3 columns and 2 rows. Its place is the square of its top left corner. It comes at (6, 0) with 36 health, moving right. It can be hit in each of its 6 squares. Destroying it gives 200 points.

It has three phases:

| Phase | Health | Moves | Shoots |
|---|---|---|---|
| 1 | 36 to 25 | when its age can be divided by 2 | when its age can be divided by 6: three straight bullets, one below each of its columns, from left to right |
| 2 | 24 to 13 | when its age can be divided by 2 | when its age can be divided by 4: two aimed bullets, one below its left column and then one below its right column |
| 3 | 12 or less | in every step | when its age can be divided by 5: below its left column a bullet that goes down and left, below its middle column a straight one, and below its right column one that goes down and right, in this order |

It moves 1 column in its direction. If that would take any part of it out of the field, it first turns around and then moves 1 column the other way.

When something would bring its health from above 24 to 24 or less, its health becomes exactly 24, and phase 2 begins. In the same way it becomes exactly 12 when phase 3 begins. At the beginning of phase 2 or 3:

- All bullets disappear at once.
- `guard` becomes 8. It goes down again from the next step on, see part 1 below. While `guard` is above 0, the boss does not move or shoot, its age does not grow, and nothing takes health from it. This holds from the moment the phase begins, so also for later shots in the same step. Shots that hit it are gone all the same.
- It calls two helpers, which come at the "Coming" part of the same step: two darts in (2, 0) and (13, 0) in phase 2, and two weavers in (0, 0) and (15, 0) in phase 3, the left one first. Helpers belong to no squad.

## Each step does these things in this order

1. **Counting.** `safe` goes down by 1 if it is above 0, and so does `guard`.
2. **Ship.** The ship moves 1 column if `left` or `right` is held down in this step, but not both, and 1 row if `up` or `down` is held down, but not both. Both can happen in one step. It stays in columns 0 to 15 and rows 6 to 11.
3. **Bomb.** If `b` is held down in this step and was not in the step before, and the player has a bomb, one bomb is used up. In the first step of a game, `b` counts as not held before. All bullets disappear, and every enemy loses 3 health, in the order in which they came.
4. **Shots.** Every shot moves up 2 rows, but one row at a time. After each row it hits an enemy that is in its square: the enemy loses 1 health and the shot is gone. If there are several enemies in the square, it hits only the one that came first. A shot that leaves the field at the top is gone too. The oldest shot makes its whole move first, then the next one.
5. **Firing.** If `a` is held down in this step, and the ship did not fire in the step before, new shots appear in the row of the ship: with power 1 in the column of the ship, with power 2 in the column to its left and the column to its right, and with power 3 in all these three. They are added from left to right. A shot that would be outside the field does not appear. This still counts as firing. In the first step of a game, the ship did not fire before, so it fires if `a` is held down in that step, even if `a` is still down from starting the game.
6. **Enemies.** The enemies act one after another, in the order in which they came. Each one gets 1 older, moves, and then shoots if its age says so.
7. **Meeting.** Every shot that is now in the same square as an enemy hits it, as in part 4, the oldest shot first. This includes the shots that were just fired.
8. **Bullets.** All bullets move, except those that were shot in this step. A bullet that leaves the field at the bottom or at a side is gone.
9. **Falling.** In steps with an even number, everything that squads left behind moves 1 row down, except what appeared in this step. What leaves the field at the bottom is gone.
10. **Coming.** Members of squads come. If two come in the same step, the one of the squad with the lower number comes first. After them come the helpers. If all members of all squads have come, no enemy is left, and there was no boss yet in this game, the boss comes.
11. **Taking.** Things left behind that are in the square of the ship are taken, the oldest first, except what appeared in this step.
12. **Touching.** If `safe` is 0, and there is a bullet or an enemy in the square of the ship, the ship is hit, but only once however many there are. The bullets in this square are gone, and the enemies in this square are destroyed whatever their health, with their points, in the order in which they came. Then:
    - With a shield, the shield is gone and `safe` becomes 4.
    - Without a shield, the player loses 1 life, all bullets disappear, power becomes 1, `safe` becomes 10, and the ship goes back to (7, 10). The number of bombs stays.

    If `safe` is above 0, nothing happens to the ship, the bullets or the enemies here.
13. **End.** If the score is 300 or more for the first time in this game, the player gets 1 more life, even if there was none left. Then, if no lives are left, the game is over. Otherwise, if the boss was destroyed, the game is won, even if other enemies are left.

An enemy at 0 health or less is destroyed at once, in the middle of a part too. It gives its points, does nothing more in this step, and later shots do not hit it. This is also when a squad leaves something behind.

**Bullets.** A bullet appears in the row below the one that shot it, in the same column (for the boss: in row 2). If that is outside the field, it does not appear. Every bullet moves 1 row down in every step. A straight one stays in its column. An aimed one also moves 1 column to the left in every step if the ship was further left than the bullet when it was shot, 1 column to the right if the ship was further right, and stays in its column if the ship was in the same column. It keeps this direction. Bullets pass through enemies, shots and each other. Only the squares at the "Touching" part count, so the ship and a bullet that change places do not touch.

**Things left behind.** Taking one has this effect:

- weapon: power goes up by 1. If it is 3 already, the player gets 50 points instead.
- shield: the ship has a shield. If it has one already, the player gets 50 points instead.
- bomb: the player gets 1 more bomb. With 3 bombs already, it is 50 points instead.

After the game is over or won, nothing changes until `a` is pressed, which starts a new game from the beginning. An `a` that was already down when the game ended does not count until it is pressed again.

## Drawing

Draw every thing in the middle of its square, at least 6 by 6 pixels and at most 14 by 14, so that these look different from each other and from an empty square: the ship without a shield, the ship with a shield, a dart, a weaver, a gunner, a shot, a bullet, a weapon, a shield and a bomb left behind. Draw the boss as one piece of 42 by 28 pixels over its 6 squares. It must look different while `guard` is above 0. When several things are in one square, it does not matter which is on top.

Show the score, the lives and the number of bombs as text to the right of the field, from x = 240 on. Labels such as "Score" are allowed there. Leave squares with nothing in them empty.

## State

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `lives`, `power`, `bombs` | numbers |
| `ship` | list of two numbers: column and row |
| `shield` | true or false |
| `safe`, `guard` | numbers, as described. Both are 0 at the start of a game |
| `enemies` | text: for each enemy a letter (`D` dart, `W` weaver, `G` gunner, `X` boss), its column, a comma, its row, a colon and its health, in the order in which they came. For example `D5,3:1 G4,2:4`. For the boss it is the square of its top left corner |
| `shots`, `bullets` | texts: column, a comma and row of each one, the oldest first. For example `9,10 4,2` |
| `drops` | text: what squads left behind, the oldest first: a letter (`W` weapon, `S` shield, `B` bomb), column, a comma and row. For example `W5,3` |
| `over`, `won` | true or false. `over` stays false when the game is won |

In the texts there is one space between two things, and a text is `""` if there are none. After the end of a game, `state` keeps the values from the end of the last step.
