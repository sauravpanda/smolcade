# Rally

Drive a car up a winding road, seen from above, and reach the finish before the time runs out. Other traffic, oil, ramps and the police are in the way.

The world has 32 columns, 0 to 31 from left to right, and rows that are counted upwards: the car starts in row 0 and drives towards higher rows. A square is one column wide and one row high.

**The road** is 8 squares wide in every row. Its squares are called lanes, 0 to 7 from left to right. In row 0 and below, lane 0 is in column 12. From row 1 on, the road follows this list of pieces, and after the last piece the list starts again:

| Piece | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Rows | 24 | 16 | 12 | 32 | 20 | 24 | 8 | 16 | 16 | 24 |
| Goes | straight | left | straight | right | straight | left | straight | left | straight | right |

In a piece that goes left or right, the road is shifted by 1 column in every 4th row of the piece (its 4th, 8th, 12th row and so on), and stays shifted from there on. In all other rows it is where it was in the row before. So lane 0 is in column 12 up to row 27, in column 11 from row 28, in column 10 from row 32, in column 8 in rows 40 to 55 and in column 9 from row 56.

**Things** are in a row and a lane, so their column is the column of lane 0 in their row plus their lane. When a thing changes its row, it keeps its lane.

| Letter | Thing | Number mod 8 | What it does |
|---|---|---|---|
| `c` | small car, a vehicle | 0 or 7 | drives 1 row up in every step |
| `t` | truck, a vehicle | 1 | drives 1 row up in every step whose number is even |
| `w` | weaver, a vehicle | 4 | drives 2 rows up in every step and changes lanes |
| `n` | oncoming car, a vehicle | 6 | drives 1 row down in every step |
| `o` | oil | 2 | stays, also when something drives over it |
| `f` | fuel can | 3 | stays until the car takes it |
| `r` | ramp | 5 | stays, also when something drives over it |

Things come in rows 15, 19, 23 and so on, one in every 4th row. Each one has a number. The first number is 9, and the next is always (number × 13 + 7) mod 64. The number mod 8 gives the kind, as in the table, and the number divided by 8, rounded down, gives the lane.

**The car** has a row and a column. A game starts with the car in row 0 and column 15, `speed` 0, `fuel` 100, `time` 60, 3 lives, a score of 0, no things and no police. `air`, `slide` and `safe` are 0 at first. The car is in the air while `air` is above 0, slides while `slide` is above 0, and is safe while `safe` is above 0.

The game moves in steps. The first step comes 8 ticks after the start of a game, and then there is one every 8 ticks. `steps` counts them. **Each step** does these things in this order:

**1. Safe.** `safe` goes down by 1 if it is above 0.

**2. Traffic.** The vehicles move one after the other, the one that appeared first begins. A vehicle moves one row at a time. It does not move into a square with another vehicle, but stops there for this step. If the car is in the square ahead, is not in the air and is not safe, the vehicle stops as well, but an oncoming car drives into the car: that is a crash. If the car is in the air or safe, vehicles move as if it was not there.

After its rows, also if it was stopped, a weaver changes lanes in every step whose number can be divided by 3: it moves 1 lane to its side, which is right at first. If there is no such lane, or another vehicle is in that square, or the car is there and neither in the air nor safe, the weaver stays in its lane and its side turns around.

**3. Steering.** The buttons that are held down at this moment count.

- If the car slides, `slide` goes down by 1, and this step is a sliding step, also if `slide` is 0 now.
- In the air nothing else happens in this part: speed and column stay.
- Speed: Without fuel the speed goes down by 1. Otherwise, in a sliding step it stays. Otherwise, with `down` held it goes down by 1. Otherwise, with `up` held it goes up by 1 in every step whose number can be divided by 3. The speed stays within 0 to 5.
- Column: In a sliding step the car moves 1 column to the side of the slide. Otherwise it moves 1 column to the left or right if `left` or `right` is held, but not both. This works at any speed, also at 0. The car stays within columns 0 to 31.
- If a vehicle is in the square that the car would move to, and the car is not safe: a truck or an oncoming car does not give way, and the car stays in its column. A small car or a weaver is pushed 1 lane on to the same side, and the car moves. If there is another vehicle in that next square, nobody moves. If there is no such lane, the pushed vehicle is destroyed for 20 points, and the car moves.

**4. Driving.** The car drives as many rows up as its speed is at the beginning of this part, one row at a time. In each new row, these things happen in this order:

- In the air, `air` goes down by 1. If it is 0 now, the car lands. If there is a vehicle in the square where it lands, and the car is not safe, the vehicle is destroyed for 50 points. If the car is still in the air, the next two points are left out.
- A vehicle in the square of the car, if the car is not safe:
  - A truck or an oncoming car: that is a crash.
  - A small car or a weaver, with a speed of 4 or 5: it is destroyed for 20 points, and the speed goes down by 2.
  - A small car or a weaver, with a lower speed: it is pushed 1 row up, and the speed becomes 1. But if there is another vehicle in the row above in the same lane, both vehicles are destroyed, for 20 points each. The speed becomes 1 in this case too.
  - In all these cases the car drives no more rows in this step.
- Then a thing that is not a vehicle, in the square of the car, also if the car hit a vehicle in this row. The speed that counts here is the one after the hit. These things work only when the car drives into their row like this. Moving onto them sideways in part 3 does nothing.
  - A fuel can disappears and gives 40 fuel, up to 100 at most, and 10 points.
  - On oil, `slide` becomes 4. The side of the slide is left if the oil is in lanes 0 to 3, otherwise right.
  - On a ramp, `air` becomes 9 if the speed is 3 or more, so the car lands in the 9th row after the row of the ramp. With less speed, nothing happens.
- In rows 150, 300 and 450, `time` goes up by 40. In row 600 the game is won at once: the time that is left is added to the score, and nothing else happens in this step. This is so even if the last life was lost in this step, because lives are looked at only in part 8.

After the last row, if the car is not in the air and not on the road, a speed above 1 goes down by 1.

**5. Police.** If there is no police car, count the steps in a row in which the speed is 5 at this point. In the 6th such step a police car appears, 4 rows below the car and in the column of the car. It does nothing more in this step, and the count starts again from 0. While there is a police car, nothing is counted. If there is a police car already:

- First it moves 1 column towards the column of the car, if it is not in that column. Then it drives up to 4 rows up, one at a time, but stops in the row of the car. It may leave the road.
- If there is a vehicle or oil in a square that it reaches by driving up a row, the police car is gone at once, for 100 points. The vehicle is gone as well, the oil stays. If both are there, it is still 100 points once.
- If it is still there and in the square of the car, and the car is not in the air and not safe, the car is caught: the police car is gone, the speed becomes 0 and `time` goes down by 20.
- If it is still there and more than 8 rows below the car, it is gone.

**6. Fuel and time.** `fuel` goes down by 1 with a speed of 1 to 3, by 2 with a speed of 4 or 5, and not at all with a speed of 0. `time` goes down by 1. Fuel and time never go below 0, also when the car is caught.

**7. Things come and go.** Things more than 6 rows below the car or more than 18 rows above it are removed. Then new things appear, lowest row first, in all their rows up to 12 rows above the car which have not had their turn yet. If there is already a thing in the same row and lane, the new one is left out, but its number is used up.

**8. The end.** The game is over if there are no lives left, if `time` is 0, or if fuel and speed are both 0.

**A crash** removes the truck or the oncoming car and costs 1 life. `speed` and `slide` become 0 and `safe` becomes 10. The step then goes on as usual, also after the last life: only part 8 ends the game. Things only meet when one of them moves into the square of another as described above. If a vehicle is already in the square of the car when the car stops being safe, nothing happens.

After the game is over or won, nothing changes until `b` is pressed, which starts a new game from the beginning. `b` does nothing during a game. Only a new press counts: if `b` is already down when the game ends, it has to be let go and pressed again.

**Drawing.** Each square is 10 by 10 pixels. Column 0 has its left edge at x = 0. The row of the car is always drawn from y = 140 to y = 150, the row above it from y = 130 to y = 140, and so on. The screen shows the rows from 12 above the car (at y = 20) to 3 below it. Everything outside is not seen. Draw the road, the things on it, the car and the police car. Things, the car and the police car are drawn in the middle of their square, at least 6 by 6 pixels large and not outside the square. The road, the ground beside the road, the 7 kinds of things, the police car, the car, and the car in the air must all look different from each other. The ground beside the road may look like the background. Show the speed, the fuel, the time, the score and the lives as text above y = 20.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `score`, `lives`, `speed`, `fuel`, `time`, `air`, `slide`, `safe` | numbers |
| `row`, `column` | numbers: where the car is |
| `things` | text: for each thing its letter, a colon, its row, a comma and its lane, in the order in which they appeared, with one space between two. For example `t:15,1 w:19,7`. `""` if there are none |
| `police` | text: row and column of the police car, for example `41,13`. `""` if there is none |
| `over`, `won` | true or false. `over` stays false when the game is won |
