# Memory

Find the matching pairs of cards, using the pointer.

- There are 8 cards, 50 by 60, in 2 rows of 4. Their top left corners are at x = 36, 102, 168 and 234, and at y = 20 and 100. Cards are numbered 1 to 8, left to right and then top to bottom.
- Each card has a number from 1 to 4 on its face, and each number is on two cards. The cards are shuffled at the start of every game. All cards start face down.
- Touching a card that is face down turns it face up. Touching a card that is face up does nothing.
- When two cards have been turned up, `turns` goes up by 1. If they match, they stay face up for the rest of the game. If not, both stay face up for 1 second and then turn face down again. During that second, touches do nothing.
- When all 4 pairs are found, the game is won. The next touch anywhere starts a new game with newly shuffled cards, all face down. That touch does not turn a card.
- Draw face-down cards as plain rectangles. Draw face-up cards with their number as text on them. Every card stays visible.

`state` must hold:

| Name | Value |
|---|---|
| `faces` | list of 8 numbers: the number on each card, also while it is face down |
| `up` | list of 8 values, true or false: is that card face up? |
| `turns` | number |
| `won` | true or false |
