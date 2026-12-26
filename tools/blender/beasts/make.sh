#!/bin/bash
# The stag, the hind and the rat, from the scans in assets/raw/beasts to assets/work/beasts (then: node tools/pack.mjs beast7 beast8 beast9, and copy game.json/.bin to public/assets/beasts).
# BL: a python with bpy, numpy, scipy, PIL. PY: a python with numpy, scipy, numba, PIL.
#   1 the table ornament as a mesh   2 its plane of symmetry, upright   3 base and pins off   4 the better half twice   5 bones' reach (heat)
#   6 stood up from the ornament's leap   7 hooves on the ground   8 fewer triangles, UV pieces   9 the coat, painted hair by hair   game: weights, detail levels, eyes
set -e; cd "$(dirname "$0")"; BL=${BL:-python3}; PY=${PY:-python3}
$BL 1_find.py; $PY 2_turn.py; $BL 3_clean.py; $BL 4_halves.py; $BL 5_heat.py whole.npz table_pose.py w1.npz; $PY 6_stand.py; $BL 7_hooves.py; $BL 8_unwrap.py; $BL rat.py
$PY 9_coat.py stag & $PY 9_coat.py hind & wait; $BL game.py
