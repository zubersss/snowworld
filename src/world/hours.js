// The hours of a run: it starts in the last light of the day and goes down into a night under a veiled moon. Whoever lives through that sees a short pale day, and the next night.
// Everything that knows the time is set from here: sky, sun or moon, baked light, haze, and how the picture is developed.
const DAY = { ambient: [.79, .905, 1.09], fill: 0, hollow: .14, ring: .10, tight: 9, tint: [.40, .60, .92], glow: .45, haze: .00062, far: 2.2, veil: .045, shadow: [.190, .172, .236], light: [1.0, .99, .97], sat: 1.18, contrast: 1.2, beam: [1, .82, .64], shafts: .00025, bloom: .07, calm: 0, mist: [.72, .77, .84], vignette: .20 };
const NIGHT = { ambient: [.88, .965, 1.02], fill: .046, hollow: 0, ring: .60, tight: 4.2, tint: [.80, .90, .98], glow: .35, haze: .00115, far: 1.2, veil: .06, shadow: [.022, .027, .040], light: [.90, .95, .98], sat: 1.0, contrast: 1.30, beam: [.80, .93, 1], shafts: .00030, bloom: .16, calm: .85, mist: [.80, .89, .95], vignette: .34 };
const START = 75, FALL = 165, NIGHT_LONG = 480, DAWN = 150, DAY_LONG = 210, ROUND = FALL + NIGHT_LONG + DAWN + DAY_LONG, STEP = 1 / 90;               // seconds of evening before the light begins to go, how long it takes, and how small the steps are

export function createHours({ sky, light, film }) {
  const L = sky.u, F = film.u; let t = 0, shown = -1, clock = 0, held = null;
  const at = k => { const a = DAY[k], b = NIGHT[k]; return Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * t) : a + (b - a) * t; };
  const apply = now => {
    shown = t; sky.blend(t); light.blend(t, now); light.u.ambient.value.set(...at('ambient')); L.tint.value.set(...at('tint')); L.glow.value = at('glow'); L.haze.value = at('haze'); L.far.value = at('far'); L.veil.value = at('veil'); L.calm.value = at('calm'); light.u.fill.value = at('fill'); light.u.hollow.value = at('hollow'); F.ring.value.set(at('ring'), at('tight'));
    F.shadow.value.set(...at('shadow')); F.light.value.set(...at('light')); F.sat.value = at('sat'); F.contrast.value = at('contrast'); F.beam.value.set(...at('beam')); F.shafts.value = at('shafts') * Math.min(1, Math.abs(t - .5) * 2.6); F.bloom.value = at('bloom'); F.mistTint.value.set(...at('mist')); F.vignette.value = at('vignette'); H.also?.(t);
  };
  const H = { also: null,
    get t() { return t; }, get clock() { return clock; }, set clock(v) { clock = v; this.update(0); if (held === null) { apply(true); film.cut(); } }, get nights() { return clock < START ? 1 : Math.floor((clock - START) / ROUND) + 1; },
    /** how many nights he has lived through: counted when the light comes back */
    get past() { const c = clock - START - FALL - NIGHT_LONG; return c < 0 ? 0 : Math.floor(c / ROUND) + 1; },
    /** Holds the hour (0 evening, 1 night), or null to let the night come by itself. */
    set(v) { held = v; if (v !== null) { t = v; apply(true); film.cut(); } },
    /** A new run starts in the evening again. */
    restart(at = 0) { clock = at; if (held === null && t !== 0) { t = 0; apply(true); film.cut(); } },
    update(dt) { light.step(); if (held !== null) return; clock += dt; const c = clock - START, p = c < 0 ? 0 : c % ROUND, x = c < 0 ? 0 : p < FALL ? p / FALL : p < FALL + NIGHT_LONG ? 1 : p < FALL + NIGHT_LONG + DAWN ? 1 - (p - FALL - NIGHT_LONG) / DAWN : 0; t = x * x * (3 - 2 * x); if (Math.abs(t - shown) >= STEP || (t !== shown && (t === 0 || t === 1))) apply(false); },
    apply,
  };
  return H;
}
