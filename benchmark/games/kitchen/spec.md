# Kitchen

Cook what the customers order, and serve it before they lose their patience. Everything is done with the pointer.

**The places** on the screen. All of them are rectangles, given as x, y, width, height, with x and y of the top left corner:

| Place | Rectangle |
|---|---|
| seats 1 to 3 | (10, 16, 92, 36), (114, 16, 92, 36) and (218, 16, 92, 36) |
| board | (10, 60, 40, 40) |
| pans 1 and 2 | (62, 60, 40, 40) and (114, 60, 40, 40) |
| plates 1 and 2 | (166, 60, 40, 40) and (218, 60, 40, 40) |
| bin | (270, 60, 40, 40) |
| hand | (140, 106, 40, 24) |
| belt squares 0 to 9 | square n is (10 + 30 × n, 138, 30, 30) |

**Food** is written with one letter each:

- Raw food comes on the belt: bread `b`, meat `m`, egg `e` and tomato `t`.
- Finished parts are: bread `b` (it needs no work), cooked meat `M`, fried egg `E` and chopped tomato `T`.
- Burnt food is `x`, whatever it was before.

**Dishes.** A dish has exactly these parts, no more and no fewer. It does not matter in which order they were put on the plate.

| Dish | Parts | Price | Patience |
|---|---|---|---|
| `toast` | `b`, `T` | 4 | 40 |
| `eggroll` | `b`, `E` | 5 | 40 |
| `salad` | `T`, `T` (two chopped tomatoes) | 6 | 45 |
| `burger` | `b`, `M`, `T` | 8 | 55 |
| `feast` | `b`, `M`, `E`, `T` | 12 | 70 |

The game moves in steps. The first step comes 12 ticks after the start of a game, and then there is one every 12 ticks. `steps` counts them. A game starts with nothing in the hand, an empty belt, an empty board, empty pans, two empty plates, free seats, 0 points and no customers.

**Touching a place** counts once, where the touch starts, and works at once, between the steps. The hand carries one thing at a time: one piece of food, or one dish. Everything that is not in this list does nothing:

- **Belt square** with food on it, with an empty hand: the hand takes the food, and the belt square is empty.
- **Board**: a raw tomato in the hand is put on the empty board. A chopped tomato on the board is taken with an empty hand. A tomato that is not chopped yet cannot be taken.
- **Pan**: raw meat or a raw egg in the hand is put into the pan if it is empty. Cooked, fried or burnt food in the pan is taken with an empty hand. Food that is not ready yet cannot be taken.
- **Plate**: a finished part (`b`, `M`, `E` or `T`) in the hand is put on the plate, if the plate is there and has fewer than 4 parts. With an empty hand, a plate with at least 1 part on it is taken: the hand now carries a dish with these parts, and the plate is missing for 6 steps. A dish cannot be put back on a plate.
- **Bin**: whatever is in the hand is thrown away. This costs 1 point, but `points` never goes below 0. With an empty hand, nothing happens and it costs nothing.
- **Seat** with a waiting customer, with a dish in the hand:
  - If it is the dish that this customer ordered, the customer is served. `streak` goes up by 1 first. Then the points go up by the price, plus the customer's patience divided by 10 and rounded down, plus the streak, but never more than 3 for the streak. The hand is empty, and the customer eats for 4 steps.
  - If it is anything else, the customer refuses it. The customer loses 10 patience, but keeps at least 1, and `streak` becomes 0. The dish stays in the hand.

**Each step** does these things in this order:

1. **Pans.** The time of all food in the pans goes up by 1. It is 0 when the food is put in. Meat is cooked when its time is 10 and burnt when its time is 20. An egg is fried when its time is 6 and burnt when its time is 14. Burnt food has no time any more.
2. **Board.** If there is a tomato on the board that is not chopped yet, and the hand is empty at this moment, its work goes up by 1. It is 0 when the tomato is put there, and the tomato is chopped when it is 5. While the hand carries something, the work stands still, but it is not lost.
3. **Plates.** For each missing plate, the steps that are left go down by 1. At 0 the plate is there again, without any parts.
4. **Belt.** In every step whose number can be divided by 2, the belt moves: all food moves to the next square, from 0 towards 9, and food that was on square 9 falls off and is gone. Then the next entry of this list comes on square 0. After the last entry the list starts again. A dot means that the square stays empty: `b t m . b e t b t . m b`
5. **Seats.** Look at seat 1, then seat 2, then seat 3:
   - If the customer there is eating, the steps that are left go down by 1. At 0 the customer leaves, and the seat is free.
   - If the customer there is waiting, the patience goes down by 1, or by 2 if there is burnt food in at least one pan. If it is 0 or below now, the customer leaves without food: the seat is free, `lost` goes up by 1 and `streak` becomes 0. At once, every other customer who is waiting on a seat at this moment loses 5 patience, but keeps at least 1. So this can make the customers on the next seats leave in the same step too.
6. **New customers.** If a customer comes in this step, that customer goes to the end of the queue outside. Customers in the queue lose no patience.
7. **Sitting down.** Look at seat 1, then seat 2, then seat 3: if the seat is free and there is somebody in the queue, the first one in the queue sits down there and starts to wait, with the full patience for the dish. The patience does not go down in this step any more.
8. **End.** If `lost` is 3 or more, the game is over. Otherwise, if all 12 customers have come, the queue is empty and all seats are free, the game is won.

**The 12 customers** come in these steps, and order these dishes:

| Step | 2 | 6 | 18 | 30 | 42 | 54 | 64 | 74 | 84 | 92 | 100 | 108 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dish | toast | eggroll | burger | salad | toast | feast | eggroll | burger | toast | feast | salad | burger |

After the game is over or won, nothing changes until `a` is pressed, which starts a new game from the beginning. `a` does nothing during a game, and `b` never does anything.

**Drawing.** Draw every place inside its own rectangle, so that one can see what is there. The queue is not drawn. How things look is up to you, but these must look different from each other, inside the rectangle of the place:

- on the belt: an empty square, `b`, `m`, `e` and `t`,
- the board: empty, with a tomato that is not chopped yet, and with a chopped one,
- a pan: empty, with food that is not ready yet, with food that is ready, and with burnt food,
- a plate: missing, there without any parts, and with parts. Show the letters of its parts as text,
- the hand: empty, and with each kind of thing in it (`b`, `m`, `e`, `t`, `M`, `E`, `T`, `x`, or a dish),
- a seat: free, with a customer who is waiting, and with one who is eating. For a waiting customer, show the name of the dish and the patience as text.

Show the points and the lost customers as text above y = 16. Labels with the names of the places, such as "bin", are allowed but not needed.

`state` must hold:

| Name | Value |
|---|---|
| `steps`, `points`, `served`, `lost`, `streak` | numbers. `served` counts the customers who were served in this game |
| `hand` | text: the letter of the food, or for a dish `dish:` and then the letters of its parts in the order they were put on the plate. For example `t` or `dish:bMT`. `""` if it is empty |
| `belt` | text of 10 letters for the squares 0 to 9, with a dot for an empty square. For example `b.tb......` |
| `board` | text: `t,` and the work for a tomato that is not chopped yet, for example `t,3`. `T` for a chopped one. `""` if it is empty |
| `pans` | list of 2 texts: the letter of the food, a comma and its time, for example `m,4`, `M,12` or `E,6`. Only `x` for burnt food. `""` if it is empty |
| `plates` | list of 2 texts: the letters of the parts in the order they were put there, for example `bM`. `""` for a plate without parts. For a missing plate `-,` and the steps that are left, for example `-,6` just after it was taken |
| `seats` | list of 3 texts: the dish, a comma and the patience for a waiting customer, for example `burger,55`. `eats,` and the steps that are left for one who is eating, for example `eats,4` just after serving. `""` if it is free |
| `queue` | text: the dishes of the customers in the queue, the first one first, with one space between two. `""` if there are none |
| `over`, `won` | true or false. `over` stays false when the game is won |
