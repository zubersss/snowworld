// What all powers share: one button that opens them, where a cast lands, how wide it is, how long it was gathered, and the three ways to cast.
//   tap: quick.  hold: it builds up where he looks.  hold and slide: it is sent the way the thumb goes, and keeps listening to the thumb.
import { len } from '../len.js';
import { createWind } from './wind.js';
import { createWaterPower } from './water.js';
import { createFire } from './fire.js';
import { createGravity } from './gravity.js';
import { createLight } from './suns.js';
import { createMeetings } from './meet.js';
import { createNoise } from './noise.js';
import { LEVEL } from '../world/ground.js';

const HOW = {      // said once, the first time a power is picked
  wind: 'Tap: a gust. Hold: a whirlwind.\nHold, then slide: send it.',
  fire: 'Tap: a flash of flame. Hold: heat. Hold, then slide: a ball of fire.\nTap, then hold: put fires out.',
  water: 'Tap: a burst. Hold: falling water.\nHold, then slide: a wave.',
  gravity: 'Tap: a slam. Hold: gather a mass. Slide: lift, crush, push or throw.\nTap, then hold: a circle of other weight. Smallest size: a black hole.',
  light: 'Tap: a small sun. Hold: a larger one. Slide: send it.\nTap, then hold: a round of day in the night.',
};
const FULL = 2.4, MARK = .38, SMALL = 4, LARGE = 60;       // seconds to gather everything; from which part of it on a slide sends the whole thing; metres across
const ICON = { wind: '<path d="M4 11h15a4 4 0 1 0-4-4M4 17h21a4 4 0 1 1-4 4M4 23h9a3 3 0 1 1-3 3"/>', fire: '<path d="M16 3c1 6 8 9 8 16a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 4 3 5 1-4-1-8 1-13zM13 24a3 3 0 0 0 6 0c0-2-2-3-3-5-1 2-3 3-3 5z"/>', water: '<path d="M16 4c5 7 8 11 8 15.500a8 8 0 0 1-16 0C8 15 11 11 16 4zM12.500 20a3.600 3.600 0 0 0 3.300 3.500"/>', gravity: '<circle cx="16" cy="16" r="4"/><path d="M16 3v5M16 24v5M3 16h5M24 16h5M13.500 5.500 16 8l2.500-2.500M13.500 26.500 16 24l2.500 2.500M5.500 13.500 8 16l-2.500 2.500M26.500 13.500 24 16l2.500 2.500"/>', light: '<circle cx="16" cy="16" r="5"/><path d="M16 4v3M16 25v3M4 16h3M25 16h3M7.500 7.500l2.100 2.100M22.400 22.400l2.100 2.100M24.500 7.500l-2.100 2.100M9.600 22.400l-2.100 2.100"/>' }, NAME = { wind: 'Wind', fire: 'Fire', water: 'Water', gravity: 'Gravity', light: 'Light' };
export function createPowers(o) {
  const { root, camera, ground, gusts, weather, sound, fx, water, marks, buzz, shake, light } = o, noise = createNoise(weather, ground), flood = water.flood, S = { ...o, flood, noise, LEVEL, wall: (x0, y, z0, x1, z1) => o.solids.clear(x0, y, z0, x1, y, z1) < .5 }, by = S.by = {}, list = [createWind, createFire, createWaterPower, createGravity, createLight].map(f => { const p = f(S); return by[p.id] = p; }), meet = createMeetings(S); light.made.day = by.light.day;
  let tired = 0, rest = 0, now = list[0], size = 9, charge = 0, held = null, slid = null, show = 0, preview = 0, open = false; const a = { x: 0, z: 0, ax: 0, az: 0, dx: 0, dz: 1, up: 0, size, mark: MARK };
  /** The place on the ground he looks at, near enough to matter. */
  const aim = (s, yaw) => { const m = camera.matrixWorld.elements, fx = -m[8], fy = -m[9], fz = -m[10], l = len(fx, fz) || 1, p = camera.position, reach = 26 + size * .3; let d = 4; for (; d < reach + 5; d += .5) { const k = d / l; if (p.y + fy * k < ground.height(p.x + fx * k, p.z + fz * k)) break; } d = Math.max(4 + size * .22, Math.min(reach, d - len(p.x - s.x, p.z - s.z) * .9)); const back = len(p.x - s.x, p.z - s.z), wall = o.solids.house(s.x, s.z, Math.sin(yaw), Math.cos(yaw), t => p.y + fy / l * (t + back)); if (wall - .7 < d) d = Math.max(2.2 + Math.max(0, size - 12) * .25, wall - .7); a.up = fy / (len(fx, fy, fz) || 1); a.x = s.x; a.z = s.z; a.dx = Math.sin(yaw); a.dz = Math.cos(yaw); a.ax = s.x + a.dx * d; a.az = s.z + a.dz * d; a.size = size; };

  // --- the one button, and what it opens ----------------------------------------------------------------
  const el = document.createElement('div'); el.id = 'powers'; el.hidden = true; el.innerHTML = `<button id="power" aria-label="Powers"></button><div id="choose">${list.map(p => `<button data-id="${p.id}" aria-label="${NAME[p.id]}"><svg viewBox="0 0 32 32">${ICON[p.id]}</svg><span>${NAME[p.id]}</span></button>`).join('')}<label><span>Size</span><input type="range" min="0" max="100" value="30" aria-label="Size"><output></output></label></div>`; root.parentNode.insertBefore(el, root.nextSibling);
  const button = el.firstChild, panel = el.lastChild, slider = panel.querySelector('input'), say = panel.querySelector('output'); let fade;
  const calm = () => { clearTimeout(fade); el.classList.remove('faint'); fade = setTimeout(() => { if (!open) el.classList.add('faint'); }, 3500); };
  const setOpen = v => { open = v; el.classList.toggle('open', v); preview = v ? 1e9 : Math.min(preview, .6); calm(); };
  let chosen = null; const pick = id => { const p = list.find(x => x.id === id); if (p !== now) cancel(); now = p; button.innerHTML = `<svg viewBox="0 0 32 32">${ICON[id]}</svg>`; for (const b of panel.querySelectorAll('button')) b.classList.toggle('on', b.dataset.id === id); fx.ringU.tint.value.set(...now.tint); };
  const setSize = v => { size = Math.max(SMALL, Math.min(LARGE, v)); slider.value = Math.log(size / SMALL) / Math.log(LARGE / SMALL) * 100; say.textContent = Math.round(size) + ' m'; };
  button.onclick = () => setOpen(!open); panel.onclick = e => { const b = e.target.closest('button'); if (b) { pick(b.dataset.id); setOpen(false); buzz(10); chosen?.(b.dataset.id, HOW[b.dataset.id]); } }; slider.oninput = () => { setSize(SMALL * (LARGE / SMALL) ** (slider.value / 100)); calm(); };
  const cancel = () => { if (held) { now.release(0, a); now.end(); } held = slid = null; charge = 0; };
  pick('wind'); setSize(9);

  return {
    noise, list, by, a, set onpick(f) { chosen = f; }, pick, setSize, get size() { return size; }, get power() { return now; }, get charge() { return charge; }, get held() { return !!held; }, get slid() { return !!slid; }, get open() { return open; }, close() { if (open) setOpen(false); },
    show(v) { el.hidden = !v; if (v) calm(); else setOpen(false); },
    tap(s, yaw, k = 1) { aim(s, yaw); a.size = size * k * (1 - .6 * tired); const p = now.tap(a); tired = Math.min(1, tired + (now.cost ?? .16)); rest = 0; return p; },
    /** casting without a pause wears him out: each cast is weaker, until he has caught his breath */
    get tired() { return tired; },
    press(s, yaw, second = false) { if (held) cancel(); aim(s, yaw); held = { t: 0, second }; charge = 0; now.hold(a, second); },
    /** The thumb slides in this direction over the ground: the first time it lets the cast go, after that it leads it. */
    slide(dx, dz) { if (!held) return null; if (!slid) { slid = { dx, dz, kind: now.slide(charge, a, dx, dz) }; return slid.kind; } slid.dx = dx; slid.dz = dz; return null; },
    release() { if (!held) return; if (slid) now.end(); else now.release(charge, a); held = slid = null; charge = 0; },
    cancel, clear() { cancel(); tired = 0; for (const p of list) p.clear(); meet.clear(); flood.clear(); noise.level = 0; fx.ring(0, 0, 0, 1, 0); },
    update(dt, t, s, yaw) {
      rest += dt; if (rest > 1.1) tired = Math.max(0, tired - dt * .15);
      if (held) { if (!slid) { aim(s, yaw); held.t += dt * (1 - .5 * tired); tired = Math.min(1, tired + dt * .05 * (now.drain ?? 1)); rest = 0; charge = Math.min(1, held.t / FULL); now.grow(dt, charge, a); if (charge >= MARK && !held.told) { held.told = true; buzz(18); } } else { a.x = s.x; a.z = s.z; tired = Math.min(1, tired + dt * .10); rest = 0; now.steer(dt, slid.dx, slid.dz, a); } }
      if (preview > 0) { preview -= dt; if (!held) aim(s, yaw); } for (const p of list) p.update(dt, t); meet.update(dt); noise.update(dt, s.x, s.z, s.speed);
      const want = (held && !slid) || preview > 0 ? 1 : 0; show += (want - show) * Math.min(1, dt * (want ? 14 : 7)); fx.ringU.mark.value = MARK; fx.ring(show, a.ax, a.az, size / 2, held && !slid ? charge : 0, yaw + Math.PI); fx.update(dt);
    },
  };
}
