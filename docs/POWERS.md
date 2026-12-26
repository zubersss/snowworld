# The powers

The owner's brief for the powers, kept word for word. It replaces the earlier list of powers in the plan.
The owner later dropped the powers numbered 13 to 23 (the other sword strikes and the combat spells) and kept flight, so what is below is what gets built.
Later still the game became a survival run (see [GAME.md](GAME.md)) and nothing may carry him over the danger. That takes out, or cuts down:

- **Flight (24)**: out.
- **Space (10)**: no teleport and no folding the land. Stretching the land stays, and becomes the way to keep something from reaching him.
- **Dash Cut (12)**: a lunge of a few metres that cuts what is in front of him, not a crossing of 500 m.
- Every cast makes noise, and noise brings the dead. The bigger the cast, the louder.

## How they fit this game

| | |
|---|---|
| Fit as they are | Wind, Water, Ice, Storm, Mist, Gravity |
| Fit with a change | Fire (there is no sand here, and wet snow burns badly: it melts, dries, then burns), Bloom (grows back trees and heals, but does not wake the dead or the lost), Time (kept short and dear, or it undoes the danger), Light (a small sun is the one thing the dead shy from, so it must be costly), Space (stretching only), Dash Cut (a few metres) |
| Out | Flight, teleport, folded land |
| What the world still lacks | loose things to throw, trees and houses that break, ground that can be burnt, frozen or dug, animals, and people |

How to cast, for all of them (the owner's later wish: up to three buttons per power, easy to use):

- The right thumb only looks. Three buttons lie under it, and it may keep looking while it holds one.
- **The big button** strikes at once, where he looks. Held, it keeps on: more frost, more bolts, a longer pour.
- **The second** gathers while it is held (the ring round the button fills) and sends when let go.
- **The third** works all round him, for when they are close.
- The round button above them opens the twelve powers and the size. Its line shows how much strength he has left.
- One of the dead near the middle of the view draws the aim to itself. A howl or a blow breaks off what he was gathering.
- When one of the dead holds him: sweep the thumb or press the first two buttons to struggle; the third throws it off if he has the strength.
- With a keyboard: 1 2 3, and Q E to change the power.

| | Big button | Second | Third |
|---|---|---|---|
| Wind | Gust; held, a stream that grows to a storm wind | Whirlwind; let go, it walks where he looks for 12 s | Burst: throws everything round him back |
| Fire | Flame; held, a lasting jet of fire | Fireball | Ring of fire |
| Water | Pour: a falling column that fills hollows | Wave | Rain, up to a cloudburst |
| Ice | Frost: they stiffen, then stand frozen; blows shatter them | Ice ridge that runs along the ground and stays as a wall | Freeze: everything round him, the river too |
| Storm | Lightning on the tallest thing or on one of them; held, stroke on stroke | Thundercloud that rains, strikes and lives on | Ball lightning that stuns whoever comes near |
| Mist | Fog that hides him | Mist figure: they go for it instead of him | Veil: they lose him |
| Gravity | Slam; held, crushing weight | Throw: gathers stones and branches into one mass and throws it | Weightless ground; held long, a black hole |
| Bloom | Roots that hold them | Thicket: a hedge that shuts a way | Healing: his wounds, burnt trees and grass |
| Time | Stop: everything stands but him | Rewind: them, fires, broken and thrown things, and him | Slow, all round him |
| Space | Long ground: ground that takes long to cross | Push away | Ring: no way in for a while |
| Light | Sunbeam that burns them | Small sun | Round of day in the night (or of night in the day) |
| Dash Cut | Dash of up to 7 m that cuts what is in the way | Long cut that flies ahead | Whirl cut |

How they meet, because they change the same world: wind fans fire and drives mist and clouds; a whirlwind over fire becomes a pillar of fire; rain and water put fire out in steam, fill pits and wet the dead, and the wet freeze sooner; ice bears him over the river until fire, a sun or a heavy blow breaks it; lightning lights what is dry and runs on through the wet; thickets burn; stopped or slowed ground holds waves, fires, stones and the dead alike; the black hole pulls in fire, suns, waves and whirlwinds.

**Tiredness**: casting without a pause makes each cast weaker, down to under half its size; about eight quiet seconds bring all of it back. Stopping time costs the most. Without it nothing here would be dangerous.

---

Add the powers below to my game. First look at the game as it is (engine, camera,
controls, world size, enemies, art style) and fit the powers to it. Build them
your own way. Distances are from a large open world, so scale them to this one.

MAIN RULES
- Powers act on the world itself, not just on enemies. Grass, trees, water, snow,
  sand, fire, clouds, buildings, animals and people should all react.
- Powers combine because they change the same world, not through scripted combos.
- Every power has a size slider and gets stronger while held. Show a ring on the
  ground for the size and a meter for the charge.
- The player can walk, run, jump and fly while casting.
- Three basic casts: TAP (quick), HOLD (builds up), SLIDE (sent the way I drag).
  Some powers add: HOLD THEN SLIDE (throw what I built), DOUBLE TAP AND HOLD
  (second ability), SMALLEST SIZE AND HOLD (special form).
- Things have weight: they speed up, curve, fall, bounce and settle. Nothing
  snaps, pops or stops dead.

ELEMENTS
1. WIND. Tap: a gust runs across the area. Hold: a whirlwind. Slide: a stream
   that builds to a storm wind. Hold then slide: a tornado walks off, steered
   while I hold, for about 12 seconds; it is a waterspout over water and a fire
   whirl over fire. Size: 4 m to the whole map.
2. FIRE. Tap: a flash of flame. Hold: growing heat that burns, melts, boils and
   turns sand to glass. Slide: fire driven that way. Hold then slide: a fireball
   that arcs and bursts. Double tap and hold: puts out all fire in the area.
   Fire spreads by itself through dry plants and with the wind. Up to 50 m.
3. WATER. Tap: a burst. Hold: pours down, fills hollows and flows downhill.
   Slide: a surge or flood wave. Very large sizes become rain, up to a cloudburst.
4. GRAVITY. Tap: a slam. Hold: gathers everything loose into a floating mass,
   pulling harder the longer I hold, then drops it with a shockwave. Slide up:
   lift. Slide down: crush. Hold then slide: throw the mass. Smallest size and
   hold: a black hole I can lead, which swallows things and leaves a deep pit.
   Double tap and hold: a gravity field for 30 seconds (weightless, light, heavy
   or crushing), up to three at once. Aimed at clouds: squeezes them into a giant
   water ball I can throw as a flood or release back into clouds.
5. ICE. Tap: an ice burst. Hold: ice spreads outward and freezes water. Slide:
   raises a wall of ice. Large sizes bring frost and snowfall.
6. STORM. Tap: one lightning bolt that hits the tallest thing nearby. At the
   smallest size it is one giant bolt with a huge shockwave; at about 100 m it is
   a volley of 24 branching bolts. Hold: builds a storm with dark clouds, rain,
   gusts and lightning that lives on for 1 to 2 minutes. Slide: bolts strike one
   after another that way. Double tap and hold: ball lightning that floats and
   stuns everyone near it but never kills.
7. MIST. Tap: a puff. Hold: fog settles over the area. Slide: a fog bank drifts
   that way. It pools in low ground, hides things and damps small fires.
8. BLOOM. Tap: a burst of growth. Hold: grass, flowers and burnt trees grow back,
   spreading outward. Hold then slide: a front of grass 4 m tall. Smallest size
   and hold on trees: they grow to three times their size. Double tap and hold:
   revives fallen people and animals and repairs houses. It also heals me.
9. TIME. Tap: time stops there for 3 seconds. Hold: slow motion in the area.
   Slide away: fast forward, faster the longer I hold. Slide toward me: rewind
   the area to how it was, undoing fire, floods, cuts and damage.
10. SPACE. Tap: teleport to where I aim (up to 150 m). Hold: fold the land so a
   faraway place comes close and I can walk there in a few steps. Slide toward
   me: stretch the land so crossing it takes much longer.
11. LIGHT. Tap: place a small floating sun that lights its surroundings and casts
   shadows. Hold: brighter and wider. Flick: send it gliding. A second mode turns
   one area to day or night.

SWORD
12. DASH CUT. I aim up to 500 m away and cross in a blur, slicing everything on
   the way. A short moment later the sheath clicks and it all falls apart.

FLIGHT
24. One button takes off. I fly where the camera looks, faster the higher I am.
   Pressing it again gives fast flight, 6 times quicker. A third press lands.

HOW THEY MEET
- Wind fans big fires, blows out small ones, clears mist and pushes clouds.
- Water puts out fire with steam. Lightning spreads through water.
- Ice freezes water and mist. Fire melts ice and boils water.
- Gravity and the black hole pull in loose objects, water, mist and lightning.
- Rain feeds a storm. Strong heat or a gravity slam weakens it.
- Slow, stopped or rewound time affects the other powers inside the area too.
- People and animals react: they run, get knocked over, are stunned, and get up.

LOOK, SOUND AND SPEED
- Each power needs its own shape, colour, casting pose and sound, readable at a
  glance. Large impacts shake the camera and light up the surroundings.
- Leave marks: scorched ground, craters, puddles, ice, cut trees, rubble.
- Limit how many effects and loose pieces exist at once so the frame rate stays
  steady, and share one effects system instead of building one per power.

HOW TO WORK
1. Tell me in plain words which powers fit this game as they are, which need
   changing, and what the world is missing (for example water or loose objects).
2. Build the shared parts first: aiming, size, charge, the three casts, and how
   the world reacts.
3. Then add Wind, Fire, Water and Gravity, and test them together.
4. Add the rest a few at a time. After each group, play it, check the frame rate
   and fix problems before going on.
5. Do not break what already works in the game. Use only original art and sound.
