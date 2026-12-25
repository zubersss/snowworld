# Plan

One small place first: a 250 x 250 m valley with a river, a hamlet of 5 houses, one hero tree and one cliff. Nothing else until it is approved. Work stops after every stage for an OK.

1. Empty scene and speed test on the phone (done, approved)
2. One still view that matches a painting (done)
3. **The magus walking, running and casting in that view** (this stage)
4. Wind and water, finished to the last detail
5. Villagers and animals
6. The other powers, a few at a time

The powers follow [POWERS.md](POWERS.md), the owner's full list and rules. Stage 4 builds its shared parts (aiming, size ring, charge meter, the three casts, one effects system, how the world reacts) together with Wind and Water. Fire and Gravity come first in stage 6, then Ice, Storm, Mist, Bloom, Time, Space, Light, the Dash Cut and Flight, a few at a time.

Mood: a bit creepy, through the place itself (creeping mist, bare trees, ravens, an old idol, one lit window, eyes in the wood), never through gore or jump scares.

What the powers need from the world, kept in mind from now on:

- one shared map of the ground's state (wet, frozen, burnt, frost, cut height, dug height) that every power writes and every surface reads
- a way back in time for that map and for loose pieces (rewind)
- the height map can be changed while playing (craters, cuts, floods), and baked light near a change is refreshed
- trees and houses that come apart along real joints, and a capped pool of loose pieces

## Limits

The only limit is the phone itself: 30 frames a second, still steady after 15 minutes. Measured on it (docs/phone-tests/stage1.txt): the graphics chip drops to about half its speed after 20 to 30 seconds and stays there, so everything is planned for the warm chip. A governor trades picture size and detail distance to hold the 30.

## Measured from the paintings

| | Darkest 2% | Darkest 10% | Middle | Brightest 10% | Brightest 2% | Colour strength |
|---|---|---|---|---|---|---|
| All eleven paintings | .24 | .37 | .66 | .83 | .87 | .04 |
| The overlook painting | .27 | .39 | .65 | .82 | .88 | .05 |
| Stage 2 view | .25 | .36 | .65 | .86 | .92 | .06 |

Darks end in plum `#615763`, half tones in lavender grey `#8d8793`, lights in soft cream `#d3cdc8`. The season is the first heavy snow of late autumn: snow on the ground, roofs and limbs as in the paintings, frosted bare crowns, and a few russet leaves still falling.

## Speed test

Six minutes: the chip is warmed up first, then each row is measured flat out (frames sent back to back, so the chip never rests): the view as shown, four picture sizes, three detail distances, and the view without one part at a time. Five steady minutes at 30 frames a second follow, with the governor free to trade picture size and detail. The view is about 1,370,000 triangles in 154 draw calls.

Developer switches in the address: `?webgl` (fallback), `?scale=.6&lod=1` (fixed picture size and detail), `?walk` (move about), `?quick=60&warm=1&min=.2` (short run on a slow computer).
