# Lift

Bring passengers to their floors with one lift, using the pointer.

The house has floors 1 to 5. Floor 1 is at the bottom. Each floor has a button: a rectangle of 40 by 24 pixels with its centre at x = 40 and y = 160, 128, 96, 64 and 32 for floors 1 to 5.

The game moves in steps. The first step comes 15 ticks after the start of a game, and then there is one every 15 ticks. `steps` counts them. At the start the lift is on floor 1, empty, with closed doors, no floors requested and direction 0.

**Buttons.** Touching the button of a floor counts once, where the touch starts:

- If the doors are open and the lift is on that floor, `doors` goes back to 3.
- Otherwise the floor becomes requested, or, if it was requested already, not requested any more.

**Passengers.** These 12 come during a game:

| Passenger | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| comes in step | 2 | 4 | 10 | 12 | 12 | 13 | 20 | 24 | 30 | 31 | 40 | 44 |
| on floor | 3 | 1 | 5 | 2 | 2 | 2 | 4 | 1 | 3 | 3 | 5 | 1 |
| wants to go to | 1 | 4 | 2 | 5 | 3 | 1 | 1 | 5 | 5 | 2 | 1 | 2 |

**Each step** does these things in this order:

1. New passengers of this step come and wait on their floor, behind those who wait there already.
2. The lift does one of these, the first that fits:
   - If the doors are open, `doors` goes down by 1. At 0 they are closed.
   - If the lift is on a requested floor, the doors open: `doors` becomes 3, and the floor is not requested any more.
   - If no floor is requested, the direction becomes 0 and the lift stays.
   - Otherwise the lift moves one floor. If its direction is up or down and there is a requested floor further that way, it keeps that direction. If there is none further that way, it turns around. If the direction is 0, it goes towards the nearest requested floor, and up if two are equally near.
3. If the doors are open now, all passengers in the lift who want to go to this floor get out. Then the passengers who wait on this floor get in, one after the other, first the one who has waited longest, until 3 are in the lift. For everyone who gets in, the floor they want to go to becomes requested, if it is not already.
4. A passenger who came in step N and is still waiting at the end of step N + 25 leaves and is lost.

A passenger who gets out scores 3 points, or 5 if this is at most 12 steps after the step in which they came. For example, coming in step 2 and getting out in step 14 scores 5.

When 3 or more passengers are lost, the game is over. When all 12 have got out or are lost, and fewer than 3 are lost, the game is won. After either, nothing changes until `a` is pressed, which starts a new game from the beginning. `a` does nothing during a game.

Draw the five buttons, so that requested floors look different, and the lift right of them (x above 70), at the height of its floor. Show the number of passengers waiting on each floor and the score as text.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `lost` | numbers |
| `floor` | the floor the lift is on, 1 to 5 |
| `direction` | 1 for up, -1 for down, 0 for none. Opening and closing the doors does not change it |
| `doors` | 0 when closed, otherwise the number described above |
| `requests` | list of 5 true or false, for floors 1 to 5 |
| `waiting` | list of 5 texts, for floors 1 to 5: the floors that the passengers waiting there want to go to, as digits, first the one who has waited longest. `""` if nobody waits |
| `riders` | text: the floors that the passengers in the lift want to go to, as digits, in the order they got in |
| `over`, `won` | true or false. `over` stays false when the game is won |
