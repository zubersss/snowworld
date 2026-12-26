// What all powers share: the three buttons, where a cast lands, how wide it is, how long it was gathered, and how it tires him.
// Every power has three keys. down: it begins, at once. hold: while the button is held, charge 0 to 1. up: it is let go. off: it is broken off.
// Whatever has been sent on its way goes where he looks.
import { len } from '../len.js';
import * as THREE from 'three/webgpu';
import { createWind } from './wind.js';
import { createWaterPower } from './water.js';
import { createFire } from './fire.js';
import { createGravity } from './gravity.js';
import { createIce } from './ice.js';
import { createStorm } from './storm.js';
import { createMist } from './mist.js';
import { createBloom } from './bloom.js';
import { createTime } from './time.js';
import { createSpace } from './space.js';
import { createLight } from './suns.js';
import { createCut } from './cut.js';
import { createKit } from './kit.js';
import { createMeetings } from './meet.js';
import { createNoise } from './noise.js';
import { createZones } from './zones.js';
import { createPad } from './pad.js';
import { LEVEL } from '../world/ground.js';

const FULL = 1.5, SMALL = 4, LARGE = 60, START = 12;       // seconds to gather everything; metres across
export function createPowers(o) {
  const { root, camera, ground, gusts, weather, sound, fx, water, marks, buzz, shake, light } = o, noise = createNoise(weather, ground), zones = createZones(), flood = water.flood, world = { pace: 1, goal: 1 }, kit = createKit({ ...o, LEVEL }), S = { ...o, flood, noise, zones, kit, world, LEVEL, THREE, tire: v => tire(v), wall: (x0, y, z0, x1, z1) => o.solids.clear(x0, y, z0, x1, y, z1) < .5 }, by = S.by = {};
  const list = [createWind, createFire, createWaterPower, createIce, createStorm, createMist, createGravity, createBloom, createTime, createSpace, createLight, createCut].map(f => { const p = f(S); return by[p.id] = p; }), meet = createMeetings(S); light.made.day = by.light.day;
  let tired = 0, rest = 0, now = list[0], size = START, charge = 0, held = null, show = 0, preview = 0, chosen = null; const a = { x: 0, z: 0, ax: 0, az: 0, dx: 0, dz: 1, far: 0, up: 0, size, target: null }, ring = { x: 0, z: 0 };
  /** The place on the ground he looks at, near enough to matter. One of the dead close to the middle of the view draws the aim to itself. */
  const aim = (s, yaw) => {
    const m = camera.matrixWorld.elements, fx = -m[8], fy = -m[9], fz = -m[10], l = len(fx, fz) || 1, p = camera.position, reach = 30 + size * .4, back = len(p.x - s.x, p.z - s.z); let d = 4; for (; d < reach + 5; d += .5) { const k = d / l; if (p.y + fy * k < ground.height(p.x + fx * k, p.z + fz * k)) break; }
    d = Math.max(3.2 + size * .16, Math.min(reach, d - back * .9)); const wall = o.solids.house(s.x, s.z, Math.sin(yaw), Math.cos(yaw), t => p.y + fy / l * (t + back)); if (wall - .7 < d) d = Math.max(2.2 + Math.max(0, size - 12) * .25, wall - .7);
    a.up = fy / (len(fx, fy, fz) || 1); a.x = s.x; a.z = s.z; a.dx = Math.sin(yaw); a.dz = Math.cos(yaw); a.size = size * (1 - .35 * tired); a.target = null;
    if (a.up < .2) { let best = .21; for (const b of S.crowd?.list ?? []) { if (b.state === 'broken' || b.state === 'buried' || b.state === 'wet') continue; const X = b.fig.x - s.x, Z = b.fig.z - s.z, q = len(X, Z); if (q > Math.min(wall, d + 5) || q < .5) continue; const off = Math.abs(Math.atan2(X * a.dz - Z * a.dx, X * a.dx + Z * a.dz)), v = Math.max(0, off - .45 / q) + q * .0016; if (v < best) { best = v; a.target = b; } } }
    if (a.target) { const f = a.target.fig, X = f.x + (a.target.wx ?? 0) * .15 - s.x, Z = f.z + (a.target.wz ?? 0) * .15 - s.z; d = len(X, Z) || .1; a.dx = X / d; a.dz = Z / d; } a.far = d; a.ax = s.x + a.dx * d; a.az = s.z + a.dz * d; return a;
  };
  const pad = createPad({ root, list, small: SMALL, large: LARGE, buzz, on: { pick: id => { pick(id); chosen?.(id); }, size: v => { setSize(v); preview = 1; }, open: v => { preview = v ? 1e9 : Math.min(preview, .6); }, down: (n, e) => S.ondown?.(n, e) } });
  const pick = id => { const p = list.find(x => x.id === id); if (!p) return; if (p !== now) cancel(); now = p; pad.wear(p); fx.ringU.tint.value.set(...now.tint); }, setSize = v => { size = Math.max(SMALL, Math.min(LARGE, v)); pad.size(size); };
  const tire = v => { tired = Math.min(1, tired + v); rest = 0; }, cancel = () => { if (!held) return; const k = held.key; held = null; charge = 0; k.off ? k.off(a) : k.up?.(0, a); };
  pick('wind'); setSize(START);

  return {
    noise, zones, kit, world, list, by, a, pad, meet, aim, set fate(f) { S.fate = f; }, set onpick(f) { chosen = f; }, set ondown(f) { S.ondown = f; }, set crowd(h) { S.crowd = h; }, pick, setSize, get size() { return size; }, get power() { return now; }, get charge() { return charge; }, get held() { return held ? held.n + 1 : 0; }, get open() { return pad.open; }, close() { if (pad.open) pad.setOpen(false); },
    show(v) { pad.show(v); },
    /** the power before or after this one */
    next(d) { const i = list.indexOf(now); pick(list[(i + d + list.length) % list.length].id); chosen?.(now.id); },
    /** Button n (0, 1, 2) goes down. Gives back how hard it struck, 0 if it only begins to gather. */
    press(n, s, yaw) { if (held) cancel(); aim(s, yaw); const key = now.keys[n]; held = { n, key, t: 0 }; charge = 0; const p = key.down?.(a) ?? 0; tire(key.cost ?? .07); return p; },
    /** it is let go: what was gathered is sent */
    let() { if (!held) return 0; const { key, t } = held, c = charge; held = null; charge = 0; if (key.up) tire((key.send ?? .06) * c); const p = key.up?.(c, a, t) ?? 0; return p; },
    /** casting without a pause wears him out: each cast is smaller, until he has caught his breath */
    get tired() { return tired; }, tire,
    cancel, clear() { cancel(); tired = 0; for (const p of list) p.clear(); kit.clear(); meet.clear(); zones.clear(); world.pace = world.goal = 1; flood.clear(); noise.level = 0; fx.ring(0, 0, 0, 1, 0); },
    /** dt: his own time. What is loose in the world runs on the world's, which he can hold still. */
    update(dt, t, s, yaw) {
      const w = dt * world.pace;
      rest += dt; if (rest > .8) tired = Math.max(0, tired - dt * .22); aim(s, yaw); zones.update(w);
      if (held) { const k = held.key; held.t += dt; const was = charge; charge = Math.min(1, held.t / (k.full ?? FULL)); tire(dt * (k.drain ?? .045)); k.hold?.(dt, charge, a, held.t); if (held && was < 1 && charge >= 1) buzz(20); if (held && tired >= 1 && k.tires) cancel(); }
      if (preview > 0) preview -= dt; for (const p of list) p.update(w, t, a, dt); if (w > 0) meet.update(w); noise.update(w, s.x, s.z, s.speed); kit.update(dt, w);
      const want = (held && !held.key.bare) || preview > 0 ? 1 : 0; show += (want - show) * Math.min(1, dt * (want ? 14 : 7)); const own = held?.key.round, k = show < .05 ? 1 : Math.min(1, dt * 12), X = own ? s.x : a.ax, Z = own ? s.z : a.az; ring.x += (X - ring.x) * k; ring.z += (Z - ring.z) * k; fx.ringU.mark.value = 2; fx.ring(show, ring.x, ring.z, (held?.key.wide?.(a, charge) ?? a.size / 2), held ? charge : 0, yaw + Math.PI); fx.update(w); pad.state(held ? held.n : -1, charge, 1 - tired);
    },
  };
}
