# Plan

One small place first: a 250 x 250 m valley with a river, a hamlet of 5 houses, one hero tree and one cliff. Nothing else until it is approved. Work stops after every stage for an OK.

1. Empty scene and speed test on the phone (done, approved)
2. **One still view that matches a painting** (this stage)
3. The magus walking, running and casting in that view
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
| Paintings | .27 | .40 | .65 | .82 | .87 | .05 |
| Stage 1 view | .29 | .43 | .65 | .85 | .87 | .08 |

Darks end in plum `#615763`, half tones in lavender grey `#8d8793`, lights in soft cream `#d3cdc8`. The valley keeps a little more colour than the paintings because it is late autumn, not snow.

## Speed test

"Flat out" sends frames back to back so the graphics chip never rests, and divides time by frames. Each load is added on its own, then all together at four picture sizes. "Steady" then runs everything at 30 frames a second for 15 minutes, adjusts the picture size to the load, and measures flat out once a minute to show how heat slows the chip. The full mix is 914,000 triangles in 152 draw calls.

Developer switches in the address: `?webgl` (fallback), `?quick=60&cut=.03&min=.4` (short run on a slow computer), `?only=Grass,River`, `?eye=x,y,z&at=x,y,z`.
