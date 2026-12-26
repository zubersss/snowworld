// Everything that lives in the valley besides him: loads the animals, moves them, and hands them to the picture.
import { createHides } from './hides.js';
import { createBirds } from './birds.js';
import { createWild } from './wild.js';
export async function createBeasts(o) {
  const { g, scene, sky, light, skins, play } = o, [perches] = await Promise.all([g.json('assets/beasts/perches.json')]), hides = await createHides(g, scene, sky, light, ['birds', 'game'], [66, 16], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); hides.join(skins.dark);
  const q = { ...o, hides, perches, powers: play.powers, horde: play.horde, solids: play.solids, force: o.loose.force }, birds = createBirds({ ...q, set: 0 }), wild = createWild({ ...q, set: 1 });
  return {
    birds, wild, hides, get tris() { return hides.tris; },
    home(x, z) { birds.home(x, z); wild.home(x, z); }, near(x, z) { birds.near(x, z); wild.near(x, z); }, update(dt, s) { birds.update(dt, s); wild.update(dt, s); },
    draw() { hides.begin(); birds.draw(); wild.draw(); hides.end(); skins.alive = hides.casting ? 1 : 0; },
    /** one of each, close by, so that everything has been drawn once */
    show(x, y, z) { birds.show(x, z); wild.show(x, z + 3); },
  };
}
