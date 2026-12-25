# Bombs

Blow up two monsters in a maze. Nothing moves until the player does something.

The maze is a grid of 11 columns and 7 rows of squares, 20 by 20 pixels each. Its top left corner is at (50, 30). Columns and rows are counted from 0, and a square is written as (column, row).

```
###########
#P..x....M#
#.#x#.#x#.#
#..x..x...#
#x#.#x#.#x#
#M...x..x.#
###########
```

`#` is a wall, `x` a crate and `.` is empty. The player starts at `P`. Monster 1 starts at the upper `M`, (9, 1), facing left. Monster 2 starts at the lower one, (1, 5), facing right.

**The game moves in turns.** A turn is one press of a button that does something:

- A direction button moves the player one square, if there is no wall, crate or bomb in that square. Otherwise nothing happens, and it is not a turn.
- `a` puts a bomb in the player's square. At most 2 bombs can be in the maze. If there are 2 already, or one is in this square, nothing happens, and it is not a turn.
- `b` waits. That is always a turn.

Holding a button does nothing more. `turns` counts the turns.

**Each turn** does these things in this order:

1. The player moves, puts a bomb or waits. A player who comes to a square with a power-up takes it: the reach of all bombs goes up by 1, also of those already in the maze.
2. If a monster is in the player's square, the player is hit.
3. The number on every bomb goes down by 1. A new bomb starts with 5, so it shows 4 after the turn in which it was put there.
4. Every bomb with the number 0 explodes. Its blast covers its own square and goes from there in all four directions, as many squares as the reach, which is 2 at the start. A wall stops it. A crate stops it too, but the crate's square is still covered. A blast that covers another bomb makes that one explode in the same turn, whatever its number. The bombs that exploded are gone.
5. All crates in covered squares are destroyed, 1 point each. They still stop every other blast of this turn, but are gone before the monsters move. The crates at (3, 2) and (6, 3) leave a power-up in their square. Blasts do not harm power-ups.
6. Every monster in a covered square is destroyed, 5 points each. If the player is in a covered square, the player is hit.
7. Each monster that is left looks at the square in front of it. If there is a wall, a crate or a bomb, it turns around and stays where it is in this turn. Otherwise it moves there. Monsters can share a square and do not take power-ups.
8. If a monster is in the player's square, the player is hit.

**A player who is hit** loses 1 of 3 lives and goes back to (1, 1) at once. The rest of the turn goes on as usual, but the player cannot be hit again in the same turn. The bombs, crates, monsters and the reach stay as they are.

At the end of the turn, the game is over if no lives are left. Otherwise it is won if both monsters are destroyed. After either, buttons do nothing, except that `a` starts a new game from the beginning, without putting a bomb.

Draw the walls, crates, power-ups, bombs with their number as text, monsters and player. Show the score and the lives as text above y = 30.

`state` must hold:

| Name | Value |
|---|---|
| `maze` | list of 7 texts of 11 letters, one per row: `#` wall, `x` crate, `+` power-up, `.` empty, and for a bomb its number, `1` to `4`. Player and monsters are not in it |
| `player` | list of two numbers: column and row |
| `monsters` | list of two such lists, for monster 1 and monster 2. `[-1, -1]` for a destroyed one |
| `turns`, `score`, `lives`, `reach` | numbers |
| `over`, `won` | true or false. `over` stays false when the game is won |
