// What all powers share: the three buttons, where a cast lands, how wide it is, how long it was gathered, and how it tires him.
// Every power has three keys. down: it begins, at once. hold: while the button is held, charge 0 to 1. up: it is let go. off: it is broken off.
// Whatever has been sent on its way goes where he looks.
import { len } from '../len.js';
import * as THREE from 'three/webgpu';
import { createWind } from './wind.js';
import { createRiver } from './river.js';
import { createFire } from './fire.js';
import { createGravity } from './gravity.js';
import { createIce } from './ice.js';
import { createStorm } from './storm.js';
import { createMist } from './mist.js';
import { createBloom } from './bloom.js';
import { createTime } from './time.js';
import { createBend } from './bend.js';
import { warp } from '../world/warp.js';
import { createLight } from './suns.js';
import { createCut } from './cut.js';
import { createFelled } from '../world/felled.js';
import { createKit } from './kit.js';
import { createMeetings } from './meet.js';
import { createNoise } from './noise.js';
import { createZones } from './zones.js';
import { createPad } from './pad.js';
import { SIGNS } from './sigil.js';
import { LEVEL } from '../world/ground.js';

/** One button with two uses while something of it is out there: a tap is the second, holding is the first again. */
const LATE = .26, either = (key, other) => { let begun = false; return { name: other.name, icon: other.icon, cost: other.cost, send: key.send, drain: key.drain, full: key.full, round: other.round, second: true, wide: (a, c) => begun ? key.wide?.(a, c) ?? a.size / 2 : other.wide?.(a, c) ?? a.size / 2,
  down() { begun = false; return .2; }, hold(dt, c, a, t) { if (t < LATE) return; if (!begun) { begun = true; key.down?.(a); } key.hold?.(dt, c, a, t - LATE + .01); }, up(c, a, t) { if (!begun) return other.down(a) ?? 1; begun = false; return key.up?.(c, a, t) ?? 0; }, off(a) { if (begun) key.off ? key.off(a) : key.up?.(0, a, 0); begun = false; } }; };
const FULL = 1.5, SMALL = 4, LARGE = 54, START = 14;       // seconds to gather everything; metres across
export function createPowers(o) {
  const { root, camera, ground, gusts, weather, sound, fx, water, marks, buzz, shake, light, sigils, strands, emblems } = o, noise = createNoise(weather, ground), zones = createZones(), flood = water.flood, world = { pace: 1, own: 1, goal: 1 }, kit = createKit({ ...o, LEVEL }), S = { ...o, flood, noise, zones, kit, world, LEVEL, THREE, tire: v => tire(v), wall: (x0, y, z0, x1, z1) => o.solids.clear(x0, y, z0, x1, y, z1) < .5 }, by = S.by = {}; S.felled = createFelled({ ...o, noise, buzz, shake, LEVEL }); S.either = either; S.crowdOf = () => S.crowd;
  const all = [createWind, createFire, createRiver, createIce, createStorm, createMist, createGravity, createBloom, createTime, createBend, createLight, createCut].map(f => { const p = f(S); return by[p.id] = p; }), list = ['wind', 'fire', 'water', 'ice', 'storm', 'mist', 'gravity', 'bloom', 'time', 'space', 'light', 'cut'].map(id => by[id]), meet = createMeetings(S); light.made.day = by.light.day;
  const used = {}, tintOf = () => aura ? aura.to ? aura.tint.map((v, i) => v + (aura.to[i] - v) * (.5 + .5 * Math.sin(T * 1.1))) : aura.tint : now.tint; let T = 0, aura = null, awe = 0, slowly = 1, tired = 0, rest = 0, menu = 1, now = list[0], size = START, charge = 0, held = null, preview = 0, chosen = null; const a = { x: 0, z: 0, ax: 0, az: 0, dx: 0, dz: 1, far: 0, up: 0, size, target: null };
  /** The place on the ground he looks at, near enough to matter. One of the dead close to the middle of the view draws the aim to itself. */
  const aim = (s, yaw) => {
    const m = camera.matrixWorld.elements, fx = -m[8], fy = -m[9], fz = -m[10], l = len(fx, fz) || 1, p = camera.position, reach = 30 + size * .4, back = len(p.x - s.x, p.z - s.z); let d = 4; for (; d < reach + 5; d += .5) { const k = d / l; if (p.y + fy * k < ground.height(p.x + fx * k, p.z + fz * k)) break; }
    d = Math.max(3.2 + size * .16, Math.min(reach, d - back * .9)); const wall = o.solids.house(s.x, s.z, Math.sin(yaw), Math.cos(yaw), t => p.y + fy / l * (t + back)); if (wall - .7 < d) d = Math.max(2.2 + Math.max(0, size - 12) * .25, wall - .7);
    a.up = fy / (len(fx, fy, fz) || 1); a.rise = fy / l; a.lx = Math.sin(yaw); a.lz = Math.cos(yaw); a.x = s.x; a.z = s.z; a.dx = Math.sin(yaw); a.dz = Math.cos(yaw); a.size = size * (1 - .35 * tired); a.target = null;
    if (a.up < .2) { let best = .21; for (const b of S.crowd?.list ?? []) { if (b.state === 'broken' || b.state === 'buried' || b.state === 'wet') continue; const X = b.fig.x - s.x, Z = b.fig.z - s.z, q = len(X, Z); if (q > Math.min(wall, d + 5) || q < .5) continue; const off = Math.abs(Math.atan2(X * a.dz - Z * a.dx, X * a.dx + Z * a.dz)), v = Math.max(0, off - .45 / q) + q * .0016; if (v < best) { best = v; a.target = b; } } }
    if (a.target) { const f = a.target.fig, X = f.x + (a.target.wx ?? 0) * .15 - s.x, Z = f.z + (a.target.wz ?? 0) * .15 - s.z; d = len(X, Z) || .1; a.dx = X / d; a.dz = Z / d; } a.far = d; a.ax = s.x + a.dx * d; a.az = s.z + a.dz * d; if (warp.now && !a.target) unbend(s); return a;
  };
  /** where the ground is bent, what he sees at a place truly stands somewhere else: found by walking back along the line */
  const unbend = s => { const X = a.ax, Z = a.az; let x = X, z = Z; for (let i = 0; i < 9; i++) { warp.shift(x, z, off); x += (X - off[0] - x) * .7; z += (Z - off[2] - z) * .7; } a.ax = x; a.az = z; a.far = len(x - s.x, z - s.z); }, off = [0, 0, 0];
  const pad = createPad({ root, list, emblems, small: SMALL, large: LARGE, buzz, on: { pick: id => { pick(id); sound.take(id); chosen?.(id); }, size: v => { setSize(v); preview = 1; }, open: v => { S.browsing = v; preview = v ? 1e9 : Math.min(preview, .6); }, down: (n, e) => S.ondown?.(n, e) } });
  const pick = id => { const p = all.find(x => x.id === id); if (!p) return; if (p !== now) cancel(); now = p; pad.wear(p); }, setSize = v => { size = Math.max(SMALL, Math.min(LARGE, v)); pad.size(size); };
  const tire = v => { tired = Math.min(1, tired + v); rest = 0; }, cancel = () => { if (!held) return; const k = held.key; held = null; charge = 0; k.off ? k.off(a) : k.up?.(0, a); };
  // what a button says now. Something of it may still be out there: then it is that which the button takes hold of
  const faces = [null, null, null], look = () => { for (let i = 0; i < 3; i++) faces[i] = now.keys[i].then?.(a) ?? now.keys[i]; return faces; };
  // the sign on the ground: where it will land. Under a tap it flashes where it struck, and fades
  const sign = { x: 0, z: 0, r: 4, yaw: 0 }, put = (key, c, yaw) => { const own = key.round; sign.x = own ? a.x : a.ax; sign.z = own ? a.z : a.az; sign.r = key.wide?.(a, c) ?? a.size / 2; sign.yaw = own ? yaw : Math.atan2(a.dx, a.dz); key.sign?.(a, c, sign); return sign; };
  pick('wind'); setSize(START);

  return {
    noise, zones, kit, world, list, by, a, pad, felled: S.felled, meet, strands, blade: o.blade, aim, set fate(f) { S.fate = f; }, set onpick(f) { chosen = f; }, set ondown(f) { S.ondown = f; }, set crowd(h) { S.crowd = h; }, pick, setSize, get size() { return size; }, get power() { return now; }, get charge() { return charge; }, sigils, get key() { return held?.key; }, get faces() { return faces; }, get held() { return held ? held.n + 1 : 0; }, get open() { return pad.open; }, close() { if (pad.open) pad.setOpen(false); },
    show(v) { pad.show(v); },
    /** the power before or after this one */
    next(d) { const i = list.indexOf(now); pick(list[(i + d + list.length) % list.length].id); sound.take(now.id); chosen?.(now.id); },
    /** Button n (0, 1, 2) goes down. Gives back how hard it struck, 0 if it only begins to gather. */
    press(n, s, yaw) { noise.casts = (noise.casts ?? 0) + 1; used[now.id] = (used[now.id] ?? 0) + 1; if (held) cancel(); aim(s, yaw); const key = look()[n]; held = { n, key, t: 0, yaw }; charge = 0; const p = key.down?.(a) ?? 0; tire(key.cost ?? .07); if (aura) { const c = tintOf(); for (let i = 0; i < 14; i++) { const q = i / 14 * 6.283, v = 2.2 + Math.random(); kit.mote(s.x + Math.sin(q) * .5, ground.height(s.x, s.z) + .9 + Math.random() * .5, s.z + Math.cos(q) * .5, Math.sin(q) * v, .4, Math.cos(q) * v, .028, .8, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6); } } return p; },
    /** it is let go: what was gathered is sent */
    let() { if (!held) return 0; const { key, t, yaw } = held, c = charge; held = null; charge = 0; if (!key.bare && (key.up || t < .3)) { const g = put(key, c, yaw); sigils.put(now.id, { ...g, tint: tintOf(), c: 1, k: .9 }).out(key.stay ?? 3.2); sigils.aim.k = sigils.aim.want = 0; } if (key.up) tire((key.send ?? .06) * c); const p = key.up?.(c, a, t) ?? 0; return p; },
    /** casting without a pause wears him out: each cast is smaller, until he has caught his breath */
    get tired() { return tired; }, tire, used,
    /** what falls to him gives him breath back: whoever strikes many at once can go on striking */
    breath(v) { tired = Math.max(0, tired - v); },
    /** the colour his signs and his hands have, whatever the power; null: each its own */
    set aura(v) { aura = v; }, get tint() { return tintOf(); },
    /** for a moment everything but him goes slowly: so many fell at once */
    awe(s) { awe = s; },
    cancel, clear() { cancel(); tired = awe = 0; slowly = 1; for (const p of all) p.clear(); kit.clear(); meet.clear(); zones.clear(); world.pace = world.own = world.goal = menu = 1; flood.clear(); noise.level = 0; sigils.clear(); strands.clear(); },
    /** dt: his own time. What is loose in the world runs on the world's, which he can hold still. */
    update(dt, t, s, yaw) {
      // while he chooses, the world goes on at a crawl
      menu += ((S.browsing ? .12 : 1) - menu) * Math.min(1, dt * 12); if (awe > 0) awe -= dt; slowly += ((awe > 0 ? .22 : 1) - slowly) * Math.min(1, dt * (awe > 0 ? 22 : 3.2)); world.pace = world.own * menu * (slowly > .985 ? 1 : slowly); const w = dt * world.pace;
      T += dt; rest += dt; if (rest > .8) tired = Math.max(0, tired - dt * .22); aim(s, yaw); zones.update(w);
      if (held) { const k = held.key; held.t += dt; const was = charge; charge = Math.min(1, held.t / (k.full ?? FULL)); tire(dt * (k.drain ?? .045)); k.hold?.(dt, charge, a, held.t); if (held && was < 1 && charge >= 1) buzz(20); if (held && tired >= 1 && k.tires) cancel(); }
      if (preview > 0) preview -= dt; for (const p of all) { p.update(w, t, a, dt); p.wear?.(p === now, w, a); } if (w > 0) meet.update(w); noise.update(w, s.x, s.z, s.speed); kit.update(dt, w);
      { const G = sigils.aim, key = held?.key ?? (preview > 0 ? now.keys[1] : null), on = key && !key.bare; G.want = on ? 1 : 0; G.quick = on ? 16 : 9; if (on) { const fresh = G.k < .05, q = fresh ? 1 : Math.min(1, dt * 14), g = put(key, charge, yaw); G.name = now.id; G.kind = SIGNS.indexOf(now.id); G.tint = tintOf(); G.x += (g.x - G.x) * q; G.z += (g.z - G.z) * q; G.r += (g.r - G.r) * q; G.yaw = g.yaw; if (held) held.yaw = yaw; G.c = held ? charge : .35; } sigils.update(dt); }
      fx.update(w); strands.update(w); pad.state(held ? held.n : -1, charge, 1 - tired, held ? faces : look(), now.gauge?.(a, yaw));
    },
  };
}
