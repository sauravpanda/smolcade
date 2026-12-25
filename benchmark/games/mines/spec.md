# Mines

Open every square that has no mine, using the pointer.

- The field is 9 columns by 7 rows of squares, 20 by 20 pixels each. Its top left corner is at (70, 30). Squares are numbered 1 to 63, left to right and then top to bottom.
- There are two layouts with 10 mines each. `*` is a mine. The first game uses layout A, the second B, the third A again, and so on.

```
Layout A     Layout B
.........    *...*....
.*....*..    ........*
.......*.    ..*......
...*....*    ......*..
*......*.    .*.......
.....*...    ....**...
..*....*.    *......*.
```

- The neighbours of a square are the up to 8 squares around it. The number of a square is how many of its neighbours have mines.
- All squares start closed. The game is always in one of two modes, open mode or flag mode. A new game starts in open mode. Pressing `b` switches between the two.
- Each touch counts once, where it starts. Touches outside the field do nothing.

**In flag mode**, touching a closed square puts a flag on it. Touching a flag takes it away. There are 10 flags: when all are on the field, touching a closed square does nothing. Touching an open square does nothing.

**In open mode**, touching a flag does nothing. Otherwise:

- Touching a closed square without a mine opens it. If its number is 0, all its closed neighbours without a flag open as well, and so on for each of them whose number is 0. Flags are never removed by this.
- Touching a closed square with a mine loses the game.
- **The first touch is safe.** If the first square that is touched to open it in a game has a mine, that mine first moves to the lowest-numbered other square without a mine. All numbers follow from the new places of the mines. Then the touched square opens as usual.
- Touching an open square whose number is 1 or more, with exactly that many flags on its neighbours, opens all its closed neighbours without a flag, each as if it had been touched. If one or more of them has a mine, the others still open, and then the game is lost.

`opens` counts the touches that opened at least one square, or lost the game.

When the game is lost, all mines without a flag are shown. Flags stay, right or wrong. The game is won when every square without a mine is open. After either, touches and `b` do nothing.

Pressing `a` at any time starts the next game.

Draw closed squares, open squares, flags and mines so that they look different. Draw the number of an open square as text, but nothing for 0. Above the field, show the number of flags left as text.

`state` must hold:

| Name | Value |
|---|---|
| `cells` | list of 63 texts, one per square: `""` closed, `"f"` flag, `"0"` to `"8"` open, `"*"` a mine that is shown |
| `flag_mode` | true or false |
| `flags_left` | 10 minus the flags on the field |
| `opens` | number |
| `result` | `""` while playing, then `"won"` or `"lost"` |
