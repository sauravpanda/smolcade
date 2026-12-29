# Kettle Clash: tournament, pictures and limits

The game is in `games/arena`, and `games/arena/BOTS.md` says how to write a bot. `DESIGN.md` here is the design.

    cargo build --release
    node experiments/arena/tournament.mjs 20 --pairs            # all six bots, all arenas, both sides
    node experiments/arena/tournament.mjs 10 --bots earl,mine   # only some
    node experiments/arena/look/make.mjs                        # draws all pictures again, in some minutes

`league.lua` plays matches with the game's own rules and bots but without the screen. `chooser.lua` plays the
real game by touch; the tournament compares six such matches with `league.lua`. A test that a new bot beats the others
is not in CI, because it takes about a minute.

`trial/bot_nimbus.lua` was written by an AI agent that had read only `BOTS.md`, to test that page. It is not
in the game, because it wins too often.

The kettles and kitchen things in `look/models.mjs` are our own shapes, drawn with the renderer in
`experiments/smolony/look`. Nothing was copied or downloaded.

## What keeps a bot in its place, and what does not

It protects against mistakes, not against someone who means harm. **Only run bots that you have read.**

Works, and has tests: a bot cannot name `state`, `entities`, `input` or any other part of the game; it gets copies; an
error, a wrong answer, a loop without end or too much memory costs it turns or the match, and the other side nothing.

Does not work, and cannot be solved in Lua alone:

- A loop without end freezes the picture for a moment, until the engine's limit of 5,000,000 instructions a tick stops it.
  Lua cannot ask how much is used, so a bot that stays just below it slows the game down and is not punished.
- The limit counts instructions, not time. One call such as `table.concat` on a huge table is one instruction.
  The calls that can run almost for ever (`string.rep`, patterns, `table.move`) are left out for that reason.
- All bots share 64 MB. A bot that slowly fills its memory can make the game itself run out.
- A loop at the top of a bot's file, outside `think`, uses up the work for loading the whole game.
- Values in a `local` at the top of a file stay from match to match, and both kettles share them if they use the same bot. So such
  a bot can break "same seed, same match". Lua cannot load a file twice here.
