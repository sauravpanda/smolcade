# Stack

Turn falling pieces so that they fill whole rows.

- The well is 8 columns by 12 rows of squares, 14 by 14 pixels each. Its top left corner is at (104, 6). Columns and rows are counted from 0, row 0 is at the top, and a square is written as (column, row).
- There are seven pieces of 4 squares. This is where each one appears. The first square of T, L, S, I, J and Z in the table is its **centre**.

| Piece | Squares |
|---|---|
| T | (3, 0), (2, 0), (4, 0), (3, 1) |
| L | (3, 0), (2, 0), (4, 0), (2, 1) |
| S | (3, 0), (4, 0), (2, 1), (3, 1) |
| O | (3, 0), (4, 0), (3, 1), (4, 1) |
| I | (3, 0), (2, 0), (4, 0), (5, 0) |
| J | (3, 0), (2, 0), (4, 0), (4, 1) |
| Z | (3, 0), (2, 0), (3, 1), (4, 1) |

- The pieces come in the order T, L, S, O, I, J, Z, over and over. A new game starts with T again.
- A position is **free** if every square of the piece is inside the left, right and bottom sides of the well and on no fixed square. Squares above the top (row -1 and higher up) are allowed.

**Buttons.** Every press counts once. Holding does nothing more.

- `left` and `right` move the piece one column, if that position is free.
- `up` turns the piece a quarter clockwise around its centre: a square that is `dx` to the right of the centre and `dy` below it goes to `-dy` to the right and `dx` below. If the turned position is not free, the game tries it one column to the left, and then one column to the right. If none is free, nothing happens. O never turns.
- `down` moves the piece one row down. If that position is not free, the piece is fixed where it is.
- `a` drops the piece as far down as it can go and fixes it there at once.
- `b` holds the piece: it is put aside, and the next piece appears. If a piece was already held, that one appears instead, and the order of the other pieces does not change. A piece always appears as in the table, not turned. After `b`, pressing `b` again does nothing until a piece has been fixed.

**Falling.** A piece also moves down by itself, or is fixed, just as with `down`. That happens 60 ticks after it appeared or last moved down, by itself or with `down`. Moving sideways and turning do not change that time.

**When a piece is fixed**, in this order:

1. All full rows are removed together, and the rows above move down.
2. 1, 2, 3 or 4 rows score 1, 3, 5 or 8 points. If this piece removes rows and the piece fixed just before it did too, 2 more points are added.
3. If any square of the fixed piece was above the top, the game is over.
4. Otherwise the next piece appears. If its position is not free, the game is over. This is also so for a piece that appears because of `b`.

When the game is over, nothing changes until `a` is pressed. That starts a new game, with an empty well and nothing held. That press does not drop the first piece.

Draw the well so that it can be seen while it is empty, the fixed squares and the falling piece. Show the score and the letter of the held piece as text left of the well (x below 100).

`state` must hold:

| Name | Value |
|---|---|
| `well` | list of 12 texts of 8 letters, top row first: the letter of the piece for each fixed square and `.` for the others. The falling piece is not in it. Not checked after the game is over |
| `kind` | letter of the falling piece. Not checked after the game is over |
| `piece` | list of the falling piece's 4 squares, each a list of column and row, sorted by row and then by column. Not checked after the game is over |
| `held` | letter of the held piece, or `""`. A new game holds nothing, and `b` works again |
| `rows` | number of rows removed in this game |
| `score` | number |
| `over` | true or false |
