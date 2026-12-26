// Speed test of the finished view. First the chip is run hot, because a warm phone is the one that has to keep up.
// Then two measures: flat out (frames queued back to back, cost = time between finished frames), and steady play at 30 a second.
import { RUNGS, START } from '../governor.js';
const RIVER = [16, 37.5, .35], OPEN = [114, 44, -1.9], FIELD = [44, 50, .9], YARD = [104, 43, -1.2], BASE = { scale: .53, lod: .75, out: 1, shafts: true, fog: true, mirror: true, night: 0, mist: .25, wind: .7, hide: [], run: false, spot: null, power: null, send: false, dead: null }, T = (group, label, o) => ({ group, label, o });
export const PLAN = [
  T('The view', 'as shown', {}), T('Playing', 'running, casting', { run: true }), T('Weather', 'night', { night: 1 }), T('Weather', 'thick mist', { mist: 1 }), T('Weather', 'strong wind', { wind: 1.5 }), T('River', 'at the bank', { spot: RIVER }), T('River', 'no mirror', { spot: RIVER, mirror: false }), T('Powers', 'nothing cast', { spot: OPEN }), T('Powers', 'whirlwind', { spot: OPEN, power: 'wind', send: true }), T('Powers', 'falling water', { spot: OPEN, power: 'water' }), T('Powers', 'yard at night', { spot: YARD, night: 1 }), T('Powers', 'great fire', { spot: FIELD, night: 1, power: 'fire', size: 16 }), T('Powers', 'fire whirl', { spot: FIELD, night: 1, power: 'fire', size: 14, then: 'wind' }), T('Powers', 'gathered mass', { spot: FIELD, night: 1, power: 'gravity', size: 16 }), T('Powers', 'black hole', { spot: FIELD, night: 1, power: 'gravity', size: 4 }), T('Powers', 'small sun', { spot: OPEN, night: 1, power: 'light', size: 16 }), T('The dead', 'four close by', { spot: OPEN, dead: [3, 4, 5, 6] }), T('The dead', 'ten around', { spot: OPEN, dead: [3, 4, 6, 8, 10, 12, 15, 18, 22, 26] }), T('The dead', 'ten, night, mist', { spot: OPEN, night: 1, mist: 1, dead: [3, 4, 6, 8, 10, 12, 15, 18, 22, 26] }), ...[.4, .64, .77, 1].map(s => T('Picture size', `${Math.round(1080 * s)}p`, { scale: s })), T('Full-size finish', '900 lines', { out: .834 }), T('Full-size finish', '720 lines', { out: .667 }), ...[.5, 1, 1.5].map(l => T('Detail distance', `${l} x`, { lod: l })),
  T('Without', 'light shafts', { shafts: false }), T('Without', 'mist', { fog: false }), T('Without', 'grass, leaves', { hide: ['tussock', 'tuft', 'litter', 'fern', 'bush'] }), T('Without', 'near trees', { hide: ['hero', 'oak', 'ash', 'maple', 'fir'] }), T('Without', 'far trees', { hide: ['pictures'] }), T('Without', 'motes, smoke', { hide: ['air'] }), T('Without', 'the magus', { hide: ['magus'] }), T('Without', 'any things', { hide: ['hero', 'oak', 'ash', 'maple', 'fir', 'pictures', 'air', 'tussock', 'tuft', 'litter', 'fern', 'bush', 'rock', 'stick', 'root', 'stump'] }),
];
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }, avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, r2 = v => Math.round(v * 100) / 100;

export function createBench({ g, film, things, governor, camera, draw, play, magus, hours, weather, mirror, canvas }) {
  const { renderer } = g, dev = g.gpu ? renderer.backend.device : null, gl = dev ? null : renderer.backend.gl; let stop = false, hidden = false; document.addEventListener('visibilitychange', () => { if (document.hidden) hidden = true; });
  const finished = () => { if (dev) return dev.queue.onSubmittedWorkDone(); const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return new Promise(r => { const f = () => { const v = gl.clientWaitSync(s, 0, 0); if (v === gl.TIMEOUT_EXPIRED) setTimeout(f, 1); else { gl.deleteSync(s); r(); } }; f(); }); };
  const frame = (fresh, dt = 1 / 30) => { if (fresh) renderer._nodes.nodeFrame.update(); play.update(dt); renderer.info.reset(); draw(); };
  let stages = [];      // what each pass of a frame costs, in the order they are drawn
  const partsOf = () => { const by = {}; for (const a of stages) (by[a.length] ??= []).push(a); const L = Object.values(by).sort((a, b) => b.length - a.length)[0] ?? []; stages = []; return L.length ? L[0].map((_, i) => r2(L.reduce((s, a) => s + a[i], 0) / L.length)) : undefined; };
  const timers = async () => { try { await renderer.resolveTimestampsAsync('render'); const p = renderer.backend.timestampQueryPool?.render; if (p?.timestamps?.size && p.frames?.length) { const F = {}; for (const [k, v] of p.timestamps) { const f = /f(\d+)/.exec(k)?.[1]; if (v >= 0 && v < 1000) (F[f] ??= []).push(v); } for (const a of Object.values(F)) stages.push(a); let t = 0; for (const v of p.timestamps.values()) if (v > 0 && v < 1000) t += v; return t / p.frames.length; } } catch { /* not offered on this phone */ } return 0; };
  const apply = o => { const c = { ...BASE, ...o }; canvas(c.lines); film.scale = c.scale; film.outScale = c.out; things.u.budget = 1e9; film.o.shafts = c.shafts; things.u.lod = c.lod; things.hide(c.hide); magus.visible = !c.hide.includes('magus'); if (c.run !== !!play.auto || !c.run) { play.auto = null; play.home(); play.auto = c.run || null; }
    film.o.fog = c.fog; mirror.enabled = c.mirror; mirror.cut(); if (hours.t !== c.night) hours.set(c.night); weather.set({ mist: c.mist, strength: c.wind }); play.fate.safe = true; play.horde.want = c.dead === 'live' ? 1 : 0; if (c.spot) play.place(...c.spot); if (Array.isArray(c.dead)) play.horde.ring(...(c.spot ?? OPEN), c.dead, 'hunt'); play.powers.setSize(9); if (c.power) { play.powers.setSize(c.size ?? 9); for (const p of [c.power, c.then]) if (p) { play.let_go(); play.powers.pick(p); play.raise(); for (let i = 0; i < 60; i++) play.update(1 / 30); } if (c.send) play.send(-1, 0); } things.choose(camera, true); };
  async function flatOut(ms, settle = 500) {
    const need = g.quickMs ? 2 : 6; if (g.quickMs) settle = 0; for (let i = 0; i < 2; i++) { frame(true); await finished(); }
    let batch = 1, stamps = [], cpu = [], chip = [], t0 = performance.now(), on = false, yielded = t0; const fly = [];
    const send = () => { const a = performance.now(); for (let i = 0; i < batch; i++) frame(true); cpu.push((performance.now() - a) / batch); const n = batch, p = finished().then(() => { fly.splice(fly.indexOf(p), 1); stamps.push([performance.now(), n]); }); fly.push(p); };
    while (!stop) {
      while (fly.length < 2) send(); await Promise.race(fly); const now = performance.now(), k = stamps.length;
      if (!on) { if (k > 1) batch = Math.max(1, Math.min(12, Math.round(14 / Math.max((stamps[k - 1][0] - stamps[k - 2][0]) / stamps[k - 1][1], .5)))); if (now - t0 > settle && k >= Math.min(4, need)) { on = true; stamps = stamps.slice(-1); cpu = []; stages = []; t0 = now; } } else if (now - t0 > ms && stamps.length >= need) break;
      if (now - yielded > 60) { if (on) { const v = await timers(); if (v) chip.push(v); } await new Promise(r => requestAnimationFrame(r)); yielded = performance.now(); } if (now - t0 > 20000) break;
    }
    await Promise.all(fly); const n = stamps.slice(1).reduce((s, x) => s + x[1], 0), i = renderer.info.render; return { ms: r2((stamps.at(-1)[0] - stamps[0][0]) / Math.max(1, n)), chip: r2(avg(chip)), cpu: r2(avg(cpu)), parts: partsOf(), tris: i.triangles + (things.many?.tris ?? 0), draws: i.drawCalls + (things.many?.draws ?? 0) };
  }
  return {
    apply, halt() { stop = true; }, reset() { stop = hidden = false; }, get stopped() { return stop; },
    async warm(seconds, tell) { apply({}); const t0 = performance.now(); let el = 0; while (!stop && (el = (performance.now() - t0) / 1000) < seconds) { tell(el / seconds); for (let i = 0; i < 3; i++) frame(true); await finished(); await new Promise(r => requestAnimationFrame(r)); } },
    async quick(plan, report, tell, save) {
      for (let i = 0; i < plan.length && !stop; i++) { const t = plan[i]; if (report.skip?.includes(t.group + t.label)) continue; tell(t.group === 'Without' ? `Without ${t.label}` : t.group, i, plan.length); report.now = t.group + t.label; save(report, true); const row = { group: t.group, label: t.label }; try { apply(t.o); Object.assign(row, await flatOut(g.quickMs ?? 1500)); } catch (e) { row.error = String(e?.message ?? e).slice(0, 200); } report.tests.push(row); }
      report.now = null; save(report); apply({});
    },
    /** back to the game after a test */
    done() { apply({}); play.fate.safe = false; play.horde.want = undefined; },
    async steady(minutes, report, tell, save) {
      apply({ run: true, night: 1, dead: 'live' }); governor.set(START); const s = report.steady = { minutes, start: RUNGS[START][0], bins: [], probes: [] }, bin0 = () => ({ gaps: [], cpu: [], lag: [], scales: [], lods: [], chip: [] }), t0 = performance.now(), battery = await navigator.getBattery?.().catch(() => null); s.battery0 = battery?.level ?? null; s.charging = battery?.charging ?? null; let bin = bin0(), nextBin = 15, last = 0; report.now = 'steady';
      while (!stop) {
        const now = await new Promise(r => requestAnimationFrame(r)), el = (performance.now() - t0) / 1000; if (el >= minutes * 60) break; if (!governor.due(now)) continue; const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 30; if (last) bin.gaps.push(now - last); last = now;
        const a = performance.now(); frame(false, dt); bin.cpu.push(performance.now() - a); governor.sent(); governor.step(); bin.scales.push(film.scale); bin.lods.push(things.u.lod); bin.lag.push(governor.ms); if (bin.gaps.length % 30 === 0) timers().then(v => v && bin.chip.push(v));
        if (el >= nextBin) { nextBin += 15; const q = bin.gaps; s.bins.push({ t: Math.round(el), fps: r2(1000 / avg(q)), late: r2(q.filter(x => x > 45).length / q.length * 100), p95: r2(pct(q, .95)), cpu: r2(avg(bin.cpu)), cpu95: r2(pct(bin.cpu, .95)), lag: r2(avg(bin.lag)), chip: r2(avg(bin.chip)), scale: r2(avg(bin.scales)), lod: r2(avg(bin.lods)), battery: battery?.level ?? null }); bin = bin0(); save(report); }
        tell(el, minutes * 60, s, film.scale);
      }
      report.now = null; s.hidden = hidden; save(report);
    },
  };
}
