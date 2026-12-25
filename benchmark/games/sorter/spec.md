# Sorter

Drag three blocks into the bins of the same colour, using the pointer.

- There are three blocks, 20 by 20: 1 is red, 2 is green and 3 is blue. Their centres start at (60, 40), (160, 40) and (260, 40), in that order.
- There are three bins, 40 by 40. Their centres are at (60, 140) for blue, (160, 140) for red and (260, 140) for green.
- Touching a block picks it up. While the pointer stays down, the block's centre is where the pointer is. A touch that starts beside the blocks picks up nothing, even if the pointer then slides over a block. Only one block can be held.
- Letting go drops the block. If its centre is inside the bin of its own colour, it moves to the centre of that bin and stays there for good: it can no longer be picked up.
- If it is dropped anywhere else, it goes back to where it started, and `mistakes` goes up by 1.
- When all three blocks are in their bins, the game is won. Pressing `b` at any time starts again from the beginning.
- Draw the bins, and draw the blocks on top of them. Show the number of mistakes as text in the top left corner, above y = 20.

`state` must hold:

| Name | Value |
|---|---|
| `blocks` | list of three lists of two numbers: x and y of each block's centre |
| `held` | number of the block being held, or 0 |
| `sorted` | how many blocks are in their bins |
| `mistakes` | number |
| `won` | true or false |
