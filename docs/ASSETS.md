# Assets and where they come from

Everything is public domain or CC0, except the motion capture, which is free to use with a credit. `tools/assets.json` is the list, `tools/fetch.mjs` downloads it into `assets/raw` (kept out of git).

| What | Source | Licence |
|---|---|---|
| The valley, 352 x 352 m plus its near hills | USGS 3DEP 1 m laser scan, Kickapoo River, Wisconsin | Public domain |
| The hills beyond, to 14 km | USGS 3DEP 1/3 arc-second survey, tile n43w075, New York; turned and scaled so its ridges stand like the painted ones | Public domain |
| Grain of the house walls and roofs up close (`weathered_brown_planks`, `thatch_roof_angled`) | Poly Haven textures | CC0 |
| Ground: fresh snow, thin snow, trodden snow, fallen leaves, river pebbles, cliff rock | Poly Haven textures | CC0 |
| The sword (`antique_estoc`), converted by `tools/blade.py` | Poly Haven | CC0 |
| Evening sky whose streaks fan out from the sun (`scythian_tombs_puresky`), night sky (`qwantani_dusk_2_puresky`), cloud pattern (`rocky_ridge_puresky`) | Poly Haven | CC0 |
| Hero oak, oaks, ashes, maples (`island_tree_01/02`, `tree_small_02`, `jacaranda_tree` skeletons), spruces (`fir_tree_01`), ferns, shrubs, grasses, stones, stumps, roots, branches | Poly Haven models | CC0 |
| Single leaves for the litter | ambientCG leaf sets | CC0 |
| Frosted branch ends for the crowns: the scanned trees' own twigs, photographed in Blender (`tools/blender/lace.py`) | made from the Poly Haven models above | CC0 |
| Thatched farmhouse (Kraków Bronowice cottage), shingled granary (highlander's cottage clock), the Zbruch idol | Virtual Museums of Malopolska scans, through the Objaverse collection | CC0 |
| The magus's body: MakeHuman base mesh, its age, build and face targets, skeleton and skin weights, from the MPFB extension 2.0.18 | extensions.blender.org | CC0 (the data; the extension's code is not used) |
| The bodies of the dead: the same base mesh with its age, build and face targets (`tools/blender/dead_body.py`), clothes and wounds made in Blender | extensions.blender.org | CC0 |
| Birds: raven (as raven, crow and rook), owl, starling, dipper, buzzard; a bunting | Virtual Museums of Malopolska scans and one by disc3d, through the Objaverse collection | CC0 |
| Stag and hind: the body of a silver table ornament, stood up, cleaned and given a coat painted hair by hair (`tools/blender/beasts/`) | "Stag Table Ornament", The Hunt Museum, through the Objaverse collection | CC0 |
| Rat (`street_rat`) | Poly Haven model | CC0 |
| Voices of the animals: ravens and crows (66763, 67356, 182090, 346318, 387543, 389609), wings (240476, 330964, 330965, 392404, 409779), small birds (342160, 342161, 342163, 342164, 369546), owls (203520, 398734, 415153), rats (143125, 143250), deer (263487, 400702), cut by `tools/sound/animals.py` | FSD50K, clips that carry a CC0 licence | CC0 |
| Boots in snow (FSD50K clips 187381, 231852, 262699, 379212, 422630), fire (418274, 410404, 186924, 155660) | FSD50K, clips that carry a CC0 licence | CC0 |
| Lanterns, the fire pit | put together in Blender from Poly Haven models and textures | CC0 |
| Every other sound | made from nothing by `tools/sound/make.py` | our own |
| Cloth and leather: `caban`, `poly_wool_herringbone`, `rough_linen`, `brown_leather` | Poly Haven textures | CC0 |
| Walking, running, turning, gestures, falls, swimming, and all the dead do | CMU Graphics Lab motion capture database, glTF copies from `codepawl/cmu-mocap-glb` | Free for all uses; credit below |

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## Rebuilding

```
npm install
pip install numpy scipy pillow rasterio bpy numba      # and ffmpeg with opus
node tools/fetch.mjs
python tools/hills.py                    # the hills beyond the valley, turned into place
python tools/land.py                     # laser scan -> height map, river, footpath, close ground
python tools/blender/firs.py sheet       # the scanned fir's boughs, photographed
python tools/blender/firs.py trees
python tools/blender/lace.py             # the bare trees' branch ends, photographed with frost on them
python tools/blender/trees.py <kind>     # hero, oak, ash, maple: snow on every limb, frosted branch ends
python tools/blender/plants.py <kind>    # grass, fern, bush, stones, deadwood, litter; snow is let fall on the stones
python tools/blender/houses.py
python tools/blender/relics.py           # the idol
python tools/blender/birds.py            # the birds: scan -> body, wings that fold, feathers, 4 detail levels
python tools/perches.py                  # where birds can sit: limbs, roofs, fences, stones (after layout.py)
bash tools/blender/beasts/make.sh        # the stag, the hind and the rat
python tools/blender/firs.py sheet       # the scanned fir's boughs with snow let fall on them; then `relief`, `develop`, `trees`
python tools/blender/pictures.py         # far-away pictures of trees and groves
python tools/layout.py                   # where every plant and stone stands (tools/scene.json holds what is placed by hand)
python tools/river.py                    # frees the river's bed, sets its stones and works out how it flows (once, after layout.py)
python tools/horizon.py                  # the woods on every hillside round the valley (after river.py)
python tools/drifts.py drift             # the relief the wind leaves in the snow; `drifts.py ways` leads the roads and footpaths of tools/scene.json
python tools/ground.py                   # which ground lies where, colours of the hills
python tools/tracks.py                   # the boot prints on the path
python tools/blender/land.py             # light land meshes
python tools/sky.py sunset
python tools/blender/bake.py sunset near # then ground, air, sun: about 12 minutes in all on 4 cores
python tools/light.py sunset             # the same four steps with `night` give the moonlit night
python tools/motion/skeleton.py          # his bones
python tools/motion/build.py             # the motion capture put on them, one file the game searches while playing
python tools/blender/magus.py drape <gown|sleeve_l|sleeve_r|coat|mantle|hood .6>   # his clothes, cut and let fall layer over layer
python tools/blender/magus_build.py cloth && python tools/blender/magus_build.py body && node tools/pack.mjs magus && python tools/blender/magus_build.py write
python tools/blender/dead_body.py         # the four bodies of the dead and their bones
python tools/motion/acts.py dead          # their movements; then `acts.py magus` for his falls, his struggles and his swimming
python tools/blender/dead.py drape <legs|tunic|sleeves|shawl|hood|scarf|dress>   # their clothes, let fall on them
python tools/blender/dead_build.py <walker|husk|wraith|runner>
python tools/sound/make.py                # every sound
node tools/pack.mjs --list | xargs -P4 -n1 node tools/pack.mjs
npm run build                            # then `npm run textcopies` only for hosts that refuse binary files
```

`tools/film.py` holds the film curve used by the game, forwards and backwards, so sky colours can be given as they should look on screen.
