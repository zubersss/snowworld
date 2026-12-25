// The hours of a run: it starts in the last light of the day and goes down into a night under a veiled moon.
// Everything that knows the time is set from here: sky, sun or moon, baked light, haze, and how the picture is developed.
const DAY = { ambient: [.79, .905, 1.09], fill: 0, ring: .10, tight: 9, tint: [.62, .77, .98], glow: .5, haze: .0010, veil: .05, shadow: [.190, .172, .236], light: [1.0, .99, .97], sat: 1.18, contrast: 1.2, beam: [1, .82, .64], shafts: .0005, bloom: .07, calm: 0, mist: [.92, .95, 1.03], vignette: .20 };
const NIGHT = { ambient: [1.18, 1.22, 1.26], fill: .040, ring: .24, tight: 4, tint: [.80, .90, .98], glow: .35, haze: .0014, veil: .10, shadow: [.022, .027, .040], light: [.90, .95, .98], sat: 1.06, contrast: 1.2, beam: [.80, .93, 1], shafts: .00022, bloom: .10, calm: .85, mist: [.80, .89, .95], vignette: .34 };
const START = 75, FALL = 165, STEP = 1 / 90;               // seconds of evening before the light begins to go, how long it takes, and how small the steps are

export function createHours({ sky, light, film }) {
  const L = sky.u, F = film.u; let t = 0, shown = -1, clock = 0, held = null;
  const at = k => { const a = DAY[k], b = NIGHT[k]; return Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * t) : a + (b - a) * t; };
  const apply = now => {
    shown = t; sky.blend(t); light.blend(t, now); light.u.ambient.value.set(...at('ambient')); L.tint.value.set(...at('tint')); L.glow.value = at('glow'); L.haze.value = at('haze'); L.veil.value = at('veil'); L.calm.value = at('calm'); light.u.fill.value = at('fill'); F.ring.value.set(at('ring'), at('tight'));
    F.shadow.value.set(...at('shadow')); F.light.value.set(...at('light')); F.sat.value = at('sat'); F.contrast.value = at('contrast'); F.beam.value.set(...at('beam')); F.shafts.value = at('shafts') * Math.min(1, Math.abs(t - .5) * 2.6); F.bloom.value = at('bloom'); F.mistTint.value.set(...at('mist')); F.vignette.value = at('vignette');
  };
  return {
    get t() { return t; },
    /** Holds the hour (0 evening, 1 night), or null to let the night come by itself. */
    set(v) { held = v; if (v !== null) { t = v; apply(true); film.cut(); } },
    /** A new run starts in the evening again. */
    restart() { clock = 0; if (held === null && t !== 0) { t = 0; apply(true); film.cut(); } },
    update(dt) { light.step(); if (held !== null) return; clock += dt; const x = Math.max(0, Math.min(1, (clock - START) / FALL)); t = x * x * (3 - 2 * x); if (Math.abs(t - shown) >= STEP || (t !== shown && (t === 0 || t === 1))) apply(false); },
    apply,
  };
}
