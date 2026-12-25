# Depths

Explore two dark floors turn by turn, take the gem on the second floor and bring it back to the exit on the first.

Each floor is a grid of 24 columns and 14 rows of squares. Columns and rows are counted from 0, and a square is written as (column, row), so the top left one is (0, 0). These are the floors at the start of a game:

```
floor 1                    floor 2
########################   ########################
#......#.......#.......#   #......#.......#.......#
#......#.......#.......#   #......#.......#.......#
#..............#.......#   #......D...............#
#......#.......#.......#   #......#.......#.......#
###.####.......##D######   ########.......####.####
#......###.#####.......#   #......##.######.......#
#......#.......#.......#   #......#.......#.......#
#..............D.......#   #..............#.......#
#......#.......#......S#   #......#..N....D......S#
#......#.......#.......#   #......#.......#.......#
###.####...N...#.......#   #..............#.......#
#E.............#.......#   #......#.......#.......#
########################   ########################
```

`#` is a wall, `.` is floor, `D` is a closed door, `S` is the stairs, `E` is the exit and `N` is a nest. A nest is a square like floor for everyone. The player starts on the exit of floor 1.

**The things at the start**, in the order in which they are in the lists. Each is written as its letter, its column, a comma and its row:

| | Floor 1 | Floor 2 |
|---|---|---|
| Monsters | `r5,8 s9,3 o11,2 s9,12 r12,9 r19,7` | `r18,10 s17,2 r11,3 o4,8 s2,11 o4,2` |
| Items | `p2,1 k5,2 i3,7 f12,7 p20,11 w21,2` | `k21,1 p13,1 f9,7 i13,11 g1,1 p2,4` |

Monsters: `r` is a rat with 3 health, `s` a snake with 4 and `o` an ogre with 8. Items: `p` potion, `f` fire, `i` ice, `k` key, `w` sword, `g` gem. New monsters and items are always added at the end of the list of their floor.

The player starts with 20 health, which is also the most possible, 2 strength, no keys and an empty bag. No health ever goes below 0.

**A turn** happens each time a button is pressed during a game and does something. Holding a button is not another press. Nothing changes between turns. `turns` counts them. A press that does nothing, as stated below, is not a turn. In a turn, these things happen in this order:

1. **The player acts**, depending on the button:
   - `up`, `down`, `left` or `right` looks at the next square that way. A wall, or a closed door while the player has no key: the press does nothing. A closed door while the player has a key: the player stays where they are, uses up 1 key, and the door becomes floor for the rest of the game. A monster: the player stays and hits it, and it loses as much health as the player's strength. Otherwise the player moves there.
   - `a` waits.
   - `b` uses the first item of the bag, which is then gone from it. With an empty bag the press does nothing.
     - Potion: 8 more health, but at most 20, and `poison` becomes 0.
     - Fire: every monster on this floor whose column and row both differ by at most 2 from the player's loses 3 health, in the order of the list. Walls do not matter.
     - Ice: `ice` becomes 4.
2. **Poison.** If `poison` is above 0, it goes down by 1 and the player loses 1 health. Otherwise, if the number of this turn can be divided by 10, the player gets 1 health, but never more than 20.
3. **The monsters** of the player's floor act, one after the other in the order of the list, see below. This part and the next one are left out in a turn in which the player took the stairs, and `ice` does not go down in such a turn. Otherwise, if `ice` is above 0, it goes down by 1 instead, and this part and the next one are left out. So ice also works in the turn in which it is used, and for 4 turns in all, not counting turns in which the player takes the stairs.
4. **The nest.** If the number of this turn can be divided by 12, a new rat appears on the nest of the player's floor, if no monster, no item and not the player is there and fewer than 8 monsters are on this floor. It does nothing more in this turn.
5. **Seeing.** All squares of the player's floor whose column differs by at most 3 and whose row by at most 2 from the player's are now seen, and stay seen for the rest of the game. Walls do not matter. This also happens at the start of a game.

As soon as the player has no health left, the game is over, and the rest of the turn does not happen. So no new squares are seen in that turn, even if the player has moved.

**Moving onto a square** in part 1 of a turn does this:

- An item there is picked up. Potions, fire and ice go to the end of the bag, which holds 3 items. If the bag is full, the item stays where it is. A key adds 1 to `keys`. The sword adds 1 to the strength. The gem sets `gem` to true and wakes all ogres on both floors.
- On the stairs, the player is at once on the other floor, on its stairs. This happens only when moving onto the stairs, not when staying there.
- On the exit with the gem, the game is won at once: this turn is counted, but nothing else of it happens. Without the gem, the exit is like floor for the player.

The two floors are separate. Everything on a floor stays as it was while the player is on the other one: monsters, items, open doors and seen squares. `poison` and `ice` belong to the player, so changing floors does not end them. Part 2 of a turn also happens when the player took the stairs.

**What a monster does when it acts.** It is beside the player if the column difference plus the row difference is 1. This sum is called its distance. A monster can only move onto a square that is floor (also a door that was opened) or a nest and that has no monster, no item and not the player on it.

- **Rat.** Beside the player, it bites: the player loses 1 health. Otherwise, if its distance is at most 6, it takes one step towards the player. It tries the direction, across or up and down, in which the difference is larger, and across if both are equal. If it cannot move there, it tries the other direction, but only if the difference in that one is not 0. If that is not possible either, it stays.
- **Snake.** Beside the player, it bites: the player loses 1 health, and if any health is left, `poison` becomes 4. Otherwise it moves one square in its own direction, which is right at the start. If it cannot move there, it turns around instead and does not move in this turn.
- **Ogre.** It sleeps at first. If it still sleeps when its time to act comes and its distance is at most 4, it wakes up, in turns with an odd number too, and can act in the same turn if its number is even. A sleeping ogre also wakes up when it loses health. Once awake it never sleeps again. An ogre that is awake acts only in turns with an even number: beside the player it hits, and the player loses 3 health. Otherwise it steps towards the player like a rat, but at any distance.

**A monster without health** is gone at once, and `destroyed` goes up by 1. An ogre leaves a key on its square. Any other monster leaves a potion there if `destroyed` can now be divided by 3 and fewer than 8 items lie on this floor.

There are never more than 8 monsters or more than 10 items on one floor.

**The view** shows 15 columns and 9 rows of the player's floor, each square 16 by 16 pixels, with its top left corner at (0, 0) of the screen. The first column shown is the player's column - 7, but at least 0 and at most 9. The first row shown is the player's row - 4, but at least 0 and at most 5. The rest of the floor is not on the screen.

Draw what is on every seen square of the view: wall, floor, door, stairs, exit or nest, with the item, the monster or the player on it. In each square fill at least the middle 12 by 12 pixels. Floor may also be plain, but it must look different from squares that were not seen. All kinds of squares, items and monsters and the player must look different from each other; ogres may look the same asleep and awake. The player always looks the same and is on top of everything else, and things are on top of the squares. Squares that were not seen all look the same, whatever is there. Show the health, the keys and the bag as text at the right of x = 240 or below y = 144.

After the game is over or won, nothing changes until `a` is pressed, which starts a new game from the beginning, with everything as it was at first, and is not a turn.

`state` must hold these values, and after the end they stay as they are:

| Name | Value |
|---|---|
| `turns`, `health`, `strength`, `poison`, `ice`, `keys`, `destroyed` | numbers. `poison` and `ice` are 0 if there is none |
| `floor` | 1 or 2 |
| `player` | list of two numbers: column and row |
| `bag` | text: the letters of the items in the bag, the oldest first, for example `pf`. `""` if it is empty |
| `gem` | true if the player has the gem |
| `monsters` | text: the letter, the column, a comma, the row, a colon and the health of each monster on the player's floor, in the order of the list, with one space between two. An ogre that sleeps has the letter `z` instead of `o`. At the start it is `r5,8:3 s9,3:4 z11,2:8 s9,12:4 r12,9:3 r19,7:3`. `""` if there are none |
| `items` | text: the items lying on the player's floor, written as in the table above, in the order of the list. `""` if there are none |
| `doors` | text: the column, a comma and the row of each closed door on the player's floor, from top to bottom, with one space between two. `""` if there are none |
| `seen` | list of 14 texts of 24 letters, one for each row of the player's floor: `x` for a square that was seen, `.` for the others |
| `view` | list of two numbers: the first column and the first row shown |
| `over`, `won` | true or false. `over` stays false when the game is won |
