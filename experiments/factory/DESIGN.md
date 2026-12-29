# Wickwork: the design

Written before the code. The numbers were tuned afterwards; `games/factory/rules.lua` has the real ones.

**The idea.** Fog lies over a small bay. You run the lamp works on its shore: dig wax, sand and ore, turn
them into candles, glass and copper, and those into lamps, mirrors, lanterns and beacons. Every goal lights
one more lamp along the shore. The last one lights the lighthouse, and that is the win.

**The map.** 15 by 10 tiles, 32 pixels each, all on one screen of 480 by 448. That shape is a compromise: an
upright and a sideways phone both show a tile at about 25 pixels. The pier (three tiles) is on the right, the
three fields of wax, sand and ore lie apart. Which field is which changes from game to game, as do the rocks.

**What moves.** Belts carry at most 2 goods per tile and crossings 4. The land has 130 tiles, so even a map full
of crossings has at most 520 goods and stays below 1000 entities. A belt takes from behind and from both sides, in turns.

| Machine | What it does |
|---|---|
| Digger | stands on a field, digs what lies there |
| Kiln | wax to candle, sand to glass, ore to copper |
| Splitter | shares what arrives among all belts and machines next to it |
| Bench | two goods to one: candle + glass = lamp, copper + glass = mirror, lamp + copper = lantern |
| Lightsmith | lantern + mirror + candle = beacon |
| Pier | takes everything and pays for it |

A machine puts out at its front and takes in on the other three sides. It has no menu of recipes: what
arrives decides. A machine that stands still shows why, in a bubble: the good it waits for, a full exit, or a
good that it cannot use.

**Touch.** A drag always lays a belt, whatever is selected. A drag that starts on a machine turns it that way,
one that ends on a machine or the pier feeds it, and one straight through another belt crosses it. A tap places
the selected machine; on a belt it takes the belt's place and direction. A tap on something that is there
selects it: TURN, FASTER, REMOVE. The REMOVE tool takes away by tap or drag.

**Money.** Belts are free. The pier pays for all goods, machines cost coins, and removing one returns all it
cost, improvements too. So the worth of a factory never falls, and nobody can get stuck without money.

**Goals.** Nine: wax, candles, glass, lamps, lamps against the clock, mirrors, lanterns, lanterns against the
clock, beacons. "Against the clock" means so many in any one minute. Nothing is lost by missing it, but it asks for
a better layout, not for patience. Each goal pays, and the early ones unlock the next machine.

**The first minute.** The digger is selected already and a wax tile blinks. Then a light runs from the digger to
the pier, and the line says "Drag from the digger to the pier".

**Pictures.** Drawn by our own script with the renderer of Smolony, from shapes made for this game.
