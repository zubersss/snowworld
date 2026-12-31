// What the hand feels. The game speaks in the browser's own way (milliseconds on, off, on ...); on an iPhone each stretch becomes a tap or a hum of fitting strength.
import * as phone from './phone.js';
import { kept } from './store.js';
export function buzz(p) {
  if (!kept.set.feel) return; const L = Array.isArray(p) ? p : [p];
  if (!phone.app) { try { navigator.vibrate?.(p); } catch { /* not on this phone */ } return; }
  const beats = []; let at = 0;
  L.forEach((ms, i) => { if (i % 2 === 0 && ms > 0) { const k = Math.min(1, .28 + ms / 75); beats.push([at / 1000, 0, k, Math.max(.15, .75 - ms / 110)]); if (ms > 26) beats.push([at / 1000, ms / 1000, k * .7, .2]); } at += ms; });
  phone.feel(beats);
}
