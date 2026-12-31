// The phone round the game. In the iPhone app a small Swift host (ios/MagusValley) stands behind this; in a browser the browser's own means are used where it has any.
const host = self.webkit?.messageHandlers?.valley ?? null, told = self.valleyPhone ?? {}, ears = {};
const send = m => { try { host?.postMessage(m); } catch { /* the host is going away */ } };
/** is this the iPhone app? */
export const app = !!host;
export const facts = told;
/** what was kept when the app was last open */
export const kept = told.kept ?? null;
/** on('heat', f): heat 0..3, saver (low power mode), memory (the phone asks for some back), active (in front), background (leaves for good, perhaps) */
export const on = (what, f) => { (ears[what] ??= []).push(f); };
self.valleyHears = (what, value) => { if (what === 'heat' || what === 'saver') told[what] = value; let r = null; for (const f of ears[what] ?? []) r = f(value) ?? r; return r; };
export const heat = () => told.heat ?? 0, saver = () => !!told.saver;
/** writes the whole of what is kept, as text */
export const keep = text => send({ what: 'keep', text });
/** keeps the screen from going dark */
export const awake = on => send({ what: 'awake', on });
/** beats: [start s, length s (0 is a tap), strength, sharpness] */
export const feel = beats => send({ what: 'feel', beats });
/** opens the page afresh */
export const again = () => { if (host) send({ what: 'again' }); else location.reload(); };
/** for the tests only: what the game knows of itself, for the builder to read */
export const report = o => send({ what: 'report', text: JSON.stringify(o) });
