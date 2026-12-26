# Plan

One small place first: a 250 x 250 m valley with a river, a hamlet of 5 houses, one hero tree and one cliff. Nothing else until it is approved. Work stops after every stage for an OK.

1. Empty scene and speed test on the phone (done, approved)
2. One still view that matches a painting (done)
3. The magus walking, running and casting in that view (done)
4. Wind and water, finished to the last detail, with the mist that comes and goes on the wind (done)
5. **The dead**: the ways they come and the ways they attack; noise; his wounds, his death and the new run; swimming; new sounds (this stage, waiting for the owner to play it)
6. The people of the hamlet, holding out: barricades, home-made guns, tools, watch fires
7. The other powers, a few at a time
8. The road: more of the world, more towns, the medicine

What the game is about is in [GAME.md](GAME.md).

The powers follow [POWERS.md](POWERS.md), the owner's full list and rules. Stage 4 builds its shared parts (aiming, size ring, charge meter, the three casts, one effects system, how the world reacts) together with Wind and Water. Fire and Gravity come first in stage 7, then Ice, Storm, Mist, Bloom, Time, Space, Light and the Dash Cut, a few at a time.

Mood: gloomy and creepy, through the place first (creeping mist, bare trees, ravens, an old idol, one lit window, eyes in the wood), then through what walks in it.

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

## How he works (stage 3)

- **Movement**: 111 motion-capture clips (13,587 frames) are searched while playing for the frame that best carries on from his pose towards where the thumb points (motion matching); feet are planted by two-bone legs, sliding stays under 2 mm a frame.
- **Clothes**: gown, coat, sleeves, mantle, hood and beard are nets of cloth points solved on the processor (about 2 ms here), drawn as smooth surfaces with the folds Blender's cloth solver left on them.
- **Casting**: the arm is thrown by hand over the captured gesture so that the air moves within a tenth of a second. A blast bends branches, grass, flakes and leaves, combs the snow, raises powder and ripples the picture.
- **Marks**: boots, hem and blasts are drawn into one map of the snow around him that the ground reads. It is the first piece of the shared ground map the powers need.
- **Camera**: springs, never through trunks, stones, houses or ground; branches between it and him fade; the eye gets used to the shade of the woods.

## The living valley (stage 4)

- **River**: `tools/river.py` frees the bed under the overlook and solves how water runs round every bend and stone; the game carries its ripples along that flow, breaks it white at stones and rapids, and freezes the slack edges. A small second picture, taken from below the surface, is what it mirrors (only when he is near it).
- **Live water**: 51 m around him, 256 x 256 cells that each hold a depth and pass water to their lower neighbours (`src/world/flood.js`). Wading, bursts, floods, puddles and the waterspout are all this one thing. It sleeps when nothing stirs it. It stays steady while 9.8 x depth x dt2 / dx2 + 2 x smoothing is under a half.
- **Wind**: one field for everything (`src/world/weather.js`): gust fronts 150 m long cross the valley, about six a minute at any one place, and branches, grass, flakes, cloth, mist, water and sound read the same front. Snow is blown off the crowns and runs along the ground while a gust passes.
- **Mist**: marched through the air at a quarter of the picture's size and kept as four depths, so edges stay sharp. It breathes over minutes, lies thickest low and near the river, is carried by the wind and torn by blasts. At its thickest a figure is gone at thirty steps.
- **Hours**: a run starts at the last light, the sun is gone after about two minutes, and after four the night stands under a veiled moon. Two complete light bakes are mixed into one set of pictures, so nothing else has to know the time (`src/world/hours.js`).
- **Powers**: shared parts in `src/powers`: where a cast lands, how wide it is, the ring that shows both and fills while he gathers, one set of effects, and how loud he is. Wind and Water use them.

The night against the owner's night picture:

| | Darkest 2% | Darkest 10% | Middle | Brightest 10% | Brightest 2% | Colour strength |
|---|---|---|---|---|---|---|
| The night picture | .03 | .07 | .24 | .60 | .75 | .07 |
| In the wood | .06 | .08 | .19 | .40 | .48 | .11 |
| At the river | .06 | .07 | .18 | .63 | .67 | .08 |
| Coming to the hamlet | .06 | .13 | .34 | .61 | .70 | .10 |

## The dead (stage 5)

- **Bodies**: four kinds from the MakeHuman base mesh (`tools/blender/dead_body.py`), clothed and torn in Blender (`dead.py`, `dead_build.py`), four detail levels each. Up to 14 at once; all of them are drawn from one small picture of bones, one draw call per kind and level.
- **Movement**: 29 whole motion-capture clips (`tools/motion/acts.py`). Every change of clip melts into the next, feet are planted, head and hands are led to him (`src/dead/poser.js`).
- **What they do**: `src/dead/horde.js`. One is always within about 36 m, never more than ten up at once. They stand behind trunks, lie under the snow, wait in the river, form in the mist. They go to where a noise was, not to where he is. Two attack at a time (three when he has been loud), the rest circle.
- **Attacks**: claws from either side, both arms down, a grab he must break out of, a leap that throws him on his back with the body beside him, a hand round the ankle out of the snow, and the wraith's howl, which robs him of speed and wakes the others.
- **Powers against them**: a gust makes them reel or throws them, trees and walls hurt; the whirlwind lifts them; waves, bursts and the falling water knock them down and soak them. Casting without rest tires him and each cast is weaker.
- **His fate**: `src/dead/fate.js`. No numbers on the screen: colour drains, heart and breath are heard, he slows. He heals a little after seven quiet seconds, less each time. On death the longest run is kept on the phone and the world begins again.
- **Day and night go round**: 4 minutes to nightfall, 8 of night, 2.5 of dawn, 3.5 of day. More of them each night.
- **Swimming**: from chest depth he swims, slower against the current; cold water takes his strength after 14 seconds.
- **Sound**: all made by `tools/sound/make.py` from noise, resonances and throats; nothing recorded, nothing borrowed. Night and day have their own beds and far-off events. The nearer they are, the lower the tone under everything; now and then it all falls silent. Steps, wading, swimming, heart and breath each have their own takes. They were checked by measurement, not by ear.

## Night light, speed and three more powers (stage 6)

- **Night light**: lanterns, fires and lit windows are real lights with their own shadows and their own glow in the mist (`src/world/lamps.js`); a moon in the branches, moonlit shafts, soft dark in corners and under things (`src/film.js`), snow that glints, and a film curve with deeper blacks.
- **Speed**: everything standing still is drawn from one list of orders, written afresh only when the number of copies of something changes (`src/world/bundle.js`), so the processor does very little for it; half the passes for the glow; triangles are given out from one budget by how large a thing is on the screen. Only what the phone manages limits the picture now: the governor (`src/governor.js`) goes up to the phone's full 1080 lines as long as it holds 30 frames.
- **Fire, Gravity, Light** (`src/powers/fire.js`, `gravity.js`, `suns.js`) and how all five meet (`meet.js`): see POWERS.md.
- **A world that keeps marks**: a layer over the valley holds what is melted, wet, burnt, frozen or dug (`src/world/change.js`). The ground is really lower in a pit, water stands in it, grass sinks in, stones roll in. Fire lives on the same layer: things have to dry before they burn, and it spreads with the wind (`blaze.js`). Up to 150 loose stones, branches and clods have weight (`loose.js`).
- **The dead**: see GAME.md. They answer every power: thrown, lifted, crushed, burnt, swallowed; a small sun keeps them off and burns those who stay.
- **Sound**: boots in dry snow and fire come from public-domain recordings, everything else is still made by `tools/sound/make.py`. Three quarters as many voices of the dead at night as there used to be by day, almost none by day.
- **No first-time stutter**: everything the powers can show is drawn once behind the loading screen.

## All twelve powers, three buttons each (stage 7)

- **Buttons** (`src/powers/pad.js`): see the table in POWERS.md. The right thumb never casts by accident any more.
- **New powers**: `ice.js`, `storm.js`, `mist.js`, `bloom.js`, `time.js`, `space.js`, `cut.js`; what they share (ice points, wood, bright lines, clouds, rain, seeds) is in `kit.js`; places with their own pace or width are in `zones.js`. The first five were made stronger.
- **Two clocks**: the world has its own (`shared.js` `time`), he has the real one. That is how time can stand still around him, sound included.
- **Footsteps**: far quieter (about -39 dB walking), and only a foot that really moved him makes one. Turning, shifting and casting are silent.
- **Picture size**: judged by the chip's own time per picture, so a short hiccup no longer lowers it.

**When the chip stops.** It happened once on the phone (docs/phone-tests/stage6-stop.txt). No indirect draws: many of them in one picture are known to stop this chip's driver. One copy of the game at a time holds the chip. The run and the reason are kept, and the game starts again by itself where he stood.

## A steady, crisp picture (stage 8)

- **What the phone said** (docs/phone-tests/stage7.txt): to hold 30 a second in the heat the picture went down to 390 lines. Nearly half of each frame's 27 ms went into the full-size finishing steps, and each look into a picture there costs .135 ms.
- **Gathering** (`src/film.js`): frames are joined with the way every point really moved (wind, limbs, camera). What can be asked of the small frame is asked there, so the full-size steps make 12 looks per point, not 33. The sharpening happens in the same step. The glow is taken from the finished picture, which stands still.
- **Nothing random in a frame**: shadows, shafts, mist, dark corners and leaf edges use fixed patterns that are averaged away. The worst flicker is about a third of what it was.
- **Lamps**: a small map of the valley says which lights reach which cell, so dark snow asks none.
- **Shadows**: the wide shadow picture is drawn in four parts over four frames, and more seldom.
- **Fewer triangles**: ground far off, casters and the river's mirror use simpler shapes; the number follows the picture's size.
- **Beat** (`src/governor.js`): 30 a second is the floor. With power to spare the picture grows first, then the beat goes to 40 or 60.
- **Data**: what does not change is no longer sent to the chip in every frame (733 KB a frame before, 72 now), and the finishing passes go over in one piece.

## Powers with a hand of their own (stage 9)

- **One idea each**, and everything about a power follows from it: what it does, his gesture, its sign on the ground, its drawing and gauge on the button, its sound. The table is in [POWERS.md](POWERS.md).
- **Second faces** (`src/powers/index.js`): `then` changes a button while something of his stands in the world; `either` puts two on one button, a tap and a hold.
- **Gestures** (`src/magus/moves.js`, `body.js`): every button has a movement with a beginning, a hold and an end, laid over his walk by reaching with both arms. Taps answer at once; the hand catches up.
- **Signs** (`tools/sigils.py`, `src/powers/sigil.js`): twelve drawings laid on the snow. What is gathered lights up stroke by stroke.
- **Strands** (`src/powers/strands.js`): water, bark, wind and streams of leaves or sap that follow any curve, bent on the graphics chip.
- **The sword** (`tools/blade.py`, `src/powers/blade.js`): an old estoc, scanned. It grows out of its grip into his hand.
- **Clean edges**: what stands before a sign or a stroke covers it smoothly, and a cloud beside him is drawn wholly before or wholly behind him.

## The picture (stage 10)

Everything here was judged beside the paintings, from the overlook and from ten other places, by day and by night.

- **Sky** (`tools/sky.py`): a scanned winter evening whose streaks fan out from its glow. The glow is laid where the sun stands; lit cloud takes the paintings' cream and rose, the gaps their pale blue. Opposite the sun lies the blue shadow of the earth.
- **Air** (`src/world/hours.js`): a little haze from fourteen steps on, so trunks fade one behind the other, as they do in every one of the paintings. Under trees some light finds its way in by day (`hollow`): the woods are dim, not black.
- **Film** (`src/film.js`, `tools/film.py`): sunlit snow is drawn apart again, so every drift has a light and a dark side. Both files hold the same curve.
- **Snow** (`tools/drifts.py`): relief laid by the wind at three sizes, from the long backs seen across a field to the crust at his feet. Cart roads and footpaths lead between the houses, the wood and the water.
- **Firs** (`tools/blender/firs.py`): seven boughs of the scanned tree, each photographed from above and from the side with snow let fall on it, hung in a spruce's order and bent to the shape they were scanned in. Hoar lies on the needles round the snow.
- **Bare trees** (`tools/blender/trees.py`): a twig is only shown together with all that hold it up.
- **The horizon** (`tools/horizon.py`): woods on every hillside, not only on those the first painting shows, and on the slope below the overlook, clear of the footpath.
- **Mist** (`src/world/air.js`): the drifting sheets lie low over snow and water and keep clear of the houses, which stand out of them crisp and dark.
- **Houses**: up close the grain of planks and straw is laid over the scan, and snow is blown against the foot of the walls.
- **The magus**: heavy dark green wool with folds, worn at the edges.
- **River**: a green depth and more of the sky.

## The animals (stage 10b)

All of them live by the same code by day and by night (`src/beasts/`), and nothing about them is a loop of film: every wingbeat and step is worked out from what the animal is doing.

- **Birds** (`birds.js`, `birdrig.js`): ravens, crows and rooks in flocks, starlings, buntings, dippers at the river, a buzzard on the wind, owls at night. They sit on limbs, roofs, fences, stones and lamp posts, walk and peck, look about, quarrel, call to each other, lift off, wheel and land. Wings fold, spread and twist by feather groups.
- **Deer** (`wild.js`, `beastrig.js`): a stag with four hinds and a second herd of three. They graze in the open with the muzzle at the snow, lift their heads, scratch, lie down, call. When he comes near one stares, snorts, and all are gone at a gallop. Hooves stay where they are set and leave split prints.
- **Rats**: along the walls of the hamlet, more at night.
- **They answer the world.** Wind tumbles birds and throws deer, gravity lifts them, water sweeps them, fire and lightning put them to flight; thrown ones land on their side, get up and run. The dead frighten them too: a herd that bolts or crows that go up all at once say that something is coming.
- **Eyes** shine at night when they look at him.
- **Cost**: 0.1 ms on the processor for the four-legged ones, 0.12 for the birds; 1 to 6 % of a frame on the chip.

## Play record

While the game is played, one line is kept for every half minute: frames a second, late frames, the size of the picture, and (once in three seconds) the time the chip itself needed, pass by pass (`chip`, `parts`). It shows what holds the picture back on a real phone.

## Speed test

About eight minutes: the chip is warmed up first, then each row is measured flat out (frames sent back to back, so the chip never rests): the view as shown, the magus running and casting, four picture sizes, three detail distances, and the view without one part at a time, night, thick mist, strong wind, the river bank with and without its mirror, the powers (whirlwind, falling water, a great fire, a fire whirl, a gathered mass, a black hole, a small sun), the lit yard at night, and four and ten of the dead around him. Five steady minutes of him running and casting at night with the dead after him, at 30 frames a second, follow (they cannot kill him there), with the governor free to trade picture size and detail. The opening view is about 1,450,000 triangles in 159 draw calls (his nearest level has 87,000 for the clothes).

`#speedtest` at the end of the page's link opens straight on the test.

Developer switches in the address: `?webgl` (fallback), `?time=1` (0 evening, 1 night, held), `?skip` (does not draw everything once while loading), `?scale=.6&lod=1` (fixed picture size and detail), `?quick=60&warm=1&min=.2` (short run on a slow computer).
