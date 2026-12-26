// Round places where something is different for a while: time runs slower or not at all, the ground is longer than it looks, or mist hides whoever stands in it.
// The dead, loose things and the other powers all ask here before they move.
import { len } from '../len.js';
export function createZones() {
  const list = [], inside = (z, x, y) => { const d = len(x - z.x, y - z.z) / Math.max(.1, z.r); return d < 1 ? Math.min(1, (1 - d) * 6) * z.k : 0; };
  return {
    list,
    /** kind: 'time' (v: how fast it runs there), 'room' (v: how much of a step still counts there), 'veil' (v: how well it hides). r grows to goal; left: seconds. */
    add(o) { const z = { r: .3, k: 0, v: 0, left: 5, held: false, t: 0, quick: 5, ...o }; z.end = (t = .4) => { z.held = false; z.left = Math.min(z.left, t); }; list.push(z); return z; },
    /** how fast time runs here, 0 to 1 */
    pace(x, y) { let v = 1; for (const z of list) if (z.kind === 'time') { const q = inside(z, x, y); if (q) v = Math.min(v, 1 - (1 - z.v) * q); } return v; },
    /** how much of a step gets anywhere here, 0 to 1 */
    room(x, y) { let v = 1; for (const z of list) if (z.kind === 'room' && !(z.hole && len(x - z.x, y - z.z) < z.hole)) { const q = inside(z, x, y); if (q) v = Math.min(v, 1 - (1 - z.v) * q); } return v; },
    /** how well someone here is hidden, 0 to 1 */
    veiled(x, y) { let v = 0; for (const z of list) if (z.kind === 'veil') v = Math.max(v, inside(z, x, y) * z.v); return v; },
    update(dt) { for (let i = list.length - 1; i >= 0; i--) { const z = list[i]; z.t += dt; if (!z.held) z.left -= dt; z.r += (z.goal - z.r) * Math.min(1, dt * z.quick); z.k += ((z.left > .4 || z.held ? 1 : Math.max(0, z.left / .4)) - z.k) * Math.min(1, dt * 8); if (z.left < -.3) list.splice(i, 1); } },
    clear() { list.length = 0; },
  };
}
