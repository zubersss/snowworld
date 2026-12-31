# The game

The owner's words, kept as they were written:

> were not changing the direction of the game too much but its going to have zombies that are all over rather world creepy looking zombies that are hidden in the snow that popup or walk from the woods in the dark of the mist the game will still have towns and villagers but now those towns will be the last bastion of a cursed world where the people struggle to survive against the zombies i actually want the villagers actively defending themselves from the zombies with barscades and makeshift guns and tools there should always be a zombie relatively close to the player since this is a world taken over by zombies but not filled to the brim with them the louder you are the more likely they are too appear and they can come from anywhere from the woods the water or digging up from the ground they look wispy and ghoulish almost darkly figures you can't even see in the mist make them ground and tackle and all kinds of different attacks and make them kill the player as well once the player dies he respwans and so does the world its pretty much a one run survival exploration game where you have powers and you try to help the last cities of human in this gloomy winter wooded cities where no human should even be and there is no winning the game tbh just surviving the longest you can make it like the resident evil movie actually the one that just came out that should be the plot your going somewhere to deliver medication thats supposed to stop all of this the powers for fast travel or flight should not be allowed and make it kind of difficult

## What that means here

**The run.** The magus carries a case of medicine through a cursed winter that has swallowed the woods, towards people who may be able to use it. One life. When he dies, the run is over: he starts again and the world starts again with him. There is no winning. What counts is how long he lasted, how far he carried the case and how many people were still alive behind him. The premise is a courier alone in the snow with something that matters in his bag; the story, places, names, creatures and pictures are our own, nothing is taken from any film or game.

**The dead.** Thin, dark, solid. In mist they are a shape first and a body second. One is always somewhere near, seldom many. They come

- out of the snow: a drift that was not there before, then hands
- out of the woods: standing still between trunks, closer each time he looks back
- out of the water: under the ice shelf, up the bank
- out of the ground: earth pushed up through the snow

They grab, tackle and pin him, drag him by the leg, drop from a crouch, circle, and some only stand and call the others.

**Noise.** Everything he does is heard: walking a little, running more, a cast a lot, a held cast most of all. Noise travels, fades with distance and is swallowed by wind, falling water and deep snow. The louder he is, the likelier and the nearer they come. The hum of a storm covers his steps; it covers theirs too.

**The people.** The towns are the last places holding out: barricades of carts, doors and logs, watch fires, bells, and home-made guns, axes, forks and torches. They fight on their own whether he is there or not, get tired, run out of powder, and can be lost. Helping them is the reason to stop on the road.

**Hard.** Powers are strong and loud. He can be killed in seconds by standing still in the wrong place. Nothing on the screen explains it: breath, posture, vignette and sound tell him how he is.

**Not allowed.** Anything that carries him over the danger: flight, teleporting, folding the land, and the 500 m dash. See POWERS.md for what remains of those.

## How it changes the plan

**Day belongs to the people, night to the dead.** By day the villagers are out: mending barricades, carrying wood, getting ready. The dead sleep in dark places then, because the sun burns them; by day they are hardly heard, unless he comes close to one or walks into the dark they lie in. At night the dead are out, and whoever is outside is defending the place or being killed. (The dead already keep to this; the villagers come in a later stage.)

The place stays the same small valley until it is approved. The mood goes from a bit creepy to properly gloomy: the dusk of the paintings with a mist that rolls in and out on the wind, thick enough to hide a man at thirty steps.

## How the dead look from afar

From the owner's picture (a snowy wood under a veiled moon; kept out of this repository like the other paintings). Two kinds are in it, and the game has many of both:

- **The walker**: hunched forward from the hips, hooded, wrapped in torn cloth to the knee, arms hanging wide and too long, fingers like claws, feet apart in the snow. One solid dark shape on the pale path; pale spots for eyes and mouth only when he is near.
- **The wraith**: thin, upright, head bowed, long hair and a torn shift. It began as something half see-through that floated; since stage 6 it is a solid frozen body that walks like the others.

Both are only a little darker than the mist behind them. They stand between trunks, never in the open.

The light of that picture is the light of the night: a low moon behind bare branches, blue-grey mist that hides the wood after forty steps, black trunks with cold edges, snow the brightest thing in the picture. A run starts in the dusk of the overlook and goes into this night.

Two more were added at the owner's wish, both bare, neither with any sex to it: **the husk**, dried onto its bones, who lies under the snow and in the river; and **the runner**, whole and quick, who stands as if forgotten until he hears something and then sprints.

## The dead, second version (done in stage 6)

The owner's words. All of it is in the game now: every body is solid, most are plain grey frozen people, they hear far better than they see, most are slow, the whole bare ones run, and many are found asleep, hunched or waiting:

> Get rid of the opaque of the wraith like one these are all physical monsters and your over detailing the monsters sometimes just a gray frozen body looks scary lean more towards realstic zombies like the refernce photos and the naked ones and the skinny ones you can keep them all just make them look more real and mlre like the refernce scary things in the dark in the mist vibes walking towards you they detect you based on noise and sight but mostly noise and most of them should be kinda slow not slow but kinda besides the fit not withered ones which should be able to run and make sure that some are just sleeping before u get to them or waiting or hunching rare ones dig out of the ground but most just lurk in the mists or shadows

## Version 1.0 for the App Store (December 31, 2026)

The owner's words lead: "prioritize survival gameplay, zombie intelligence and performance before integrating monetization. The biggest selling point should be how incredible it feels to fight a zombie apocalypse with godlike magical powers."

**One aim: survive as long as possible.** Every fall ends in a page with the time, the dead defeated, the nights, the record and what killed him.

**Who comes, and when** (`src/dead/director.js`). No waves and no clock. The valley feels how hard he is pressed; while he has it easy, something is owed. Then it looks at where he stands and picks one of ten: sleepers in a wood, a march that has not seen him, a treeline, graves, the drowned, watchers in the mist, a pack of runners, crawlers, the giant with ice for bark, and a tide from all sides. Afterwards it lets go for a while.

**How they think** (`src/dead/horde.js`, `paths.js`). They hear better than they see, go to where the sound was, search round the last place they saw him, pass the word on, and share out the sides so that they surround him. One map of the way serves them all, worked out a little in every picture. Up to 34 bodies; those far away think and move less often, and a hot or slow phone gets fewer.

**Safety** (`src/rounds.js`). Four houses wait for medicine. A lit door holds the dead back until its lamps burn down.

**Falling** (`src/main.js`). Once in a run he may stand up again: after one ad watched to its end, or at once with Premium. He stands with 60 % health, a ring of force throws the crowd back, and nothing touches him for five seconds. The hour, the crowd and the danger stay as they were. The second fall ends the run.

**What stays** (`src/app`). Records for each of four ways to begin, twenty deeds, nine robes and six colors of magic, three of each only with Premium. None of it makes him stronger.
