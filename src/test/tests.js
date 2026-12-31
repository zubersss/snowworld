// The speed test, for the builder and for a phone that tries the game out (TestFlight). It is left out of the released app altogether.
import css from './report.css?inline';
import { createBench, PLAN } from './bench.js';
import { show, asText } from './report.js';
export function createTests({ g, film, things, governor, camera, draw, play, magus, hours, weather, mirror, facts, errors, q, canvas, loadSeconds, setMode, home, hide, resize }) {
  if (q.has('quick')) g.quickMs = +q.get('quick') || 60; const bench = createBench({ g, film, things, governor, camera, draw, play, magus, hours, weather, mirror, canvas: resize });
  const look = document.createElement('style'); look.textContent = css; document.head.append(look); const out = document.createElement('div'); out.id = 'out'; out.hidden = true; document.body.append(out); const mm = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  self.valleyTest = async () => {
    out.hidden = true; hide(); setMode('test'); const say = document.createElement('div'); say.id = 'testing'; document.body.append(say); const hud = t => { say.textContent = t; }; g.timed(true); play.on = false; play.home(); bench.reset(); let shown = 0; await new Promise(r => setTimeout(r, 300));
    const r = { v: 4, id: new Date().toISOString(), facts, loadSeconds, canvas: `${canvas.width}x${canvas.height}`, tests: [], errors }, save = () => {};
    try { await bench.warm(+(q.get('warm') ?? 25), p => hud(`Warming up ${Math.round(p * 100)}%`)); await bench.quick(PLAN, r, (n, i, k) => hud(`${n}, ${i + 1} of ${k}`), save); await bench.steady(+(q.get('min') ?? 5), r, (el, total, s, scale) => { if (performance.now() - shown < 500) return; shown = performance.now(); const b = s.bins.at(-1); hud(`${mm(el)} of ${mm(total)}${b ? `, ${b.fps.toFixed(1)} pictures a second` : ''}, ${Math.round(1080 * scale)} lines`); }, save); } catch (e) { r.errors.push(String(e.stack ?? e)); }
    say.remove(); bench.done(); g.timed(false); weather.set(null); self.lastReport = r; show(out, r, { saved: false, onWalk: () => { out.hidden = true; home(); }, onAgain: self.valleyTest }); out.hidden = false;
  };
  self.valleyReport = asText; if (location.hash === '#speedtest') setTimeout(self.valleyTest, 500); return bench;
}
