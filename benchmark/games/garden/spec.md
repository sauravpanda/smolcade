# Garden

Plant, water and sell vegetables with the pointer, keep weeds and animals away, and pay the rent in time.

The garden has 48 beds in 8 columns and 6 rows, 20 by 20 pixels each. Its top left corner is at (20, 50). Columns and rows are counted from 0, and a bed is written as (column, row). Beds have numbers from 0 to 47: the number is row × 8 + column. "In the order of their numbers" means row by row, each row from left to right.

Above the garden are 6 buttons, 30 by 16 pixels each. Their top edge is at y = 28, and their left edges are at x = 20, 54, 88, 122, 156 and 190. From left to right they are: `radish`, `corn`, `melon`, `can`, `hand` and the well.

The game moves in steps. The first step comes 12 ticks after the start of a game, and then there is one every 12 ticks. `steps` counts them. A day has 24 steps: day 1 is steps 1 to 24, day 2 is steps 25 to 48, and so on.

A game starts with 20 money, an empty garden, a can with 10 water, and the tool `hand`.

## Vegetables

| Kind | Costs | Steps to grow | Normal price | Price falls by | Price rises by |
|---|---|---|---|---|---|
| radish | 2 | 8 | 5 | 1 | 3 |
| corn | 4 | 16 | 12 | 2 | 6 |
| melon | 8 | 28 | 26 | 4 | 12 |

A bed holds nothing, a vegetable, or a weed. A vegetable is growing at first, and later ripe. Every bed with a growing vegetable has a number for its water, 0 to 9.

The three prices start at the normal price. Each day one kind is the favourite: radish on day 1, corn on day 2, melon on day 3, then radish again on day 4, and so on.

## Touching

A touch counts once, where it starts, and has its effect at once, between two steps. It works at any time while a game goes on. `day` tells to which day a touch belongs, so a touch after step 24 and before step 25 is still in day 1.

- **A button.** One of the first five buttons chooses that tool. The tool stays the same until another one is chosen. The well does not change the tool: it starts filling the can. `filling` becomes 4, and the can is empty (0 water) until it is full again. If the can is being filled already, touching the well does nothing. Otherwise it works however much water the can has, also when it is full.
- **A bed with an animal on it.** The touch only chases the animal, whatever the tool is. A mouse goes away at the first touch. A boar goes away at the second touch, wherever it was at the first one. If there are several animals on the bed, the touch is for the one that came first.
- **A bed without an animal.** This depends on the tool:
  - `radish`, `corn`, `melon`: if the bed is empty and there is enough money, pay what the vegetable costs and plant it. It has 0 water.
  - `can`: if there is a growing vegetable, and the can has water, the water of this bed becomes 9, and the can has 1 less. This holds for a bed that still has water too.
  - `hand`: a ripe vegetable is sold and the bed is empty. The player gets the price of its kind, or two times the price if the kind is the favourite of this day. After that, the price of its kind falls, but never below 1. A weed is pulled out and the bed is empty. A growing vegetable stays.
  - In all other cases nothing happens.

Touches anywhere else do nothing.

## Each step does these things in this order

1. **The can.** If `filling` is above 0, it goes down by 1. When it gets to 0, the can has 10 water.
2. **Rain.** In the first step of day 3 and of day 5, the water of every growing vegetable becomes 9.
3. **Growing.** This goes over the beds in the order of their numbers.
   - A growing vegetable with water above 0 has grown for one more step. Then its water goes down by 1, or by 2 if there is a weed in at least one of the beds next to it (above, right, below or left), but not below 0. When it has grown for all its steps, it is ripe, and its water is 0. A growing vegetable without water waits: nothing happens to it.
   - A ripe vegetable gets 1 step older. It becomes ripe with age 0. At age 30 it turns into a weed.
   - A weed that appears in this part takes no water from other beds in this step yet.
4. **Weeds.** All weeds, except those that appeared in this step, get 1 step older, in the order of their numbers. New weeds have age 0. When the age of a weed can be divided by 10, it spreads: a new weed appears in the first empty bed among those above, right, below and left of it, looked at in this order. If none of them is empty, it does not spread this time.
5. **Seeds in the wind.** In every step whose number can be divided by 16, a new weed appears in the bed with the number (`steps` / 16 × 29 + 5) mod 48, if this bed is empty.
6. **Animals.** They act one after another, in the order in which they came. A mouse acts only in steps whose number can be divided by 2, and a boar only in steps whose number can be divided by 3. An animal that acts looks for the nearest ripe vegetable: the one with the smallest column difference + row difference. If several are equally near, it takes the one with the lowest number. If there is no ripe vegetable, the animal stays where it is and does nothing.
   - If the animal is not on the bed of this vegetable, it moves 1 bed: along its row if the columns are different, otherwise along its column. It does nothing else in this step, so a mouse that arrives takes its first bite when it acts the next time. But a boar destroys a growing or ripe vegetable in every bed it moves to, at once, also the one it was looking for. The bed is then empty, and the boar stays.
   - If a mouse is on the bed of this vegetable, it takes a bite. At the third bite the vegetable is gone, the bed is empty, and the mouse that took this bite goes away. The bites belong to the vegetable: it does not matter which mice took them, or whether a mouse was chased in between.
   - If a boar is on the bed of this vegetable, the vegetable is gone at once, the bed is empty, and the boar stays.
7. **A new animal.** In every step whose number can be divided by 10, a new animal comes if there are fewer than 4 animals. It does not act in this step. The 1st, 2nd, 3rd, 4th and 5th animals of a game come to the beds (0, 1), (7, 4), (3, 0), (4, 5) and (7, 0), and then it starts again with (0, 1). Every third animal is a boar (the 3rd, 6th, 9th and so on), the others are mice. Only animals that really came are counted. It does not matter what is in the bed, and nothing happens to it when the animal comes.
8. **Evening.** This happens only in the last step of a day (`steps` can be divided by 24). First every price rises, but not above the normal price. Then on day 2 the rent is 20 money, on day 4 it is 80, and on day 6 it is 200; on the other days there is none. With less money than the rent, the game is over, and the money stays as it is. Otherwise the rent is paid. If that was the rent of day 6, the game is won.

After the game is over or won, nothing changes, whatever is touched, until `a` is pressed. This starts a new game from the beginning. `a` does nothing during a game.

## Drawing

Draw the 6 buttons at their places. The button of the chosen tool must look different from how it looks when it is not chosen.

Draw what is in the beds, within the 20 by 20 pixels of the bed and at least 8 by 8 pixels large. These must look different from each other: an empty bed, a weed, each of the three kinds while growing without water, each of the three while growing with water, and each of the three when ripe. (More or less water and more or less growing may look the same.) An empty bed may have a colour of its own or look like the background, but the same bed always looks the same when it is empty and has no animal on it.

Draw the animals on top of what is in the bed, at least 6 by 6 pixels large, in the middle of the bed. Mice and boars must look different. When several animals are on one bed, it does not matter which is on top.

Show the money, the day, the water in the can and the three prices as text above y = 26 or to the right of x = 225. Labels are allowed, there and on the buttons.

## State

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `money` | numbers |
| `day` | number of the day of the last step, so 1 in steps 1 to 24. It is 1 at the start of a game |
| `tool` | text: `radish`, `corn`, `melon`, `can` or `hand` |
| `can` | water in the can |
| `filling` | number, as described. 0 at the start of a game |
| `prices` | list of 3 numbers: the prices of radish, corn and melon, not doubled for the favourite |
| `beds` | list of 6 texts of 8 letters, one text for each row: `.` for an empty bed, `x` for a weed, `r`, `c`, `m` for a growing radish, corn, melon, and `R`, `C`, `M` for a ripe one |
| `water` | list of 6 texts of 8 digits: the water of each bed, `0` for beds without a growing vegetable |
| `animals` | text: for each animal a letter (`m` mouse, `b` boar), its column, a comma, its row, a colon, and how many more touches it takes to chase it away. For example `m0,1:1 b3,0:2`, in the order in which they came, with one space between two. `""` if there are none |
| `over`, `won` | true or false. `over` stays false when the game is won |
