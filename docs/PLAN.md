# Plan

One small place first: a 250 x 250 m valley with a river, a hamlet of 5 houses, one hero tree and one cliff. Nothing else until it is approved. Work stops after every stage for an OK.

1. **Empty scene and speed test on the phone** (this stage)
2. One still view that matches a painting
3. The magus walking, running and casting in that view
4. Wind and water, finished to the last detail
5. Villagers and animals
6. The other powers, one at a time

## Limits, checked on the phone at every stage

- 30 frames a second, still steady after 15 minutes
- graphics up to 24 ms and game logic up to 8 ms per frame
- up to 1 million triangles and 200 draw calls per frame
- KTX2 textures, download under 150 MB

## Measured from the paintings

| | Darkest 2% | Darkest 10% | Middle | Brightest 10% | Brightest 2% | Colour strength |
|---|---|---|---|---|---|---|
| Paintings | .27 | .40 | .65 | .82 | .87 | .05 |
| Stage 1 view | .29 | .43 | .65 | .85 | .87 | .08 |

Darks end in plum `#615763`, half tones in lavender grey `#8d8793`, lights in soft cream `#d3cdc8`. The valley keeps a little more colour than the paintings because it is late autumn, not snow.

## Speed test

"Flat out" sends frames back to back so the graphics chip never rests, and divides time by frames. Each load is added on its own, then all together at four picture sizes. "Steady" then runs everything at 30 frames a second for 15 minutes, adjusts the picture size to the load, and measures flat out once a minute to show how heat slows the chip. The full mix is 914,000 triangles in 152 draw calls.

Developer switches in the address: `?webgl` (fallback), `?quick=60&cut=.03&min=.4` (short run on a slow computer), `?only=Grass,River`, `?eye=x,y,z&at=x,y,z`.
