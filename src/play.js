// Playing him: the left thumb walks, the right thumb looks, a tap on the right pushes the air, a held thumb gathers it first.
// Also the camera: it hangs behind his shoulder with a weight of its own, and starts in the painting.
import { len } from './len.js';
import * as THREE from 'three/webgpu';
import { wrap, smooth } from './magus/quat.js';
import { createPowers } from './powers/index.js';
import { createHorde } from './dead/horde.js';
import { createFate } from './dead/fate.js';

const LN = Math.LN2 * 4, WALK = 1.45, RUN = 3.8;
export function createPlay({ root, camera, light, ground, things, magus, solids, gusts, powder, marks, sound, film, view, weather, water, hours, fx, change, flames, blaze, loose, gravityFx, discs, acts, LEVEL, skins, lib, onend }) {
  const stick = document.createElement('div'); stick.className = 'stick'; stick.innerHTML = '<i></i>'; root.append(stick); const knob = stick.firstChild, keys = new Set();
  let on = false, move = null, look = null, used = 0, wx = 0, wz = 0, faceFor = 0, swap = 0, t = 0, tapped = -9, auto = null, coil = 0;
  // camera: heading (0 = south, as his own), tilt, and the springs behind them
  const cam = { a: 1.427, p: -.10, va: 0, vp: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, far: 4.5, side: .52, room: 1, mix: 0, shake: 0, kick: 0, vk: 0, fov: 0, idle: 9, jolt: 0 }, still = { p: new THREE.Vector3(view.eye[0], view.y, view.eye[1]), q: new THREE.Quaternion() }, Q = new THREE.Quaternion(), V = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'); { const o = new THREE.PerspectiveCamera(); o.position.copy(still.p); o.lookAt(view.at[0], view.atY, view.at[1]); still.q.copy(o.quaternion); }
  const buzz = p => { try { navigator.vibrate?.(p); } catch { /* not on this phone */ } };

  // --- thumbs ---------------------------------------------------------------------------------------
  const down = e => { if (!on || (e.clientY < innerHeight * .2 && e.clientX > innerWidth * .8)) return; e.preventDefault?.(); used++; if (e.clientX < innerWidth * .45 && !move) { move = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; stick.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; stick.classList.add('on'); knob.style.transform = ''; } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, t: 0, raised: false, second: t - tapped < .42 }; };
  const drag = e => {
    if (move?.id === e.pointerId) { let x = e.clientX - move.x, y = e.clientY - move.y, l = len(x, y), m = 52; if (l > m) { x *= m / l; y *= m / l; } move.dx = x / m; move.dy = y / m; knob.style.transform = `translate(${x}px,${y}px)`; }
    else if (look?.id === e.pointerId) { const x = e.clientX - look.x, y = e.clientY - look.y; look.far += len(x, y); look.x = e.clientX; look.y = e.clientY; if (fate.holder) { fate.fight(len(x, y)); cam.va -= x * .0012; return; } if (look.raised) { look.sx += x; look.sy += y; const l = len(look.sx, look.sy); if (l > 74) { look.sx *= 74 / l; look.sy *= 74 / l; } if (l > 30) { const X = look.sx / l, Y = -look.sy / l, s = Math.sin(cam.a), c = Math.cos(cam.a); send(s * Y - c * X, c * Y + s * X); } } else if (look.far > 10) { cam.va -= x * .0052; cam.vp -= y * .0040; cam.idle = 0; } }
  };
  const up = e => { if (move?.id === e.pointerId) { move = null; stick.classList.remove('on'); } if (look?.id === e.pointerId) { const l = look; look = null; if (e.type !== 'pointercancel') { if (l.raised) let_go(); else if (l.far < 14 && l.t < .45) { if (cast(1)) tapped = t; } } else if (l.raised) lower(); } };
  root.addEventListener('pointerdown', down); addEventListener('pointermove', drag); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('keydown', e => { if (!e.repeat && on) { used++; if (e.code === 'Space') cast(1); if (e.code === 'KeyF') raise(); if (e.code === 'KeyG') raise(true); } keys.add(e.code); }); addEventListener('keyup', e => { keys.delete(e.code); if (on && (e.code === 'KeyF' || e.code === 'KeyG') && powers.held) let_go(); });

  // --- casting --------------------------------------------------------------------------------------
  const { db, body, walker } = magus, FLING = db.gesture('fling'), RAISE = db.gesture('raise_'), g = { frame: 0, part: 0, weight: 0 }, aim = { yaw: 0, pitch: 0, weight: 0, look: 0 }; let act = null;
  const dirOf = () => [Math.sin(cam.a), Math.cos(cam.a)];
  const powers = createPowers({ root, camera, ground, gusts, weather, sound, fx, water, marks, solids, change, flames, blaze, loose, gravityFx, discs, light, film, hours, things, powder, buzz, shake: v => { cam.shake = Math.min(1, Math.max(cam.shake, v)); } });
  const horde = createHorde({ skins, lib, ground, solids, weather, gusts, water, powers, powder, marks, sound, fx, camera, hours, film, light, flames, blaze, loose }), fate = createFate({ magus, acts, film, sound, buzz, root, powers, gusts, weather }); horde.fate = fate; fate.horde = horde; fate.onend = () => onend?.(); fate.push = (dx, dz, k) => { cam.shake = Math.min(1, cam.shake + .35 + k); cam.vx += dx * 3 * k; cam.vz += dz * 3 * k; cam.vk += 3 * k; }; fate.shake = v => { cam.shake = Math.max(cam.shake, v); };
  powers.onpick = (id, how) => fate.tip(how, id);
  function raise(second = false) { if (act?.kind === 'raise' || fate.busy || fate.over) return; powers.close(); powers.press(walker.s, cam.a, second); act = { kind: 'raise', t: 0 }; body.hold([0, 1], 'claw'); sound.gather(true); buzz(12); }
  /** the thumb slides while a cast is held: both hands throw it that way */
  function send(dx, dz) { const k = powers.slide(dx, dz); if (!k) return; fling(dx, dz, 1.6, true); cam.vk += 4.4; }
  function let_go() { powers.release(); lower(); }
  function lower() { sound.gather(false); if (powers.held) powers.release(); if (act?.kind === 'raise') { act = { kind: 'lower', t: 0, w: g.weight }; body.hold([0, 1], 'rest'); } }
  function cast(power) {
    if (fate.over || fate.down) return false; if (fate.holder && fate.kind !== 'leg') { fate.fight(95); return false; }
    const s = walker.s, [dx, dz] = dirOf(); if (act?.kind === 'cast' && act.t < .28) return false; powers.close(); const p = powers.tap(s, cam.a, power > 1 ? 2.2 : 1), strong = Math.min(2, p); buzz(power > 1 ? [28, 30, 70, 40, 24] : [16, 24, 34]); cam.vk += 2.1 + strong * 1.3; cam.shake = Math.min(1, cam.shake + .28 + strong * .22); fling(dx, dz, strong, power > 1); return true;
  }
  function fling(dx, dz, strong, both) {
    const power = both ? 2 : 1; swap ^= 1; act = { kind: 'cast', t: 0, power: strong, both: power > 1, side: swap, dx, dz, w: g.weight }; sound.gather(false); body.hold(power > 1 ? [0, 1] : [swap], 'open'); faceFor = .9; coil = 0;
    magus.u.glow.value = 1; faceYaw = Math.atan2(dx, dz);
  }
  let faceYaw = 0, held = ''; const arm = body.arms;
  function gestures(dt) {
    coil = act?.kind === 'raise' ? powers.charge : coil * Math.exp(-dt * 4); aim.pitch = cam.p + .17; aim.yaw = act?.kind === 'cast' ? faceYaw : cam.a; for (const a of arm) a.k = 0; let W = 0;
    if (act) {
      const a = act; a.t += dt;
      if (a.kind === 'cast') { // the arm is thrown forward within a tenth of a second, held against the air, and let fall
        const w = smooth(0, .06, a.t) * smooth(.95, .50, a.t), out = a.t < .05 ? .42 : .42 + .56 * smooth(.05, .15, a.t) - .16 * smooth(.32, .8, a.t); for (let i = 0; i < 2; i++) if (a.both || i === a.side) { const c = arm[i]; c.k = w; c.out = out; c.yaw = faceYaw + (i ? -1 : 1) * (a.both ? .16 : -.05); c.pitch = Math.max(-.35, Math.min(.5, cam.p + .20)); }
        g.frame = FLING.from + Math.min(FLING.n - 2, 6 + Math.floor(a.t * 30)); g.part = (a.t * 30) % 1; W = smooth(0, .09, a.t) * smooth(.98, .45, a.t) * .85; if (a.t > .55) body.hold([0, 1], 'rest'); if (a.t > 1) act = null;
      } else if (a.kind === 'raise') { const f = 9 + a.t * 26, top = 20 + Math.abs(((a.t * 14) % 20) - 10); const x = f < 20 ? f : top; g.frame = RAISE.from + Math.min(RAISE.n - 2, Math.floor(x)); g.part = x % 1; W = smooth(0, .22, a.t); }
      else { W = a.w * smooth(.4, 0, a.t); if (a.t > .4) act = null; }
    }
    if (!act) { const h = acts.swim > .4 ? 'flat' : walker.s.speed > 2.4 ? 'loose' : 'rest'; if (h !== held) body.hold([0, 1], held = h); } else held = '';
    g.weight = W; aim.weight = Math.max(act?.kind === 'cast' ? smooth(0, .08, act.t) * smooth(1, .6, act.t) : act?.kind === 'raise' ? .7 : 0, 0); magus.gesture = W > 0 ? g : null; aim.look = Math.max(-.7, Math.min(.7, wrap(cam.a - walker.s.yaw))) * (walker.s.speed < .3 ? .55 : .35) * cam.mix; magus.aim = aim;
    const u = magus.u.glow; u.value = act?.kind === 'raise' ? Math.max(u.value, coil * .8) : u.value * Math.exp(-dt * 3.2);
  }

  // --- his own marks in the snow ---------------------------------------------------------------------
  const trail = [1e9, 0]; magus.onstep = (i, x, z, s) => { const y = ground.height(x, z), wet = LEVEL - y; if (wet > .04) { sound.wade?.(s.speed, i, Math.min(1, wet)); cam.jolt -= .008; water.flood.add(x, z, .32, .22 * Math.min(1, s.speed)); return; } marks.step(x, z, s.yaw + (i ? -.09 : .09), i, .95); const k = Math.min(1, s.speed / 3); powder.kick(x, y, z, s.vx, s.vz, 3 + Math.round(k * 5)); sound.step(s.speed, i); cam.jolt -= .006 + k * .02; if (s.speed > 2.6) buzz(6); };

  acts.onsplash = () => { const s = walker.s; sound.splash(.55); fx.splash(s.x, s.z, .5, .16); water.flood.add(s.x, s.z, .9, .5, s.vx * 10, s.vz * 10); buzz(14); }; acts.onstroke = v => { const s = walker.s, a = s.yaw, x = s.x + Math.sin(a) * .7, z = s.z + Math.cos(a) * .7; sound.stroke?.(v); if (v > .1) { for (const k of [-1, 1]) water.flood.add(x + Math.cos(a) * .45 * k, z - Math.sin(a) * .45 * k, .42, .55 * v, Math.sin(a) * 9, Math.cos(a) * 9); } };
  const springTo = (x, v, goal, dt, half) => { const y = LN / half / 2, j0 = x - goal, j1 = v + j0 * y, e = Math.exp(-y * dt); return [e * (j0 + j1 * dt) + goal, e * (v - j1 * y * dt)]; };
  const air = [0, 0]; let gustHere = 0;
  function world(dt) { // wind and blasts on his clothes; the marks and the flying snow
    const s = walker.s; gusts.update(dt); gusts.at(s.x, s.z, air); const sway = 1 + .25 * Math.sin(t * .7) + .2 * Math.sin(t * 1.9), W = [0, 0]; gustHere = weather.airAt(s.x, s.z, W); weather.near = gustHere; magus.air[0] = W[0] * 3 * sway + air[0] * 2.4; magus.air[2] = W[1] * 3 * sway + air[1] * 2.4; sound.wind(weather.u.strength.value * (.32 + 1.25 * gustHere)); const rd = ground.riverDist(s.x, s.z), rf = water.flowAt(s.x, s.z); sound.river(Math.max(0, 1 - Math.max(0, rd) / 34) * Math.exp(-Math.max(0, ground.height(s.x, s.z) - 4) / 9), Math.min(1, len(rf[0], rf[1]))); magus.air[1] = coil * (act?.kind === 'raise' ? 2.2 : 0) + len(air[0], air[1]) * .35;
    if (len(s.x - trail[0], s.z - trail[1]) > .22) { if (trail[0] < 1e8) marks.hem(s.x - Math.sin(s.yaw) * .22, s.z - Math.cos(s.yaw) * .22, .26); trail[0] = s.x; trail[1] = s.z; } for (const b of gusts.live) if (b && b.t < 2.2 && b.front < 15) { b.laid ??= .8; while (b.laid < b.front) { const w = (b.width + b.laid * .42) * 1.5; marks.comb(b.x + b.dx * b.laid, b.z + b.dz * b.laid, Math.atan2(b.dx, b.dz), w, 1.8, .62 * Math.max(.15, 1 - b.laid / 15), b.laid); b.laid += .9; } }
    things.u.man.value.set(s.x, ground.height(s.x, s.z), s.z, .75); marks.update(s.x, s.z); powder.update(dt); water.update(dt, s.x + Math.sin(cam.a) * 9, s.z + Math.cos(cam.a) * 9, s);
  }
  // what burns around him: seen, heard, and felt when he stands in it
  let scald = 0; const pull = [0, 0, 0, 1, 0, null, 0, null], side = (x, z) => { const m = camera.matrixWorld.elements, dx = x - camera.position.x, dz = z - camera.position.z, d = len(dx, dz) || 1; return [d, (dx * m[0] + dz * m[2]) / d]; };
  loose.force = (p, out) => { const G = powers.by.gravity; pull[7] = null; G.at(p.x, p.y, p.z, pull, p.seed, p.held); for (let i = 0; i < 5; i++) out[i] = pull[i]; if (pull[5]) { p.eaten = true; G.eat(p.r * .3); } if (pull[7]) p.held = pull[7]; if (p.held) p.life = Math.max(p.life, 3); const w = powers.by.wind.whirl; if (w && w.force > .8) { const X = p.x - w.x, Z = p.z - w.z, l = len(X, Z) || .1, k = w.force / (.5 + p.mass * .12); if (l < w.r * 1.2) { out[0] += (-Z / l * 7 - X / l * 5) * k; out[2] += (X / l * 7 - Z / l * 5) * k; out[1] += Math.max(0, (w.high * .5 + ground.height(p.x, p.z) - p.y) * 2 + 9) * Math.min(1.3, k); out[4] = .8; } } for (const g of gusts.live) if (g && g.t < 2 && p.gust !== g) { const X = p.x - g.x, Z = p.z - g.z, a = X * g.dx + Z * g.dz, s = Math.abs(X * g.dz - Z * g.dx); if (a > -.5 && a < g.front && s < g.width + Math.max(0, a) * .42) { if (p.gust !== g) p.gust = g; const k = g.force / (.35 + p.mass * .35) * Math.max(.2, 1 - a / (g.reach * 1.1)); p.vx += g.dx * k * 5; p.vz += g.dz * k * 5; p.vy += k * 2.2; p.wx += g.dz * k * 9; p.wz -= g.dx * k * 9; p.rest = 0; } } };
  const push = loose.force; loose.force = (p, out) => { push(p, out); if (p.y - ground.height(p.x, p.z) < 1.4) { for (const w of powers.by.water.waves) { const X = p.x - w.x, Z = p.z - w.z, a = X * w.dx + Z * w.dz; if (Math.abs(a) < 2 && Math.abs(X * w.dz - Z * w.dx) < w.wide) { const k = 1 / (.4 + p.mass * .12); out[0] += w.dx * 46 * k; out[2] += w.dz * 46 * k; out[1] += 14 * k; } } if (p.burnt < 1 && blaze.heatAt(p.x, p.z) > .9) p.burnt = Math.min(1, p.burnt + .01); } };
  loose.struck = (b, vx, vz, k, hurt) => horde.shove(b, vx, vz, k, hurt); loose.onclack = (p, v) => { const [d, s] = side(p.x, p.z); if (d < 40) sound.clack(p.m.wood ? 'wood' : p.clod ? 'clod' : 'stone', v, d, s); }; loose.onsplash = (x, z, k) => { fx.splash(x, z, .3 + k * .6, .1 + k * .3); water.flood.add(x, z, .6 + k * .6, 1 + k); const [d, s] = side(x, z); if (d < 30) sound.splash(.3 + k * .4); };
  function heat(dt) { const s = walker.s; blaze.update(dt, camera.position.x, camera.position.z); flames.update(dt, (a, h, n) => blaze.show(dt, a, h, n)); change.update(dt); loose.update(dt, camera.position, horde.list); const d = blaze.near ?? 99, m = camera.matrixWorld.elements, q = blaze.spots?.[0]; sound.fire(Math.min(1, blaze.total * .06 + (blaze.burning ? .25 : 0)) / (1 + (d / 7) ** 1.6), q ? ((q.x - s.x) * m[0] + (q.z - s.z) * m[2]) / (len(q.x - s.x, q.z - s.z) + 2) : 0); if (acts.swim < .2 && blaze.litAt(s.x, s.z) && blaze.heatAt(s.x, s.z) > 1.05) { scald += dt; if (scald > .8) { scald = .15; fate.hurt(.06, 0, 0, 'fire'); } } else scald = Math.max(0, scald - dt * .5); }
  function follow(dt) {
    const s = walker.s, moving = s.speed > .4; cam.idle += dt; const calm = Math.exp(-dt * 17); cam.a += cam.va * (1 - calm); cam.p += cam.vp * (1 - calm); cam.va *= calm; cam.vp *= calm; cam.p = Math.max(-1.05, Math.min(.55, cam.p));
    if (moving && cam.idle > 1.1 && !look) { const d = wrap(Math.atan2(s.vx, s.vz) - cam.a), k = Math.sin(d) * smooth(2.9, 2.0, Math.abs(d)); cam.a += k * dt * .62 * Math.min(1, s.speed / 2) * smooth(1.1, 2, cam.idle); cam.p += (-.17 - cam.p) * dt * .25; }      // left alone, the view comes round behind him
    const h = LN / 9; [cam.x, cam.vx] = springTo(cam.x, cam.vx, s.x, dt, h * .62); [cam.z, cam.vz] = springTo(cam.z, cam.vz, s.z, dt, h * .62); [cam.y, cam.vy] = springTo(cam.y, cam.vy, magus.floor() + 1.52 + .42 * acts.swim - .72 * acts.over.lie, dt, h * 1.1);
    const run = smooth(1.6, 3.6, s.speed); cam.far += (4.5 + run * .9 + coil * .5 - cam.far) * (1 - Math.exp(-dt * 2.2)); cam.fov += (run * 4 + (act?.kind === 'raise' ? -2.5 * coil : 0) - cam.fov) * (1 - Math.exp(-dt * 3)); const ka = -170 * cam.kick - 17 * cam.vk; cam.vk += ka * dt; cam.kick += cam.vk * dt; cam.shake *= Math.exp(-dt * 5.5); cam.jolt *= Math.exp(-dt * 13);
    const cp = Math.cos(cam.p), fx = Math.sin(cam.a) * cp, fy = Math.sin(cam.p), fz = Math.cos(cam.a) * cp, rx = -Math.cos(cam.a), rz = Math.sin(cam.a), D = cam.far + cam.kick * 1.6, py = cam.y + .10, w = solids.clear(cam.x, py, cam.z, cam.x + rx * .72, py, cam.z + rz * .72) < 1 ? 0 : Math.min(1, D * cam.room / 1.6); cam.side += (.52 * w - cam.side) * (1 - Math.exp(-dt * 12)); const px = cam.x + rx * cam.side, pz = cam.z + rz * cam.side, open = solids.clear(px, py, pz, px - fx * (D + .3), py - fy * (D + .3), pz - fz * (D + .3)); cam.room += (open - cam.room) * (1 - Math.exp(-dt * (open < cam.room ? 34 : 2.6))); const k = D * cam.room, q = t * 27, sh = cam.shake * cam.shake;
    V.set(px - fx * k, py - fy * k + cam.jolt, pz - fz * k); V.y = Math.max(V.y, ground.height(V.x, V.z) + .30, LEVEL + .24);
    E.set(cam.p + (Math.sin(q * 1.31) * .014 + Math.sin(q * .53) * .010) * sh + Math.sin(t * .63) * .0016, cam.a + Math.PI + (Math.sin(q) * .012 + Math.sin(q * .61 + 1) * .010) * sh + Math.sin(t * .47 + 1) * .0018, Math.sin(q * .83 + 2) * .014 * sh); Q.setFromEuler(E);
    if (cam.mix < 1) { if (used) cam.mix = Math.min(1, cam.mix + dt / 1.7); const m = smooth(0, 1, cam.mix); camera.position.copy(still.p).lerp(V, m); camera.quaternion.copy(still.q).slerp(Q, m); } else { camera.position.copy(V); camera.quaternion.copy(Q); }
    const fov = view.fov + cam.fov * cam.mix; if (camera.aspect > 1 && Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(true);
  }
  // the eye gets used to the dark of the woods; in the open, and so in the painting, nothing changes
  const EXPOSURE = film.u.exposure.value; let open = 1;
  const eyes = (dt, now) => { const s = walker.s, x = s.x, z = s.z, a = light.bright, L = (a(x, z, 1.5) + a(x, z, 4) + a(x + Math.sin(cam.a) * 6, z + Math.cos(cam.a) * 6, 2) + a(camera.position.x, camera.position.z, 2)) / 4, r = .46 * light.clock.level / Math.max(.01, L), want = r > 1 ? Math.min(2, r ** .42) : Math.max(.72 - .36 * hours.t, r ** (.20 + .62 * hours.t)); film.u.dazzle.value = 1 + (Math.max(.10, Math.min(1, r * 1.25)) - 1) * cam.mix; open = now ? want : open + (want - open) * (1 - Math.exp(-dt * .9)); film.u.exposure.value = EXPOSURE * (1 + (open - 1) * Math.max(cam.mix, hours.t) * .85); light.u.lift.value = Math.max(0, open - 1) * cam.mix * light.clock.level; const glow = Math.max(hours.t * .72, Math.min(1, L / (.62 * light.clock.level))); film.u.mistLight.value += (glow - film.u.mistLight.value) * (now ? 1 : 1 - Math.exp(-dt * .8)); };
  const settle = () => { const s = walker.s; Object.assign(cam, { x: s.x, z: s.z, y: ground.height(s.x, s.z) + 1.52, vx: 0, vy: 0, vz: 0, va: 0, vp: 0, kick: 0, vk: 0, shake: 0, jolt: 0, far: 4.5, side: .52, room: 1, fov: 0, idle: 9 }); };
  const HOME = [-109.0, 4.2, 1.62];
  // the walk used by the speed test: down the trodden path and back, running, with a blast now and then
  const ROUTE = [[-106, 5.4], [-99.8, 5.7], [-95, 3.2], [-92, -2], [-95, 2.6], [-99.8, 5.2], [-106, 4.9], [-113, 4.7]]; let leg = 0, beat = 0;
  const pilot = dt => { const s = walker.s, p = ROUTE[leg % ROUTE.length], x = p[0] - s.x, z = p[1] - s.z, l = len(x, z); if (l < 1.6) leg++; beat += dt; if (beat > 2.6) { beat = 0; cast(leg % 3 ? 1 : 2); } return [x / l * RUN, z / l * RUN]; };
  settle();
  return {
    cam, solids, powers, acts, horde, fate, magusAt: walker.s, raise, let_go, send, get act() { return act; }, cast, lower, ROUTE,
    set on(v) { on = v; powers.show(v); if (!v) { move = look = null; stick.classList.remove('on'); lower(); } }, get on() { return on; }, set auto(v) { auto = v; if (v) { used++; cam.mix = 1; } }, get auto() { return auto; },
    /** puts him somewhere, seen from behind (tests, new runs) */
    place(x, z, yaw) { used++; acts.clear(); cam.mix = 1; cam.a = yaw; cam.p = -.12; magus.set(x, z, yaw); settle(); trail[0] = 1e9; follow(1 / 30); eyes(1, true); film.cut(); },
    /** back to the painting: he stands on the path, the camera in the painter's place */
    home() { powers.clear(); blaze.clear(); flames.clear(); change.clear(); things.mend(); loose.clear(); acts.clear(); fate.reset(); horde.clear(); act = null; coil = 0; used = 0; leg = 0; beat = 0; cam.mix = 0; cam.a = 1.427; cam.p = -.17; move = look = null; magus.gesture = magus.aim = null; for (const a of arm) a.k = 0; magus.set(...HOME); settle(); trail[0] = 1e9; marks.clear(); marks.update(HOME[0], HOME[1]); for (let i = 0; i < 9; i++) { const k = i * .66 + .5, side = i & 1, bend = Math.sin(k * .55) * .30; marks.step(HOME[0] - k * 1.0 + (side ? -.03 : .03), HOME[1] + bend + k * .10 + (side ? .13 : -.13), 1.62 + (side ? -.09 : .09), side, .95); marks.hem(HOME[0] - k, HOME[1] + bend + k * .10, .26); } for (const x of gusts.live) if (x) x.t = 9; follow(1 / 30); eyes(1, true); film.cut(); },
    update(dt) {
      t += dt; weather.gloom = hours.t; weather.update(dt); hours.update(dt); let gx = 0, gz = 0;
      if (auto) [gx, gz] = pilot(dt); else if (on) {
        let dx = move?.dx ?? 0, dy = move?.dy ?? 0, fast = false; if (keys.size) { const k = c => keys.has(c) ? 1 : 0, X = k('KeyD') - k('KeyA'), Y = k('KeyS') - k('KeyW'), l = len(X, Y); if (l) { dx = X / l * .85; dy = Y / l * .85; fast = keys.has('ShiftLeft'); } }
        const l = len(dx, dy), v = l < .12 ? 0 : fast || l > .93 ? RUN : WALK * smooth(.05, .6, l); if (v) { const x = dx / l, y = -dy / l, fx = Math.sin(cam.a), fz = Math.cos(cam.a); wx = (fx * y - fz * x) * v; wz = (fz * y + fx * x) * v; } else wx = wz = 0; gx = wx; gz = wz;
        if (look) { look.t += dt; if (!look.raised && look.t > .30 && look.far < 14) { look.raised = true; look.sx = look.sy = 0; raise(look.second); } }
      }
      const s = walker.s, deep = LEVEL - ground.height(s.x, s.z), pace = len(gx, gz); { // wading is slow; out of his depth he swims, and the river takes him along
        const swims = acts.swim > .5, k = swims ? (pace > 2.5 ? 1.45 : pace > .1 ? .85 : 0) / (pace || 1) * acts.surge() : deep > .05 ? 1 - .60 * Math.min(1, deep / .8) : 1; gx *= k; gz *= k; const f = water.flowAt(s.x, s.z), drift = deep > .25 ? (.12 + .60 * acts.swim) * Math.min(1, deep) : 0; magus.cloth.stream[0] = f[0] * .8; magus.cloth.stream[1] = f[1] * .8; if (drift) { const [x, z] = solids.block(s.x, s.z, s.x + f[0] * drift * dt, s.z + f[1] * drift * dt); s.x = x; s.z = z; } { const q = fate.pace * powers.by.gravity.weight(s.x, s.z); gx *= q; gz *= q; } if (acts.busy || fate.over || fate.kind === 'leg') gx = gz = 0; acts.update(dt, Math.min(1, pace / 3)); if (acts.busy) { const [x, z] = solids.block(s.x, s.z, s.x + acts.moved[0], s.z + acts.moved[1]); s.x = x; s.z = z; } } if (act?.kind === 'raise') { gx *= .35; gz *= .35; } faceFor = Math.max(0, faceFor - dt); const face = faceFor > 0 || act?.kind === 'raise' ? (act?.kind === 'cast' ? faceYaw : cam.a) : null;
      horde.on = (on && !auto && horde.want !== 0) || horde.want === 1; fate.nights = hours.nights; horde.update(dt, s, fate); { const h = Math.min(len(s.x - 80, s.z - 36), len(s.x - 99, s.z - 51), len(s.x - 106, s.z - 27), len(s.x - 84, s.z - 63), len(s.x - 94, s.z - 37)); let near = 99; for (const b of horde.list) if (b.state !== 'buried' && b.state !== 'wet' && b.state !== 'broken' && b.near < near && (hours.t > .4 || (b.seen && b.state !== 'sleep'))) near = b.near; fate.fear = Math.max(0, 1 - near / 9) * .55; sound.place(hours.t, near, s.speed > .4, Math.max(0, 1 - Math.max(0, ground.riverDist(s.x, s.z)) / 40), Math.max(0, 1 - h / 55), dt); } powers.update(dt, t, walker.s, cam.a); gestures(dt); magus.update(dt, gx, gz, face, solids.block); fate.update(dt, on); world(dt); heat(dt); follow(dt); eyes(dt);
    },
  };
}
