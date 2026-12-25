# Assets and where they come from

| What | Source | Licence |
|---|---|---|
| Valley shape, 352 x 352 m plus 3.2 km of distance | USGS 3DEP 1 m laser scan, Kickapoo River, Wisconsin | Public domain |
| Forest floor, dry grass, river pebbles, cliff (`leaves_forest_ground`, `withered_grass`, `ganges_river_pebbles`, `cliff_side`) | Poly Haven | CC0 |
| Dusk sky (`qwantani_dusk_2_puresky`), cloud pattern (`rocky_ridge_puresky`) | Poly Haven | CC0 |
| Boulder, tree, grass (`boulder_01`, `jacaranda_tree`, `grass_medium_02`), used only as test loads | Poly Haven | CC0 |

`tools/assets.json` is the list. To rebuild everything:

```
npm install
node tools/fetch.mjs                     # raw downloads, kept out of git
python tools/land.py                     # laser scan -> height map, river, ground masks
python tools/blender/land.py             # needs `pip install bpy`
python tools/blender/models.py boulder   # then tree, grass: 4 detail levels each
python tools/sky.py qwantani_dusk_2_puresky rocky_ridge_puresky
node tools/pack.mjs                      # KTX2 textures, compressed meshes
npm run build                            # also writes text copies for hosts that refuse binary files
```

Python needs `numpy scipy pillow rasterio`.
