// What is kept between two times of playing: settings, records, the journal, and the run he is on. One object, written whole.
// In the iPhone app it lies in a file of the app's own (ios/MagusValley/SaveStore.swift); in a browser, in the browser's storage.
import * as phone from './phone.js';

const KEY = 'magus-valley', V = 1;
const FRESH = () => ({
  v: V,
  set: { picture: 'auto', sound: 1, feel: true, turn: 1, flip: false, left: false, shake: 1, buttons: 1, way: 'always', rate: false, tally: true, bright: 1, robe: 'valley', aura: 'own' },
  best: {},                                        // by the way he walks: { time, doses, nights, dead }
  total: { time: 0, dead: 0, nights: 0, risen: 0 }, used: {},      // over all runs; used: how often each power was cast
  runs: 0, given: 0, feats: {}, learnt: {}, run: null, phone: {},
});
/** Only what has the right shape is taken over, so an old or damaged file can never stop the game. */
const mend = (raw, like) => {
  if (Array.isArray(like) || like === null || typeof like !== 'object') return raw === undefined || (like !== null && typeof raw !== typeof like) || (typeof raw === 'number' && !Number.isFinite(raw)) ? like : raw;
  const out = { ...like }; if (raw && typeof raw === 'object' && !Array.isArray(raw)) for (const k of Object.keys(raw)) out[k] = k in like ? mend(raw[k], like[k]) : raw[k]; return out;
};
const read = () => { if (phone.app) return phone.kept; try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const first = read();
export const kept = mend(first?.v === V ? first : null, FRESH());
if (!['auto', 'smooth', 'fine'].includes(kept.set.picture)) kept.set.picture = 'auto';

let last = '', later = 0;
/** Writes it now, if anything is new. */
export const save = () => { clearTimeout(later); later = 0; const text = JSON.stringify(kept); if (text === last) return; last = text; if (phone.app) phone.keep(text); else try { localStorage.setItem(KEY, text); } catch { /* full or switched off */ } };
/** Writes it soon: many small changes become one. */
export const soon = () => { later ||= setTimeout(save, 400); };
/** Everything he has done is forgotten; how the game is set stays. */
export const forget = () => { const f = FRESH(); Object.assign(kept, f, { set: kept.set, phone: kept.phone }); save(); };
