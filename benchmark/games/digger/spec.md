# Digger

Survive in a cave where boulders fall and roll, monsters walk around and explode, and slime grows. Collect gems until the exit opens, and reach it in time.

The cave has 30 columns and 16 rows of squares. Columns and rows are counted from 0, and a square is written as (column, row). Each square holds one thing, or is empty:

| Letter | Thing | Letter | Thing |
|---|---|---|---|
| `.` | empty | `c` | exit, closed |
| `:` | earth | `E` | exit, open |
| `#` | steel | `f` | fly, a monster |
| `%` | brick | `m` | moth, a monster |
| `o` | boulder | `s` | slime |
| `*` | gem | `+` | fire |
| `P` | the player | | |

Every try starts with this cave:

```
##############################
#P::o:::::%:::::o::::::::*:::#
#:::*:o:::%::*::::%%%%%%%%:::#
#::::::o::::::::::%s.....%:::#
#:o::::::::%%:::::o......o:*:#
#:%%%:o:*::::::o:::%%%%%%::::#
#:::::::::o:::::::::*::o:::::#
#::......::::::o::::::::....:#
#::.::::.:::*::::::%%%::.::.:#
#::.:*::.:::::::o::::%::m::.:#
#::....f.::%%:::*:::::::....:#
#::::::::::::o::::::o::::::::#
#:o:::*:::......::::*::::o:::#
#::::o::::.::::.:::%%%%::*:::#
#::*::::::m.....::::::::::::c#
##############################
```

A game starts with 3 lives and a score of 0. Every try starts with 0 gems and a `time` of 240. Boulders and gems together are called **stones**. A stone is either falling or at rest, and all stones of the map are at rest at first. Every monster has a direction, which is left at first.

The game moves in steps. The first step comes 8 ticks after the start of a game, and then there is one every 8 ticks. `steps` counts them, through all tries.

**Each step** does these things in this order:

**1. Fire goes out.** Fire that appeared 3 steps ago disappears. Its square becomes empty, or a gem at rest if it was fire of a moth (see "Explosions"). So fire that appears in step 10 is there after steps 10, 11 and 12, and is gone in step 13. A gem that is left by fire is an ordinary gem from here on: in this same step it can already be collected in part 2, and can fall or roll in part 3.

**2. The player** looks at the buttons that are held down at this moment. If exactly one of `up`, `down`, `left` and `right` is held, the player acts on the next square in that direction, the target:

- Empty or earth: the player moves there. The square the player leaves is empty.
- Gem, falling or not: the player collects it and moves there.
- Open exit: the player moves there, and the game is won at once. The time that is left is added to the score, and `time` keeps its value. Parts 3 to 5 of this step do not happen.
- Boulder at rest, to the left or right, with an empty square right behind it: the player pushes. The first step of a push moves nothing. If the player pushes again in the very next step, in the same direction, the boulder moves one square on, still at rest, and the player moves to the square where it was. After that, another push has to begin with a first step again. The same holds if the player does anything else in the step after the first one, for example if no direction is held or `a` is held as well. Whether a boulder is at rest is decided in part 3 of the step before: a boulder that came to rest there can get the first step of a push now, but one that moved down or rolled there is still falling.
- Anything else: nothing happens.

If `a` is held as well, the player stays in place: earth in the target square disappears, a gem there is collected, and the square is then empty. With `a`, nothing happens to anything else. The player does not push and does not enter the exit.

A collected gem adds 1 to `gems` and 10 points to the score. The exit opens at the moment when `gems` becomes 12. The 12th gem itself still gives 10 points. Each gem collected after that in the same try gives 20 points instead of 10.

**3. Stones and monsters.** Go through all squares row by row from the top, and in each row from left to right. A stone or a monster that you find acts at once, so those after it already see the change. Each one acts at most once in a step, also if it moves to a square that you reach later.

A **stone** does the first of these that is possible:

- The square below is empty: it moves down one square and is falling now.
- It is falling, and below is the player or a monster: that one is crushed and explodes. The stone is in the area of the explosion, so it is gone too.
- Below is a brick or a stone at rest, and the square to the left and the square below that one are both empty: it moves one square to the left and is falling now.
- The same to the right.
- Otherwise it stays, and is at rest now.

So a stone at rest right above the player or a monster does not harm them. It starts to fall when they go away.

A **monster** looks at the 4 squares next to it (up, right, down, left). If the player or slime is in one of them, the monster explodes. Otherwise it moves only through empty squares:

- A fly looks to its own left hand side first: if it goes left, that is down, if it goes down, that is right, and so on. If that square is empty, it turns that way and moves there. Otherwise, if the square straight ahead is empty, it moves there. Otherwise it stays, and turns once to its right hand side.
- A moth does the same with left hand and right hand swapped.

**4. Slime.** Look at all squares with slime. Slime can grow into a square of earth or an empty square that is next to it (up, right, down, left).

- If there is slime, but none of it can grow, all slime turns into gems at rest. This is looked at in every step.
- Otherwise, in every step whose number can be divided by 4, one new square of slime appears. Number the squares with slime from 0, row by row from the top and in each row from left to right. The turn goes to number (`steps` / 4) mod (how many there are). If that one cannot grow, the turn goes to the next number, and after the last comes 0. The one whose turn it is grows into the first possible square in the order up, right, down, left. If there are 30 squares with slime now, or more, all slime turns into boulders at rest.

**5. Time.** If there is a player in the cave, `time` goes down by 1. If it is 0 then, the player explodes.

**Explosions.** An explosion happens at once, in the middle of whatever is going on. Its area is the square of the one that explodes and the 8 squares around it. Everything in the area except steel and the exit is replaced by fire that appears in this step. If a moth explodes, this is fire of a moth, otherwise it is not.

- If there are other monsters in the area, each of them explodes as well, at once and in its own square. This can go on from one to the next.
- If the player is in the area, the player is gone.
- If there is fire in the area already, it counts as fire that appears in this step. It is fire of a moth if the old or the new one was.

Fire does nothing in part 3. Things that appear in part 4 do nothing before the next step. Nothing can move into fire.

**Losing a life.** When the player is gone, 1 life is lost at once, and the step goes on to its end. If no lives are left, the game is over at the end of this step. Otherwise the steps go on without a player, with everything else as usual. At the very end of the 5th step after the one in which the player was lost, a new try starts: the cave, `gems`, `time` and the view are as at the start of a game, and `state` shows this already after that 5th step. For example, if the player is lost in step 20, `state` shows the new try after step 25, and the player can act again in step 26. `score`, `steps` and `lives` go on.

**The view.** The screen shows 16 columns and 8 rows of the cave. `view` is the column and row of the top left square that is shown. Every try starts with (0, 0). At the end of each step, if there is a player, first the column of the view changes as little as possible so that the player's column minus the view's column is from 5 to 10. Then it is limited to 0 to 14. In the same way the player's row minus the view's row is kept from 2 to 5, and the view's row is limited to 0 to 8. Without a player the view stays.

After the game is over or won, nothing changes until `b` is pressed, which starts a new game from the beginning. `b` does nothing during a game. Only a new press counts: if `b` is already down when the game ends, it has to be let go and pressed again.

**Drawing.** Each square is 20 by 20 pixels. The square at the top left of the view has its top left corner at (0, 20) on the screen. Squares outside the view are not seen. Every thing is drawn in the middle of its square, at least 10 by 10 pixels large and not outside the square. All 12 things must look different from each other, and nothing is drawn on an empty square. Show the gems, the time, the score and the lives as text above y = 20.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `lives`, `gems`, `time` | numbers |
| `player` | text: the column and row of the player with a comma between them, for example `1,1`. `""` while there is no player |
| `view` | list of two numbers: column and row |
| `cave` | list of 16 texts of 30 letters, one per row from the top, with the letters above. After the player entered the exit there is `P` in its square |
| `over`, `won` | true or false. `over` stays false when the game is won |
