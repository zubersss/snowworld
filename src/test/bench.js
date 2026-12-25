// Speed test. Two ways of measuring:
//  1. flat out: frames are queued back to back so the graphics chip never rests and runs at full clock.
//     Cost = time between finished frames. Needs no special timers and includes everything.
//  2. steady: 30 frames a second for 15 minutes, as in play, with the picture size adjusting itself.
const BASE = { scale: .75, msaa: 4, shadow: 2048, shafts: 0, bloom: false };
const FULL = { scale: .75, msaa: 4, shadow: 2048, shafts: 24, bloom: true, tris: 150000, draws: 110, trees: 26, grass: 20000, leaves: 40000, water: 256, bodies: 120 };
const T = (group, label, o) => ({ group, label, o });
export const PLAN = [
  T('Empty valley', 'as shown', {}),
  ...[.5, .65, 1].map(s => T('Picture size', `${Math.round(1080 * s)}p`, { scale: s })),
  T('Smooth edges', 'off', { msaa: 0 }),
  T('Sun shadow', 'off', { shadow: 0 }), T('Sun shadow', '1024', { shadow: 1024 }), T('Sun shadow', '4096', { shadow: 4096 }),
  ...[.25, .5, 1, 2].map(m => T('Triangles', `${m} million`, { tris: m * 1e6 })),
  ...[100, 200, 400].map(n => T('Separate objects', `${n}`, { draws: n })),
  ...[15, 30, 60].map(n => T('Autumn trees', `${n}`, { trees: n })),
  ...[10000, 20000, 40000].map(n => T('Grass clumps', `${n / 1000}k`, { grass: n, gpu: true })),
  ...[20000, 80000, 200000].map(n => T('Blown leaves', `${n / 1000}k`, { leaves: n, gpu: true })),
  ...[128, 256, 512].map(n => T('River grid', `${n} x ${n}`, { water: n, gpu: true })),
  ...[12, 24, 48].map(n => T('Light shafts', `${n} steps`, { shafts: n })),
  T('Bloom', 'on', { bloom: true }),
  T('Rich materials', 'half a million', { tris: 5e5, rich: true }),
  ...[100, 200, 400].map(n => T('Falling stones', `${n}`, { bodies: n })),
];
const wait = ms => new Promise(r => setTimeout(r, ms));
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, r2 = v => Math.round(v * 100) / 100;

export function createBench({ g, post, loads, sky, camera, setView, swayTo }) {
  const { renderer } = g, dev = g.gpu ? renderer.backend.device : null, gl = g.gpu ? null : renderer.backend.gl;
  let stop = false, hidden = false; document.addEventListener('visibilitychange', () => { if (document.hidden) hidden = true; });

  const finished = () => { // resolves when the chip has finished everything sent so far
    if (dev) return dev.queue.onSubmittedWorkDone();
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    return new Promise(r => { const f = () => { const v = gl.clientWaitSync(s, 0, 0); if (v === gl.TIMEOUT_EXPIRED) setTimeout(f, 1); else { gl.deleteSync(s); r(); } }; f(); });
  };
  let physics = 0;
  const frame = (dt, fresh) => { if (fresh) renderer._nodes.nodeFrame.update(); renderer.info.reset(); physics += loads.tick(dt); post.render(); };
  const timers = async () => { // the chip's own stopwatch, where the browser exposes it
    let sum = 0; for (const type of ['render', 'compute']) { try { await renderer.resolveTimestampsAsync(type); const p = renderer.backend.timestampQueryPool?.[type]; if (p?.timestamps?.size && p.frames?.length) { let t = 0; for (const v of p.timestamps.values()) if (v > 0 && v < 1000) t += v; sum += t / p.frames.length; } } catch { /* not offered on this phone */ } }
    return sum;
  };

  async function apply(o) {
    const c = { ...BASE, ...o };
    if (g.cut) { for (const k of ['tris', 'draws', 'trees', 'grass', 'leaves', 'bodies']) if (c[k]) c[k] = Math.ceil(c[k] * g.cut); if (c.shadow) c.shadow /= 8; if (c.water) c.water = 64; } // developer switch: check the flow on a slow machine
    if (sky.sun.castShadow !== !!c.shadow) sky.sun.castShadow = !!c.shadow;
    if (c.shadow) sky.sun.shadow.mapSize.set(c.shadow, c.shadow);
    const p = post.options; if (p.msaa !== c.msaa || p.shafts !== c.shafts || p.bloom !== c.bloom) post.build({ msaa: c.msaa, shafts: c.shafts, bloom: c.bloom });
    if (post.scale !== c.scale) post.setScale(c.scale);
    await loads.set(c);
  }
  async function flatOut(ms, settle = 450) {
    const need = g.quickMs ? 2 : 6; if (g.quickMs) settle = 0;
    for (let i = 0; i < 2; i++) { frame(1 / 30, true); await finished(); }             // builds shaders
    let batch = 1, inflight = [], stamps = [], cpu = [], n0 = 0, chip = [], t0 = performance.now(), measuring = false; physics = 0;
    const send = () => { const a = performance.now(); for (let i = 0; i < batch; i++) frame(1 / 30, true); cpu.push((performance.now() - a) / batch); const n = batch, p = finished().then(() => { inflight.splice(inflight.indexOf(p), 1); stamps.push([performance.now(), n]); }); inflight.push(p); };
    let lastYield = performance.now();
    while (!stop) {
      while (inflight.length < 2) send();
      await Promise.race(inflight);
      const now = performance.now(), k = stamps.length;
      if (!measuring) {
        if (k > 1) { const per = (stamps[k - 1][0] - stamps[k - 2][0]) / stamps[k - 1][1]; batch = Math.max(1, Math.min(12, Math.round(14 / Math.max(per, .5)))); }
        if (now - t0 > settle && k >= Math.min(4, need)) { measuring = true; stamps = stamps.slice(-1); cpu = []; physics = 0; n0 = 0; t0 = now; }
      } else if (now - t0 > ms && stamps.length >= need) break;
      if (now - lastYield > 60) { if (measuring) { const v = await timers(); if (v) chip.push(v); } await new Promise(r => requestAnimationFrame(r)); lastYield = performance.now(); }
      if (now - t0 > 20000) break;                                                       // a very slow device still gets an answer
    }
    await Promise.all(inflight);
    const frames = stamps.slice(1).reduce((s, x) => s + x[1], 0), span = stamps.at(-1)[0] - stamps[0][0], i = renderer.info.render;
    const sent = cpu.length * batch || 1;
    return { ms: r2(span / Math.max(1, frames)), chip: r2(avg(chip)), cpu: r2(avg(cpu)), physics: r2(physics / sent), tris: i.triangles, draws: i.drawCalls };
  }

  return {
    BASE, FULL, apply, flatOut, get hidden() { return hidden; }, halt() { stop = true; }, reset() { stop = false; hidden = false; },
    get stopped() { return stop; },

    async quick(plan, report, tell, save) {
      setView();
      for (let i = 0; i < plan.length && !stop; i++) {
        const t = plan[i]; if (t.o.gpu && !g.gpu) continue; if (report.skip?.includes(t.group + t.label)) continue;
        tell(t.group, i, plan.length); report.now = t.group + t.label; save(report, true);
        const row = { group: t.group, label: t.label };
        try { await apply(t.o); Object.assign(row, await flatOut(g.quickMs ?? 1300)); } catch (e) { row.error = String(e?.message ?? e).slice(0, 200); }
        report.tests.push(row);
      }
      report.now = null; save(report);
    },
    /** Everything at once, at four picture sizes: which size leaves room to spare? */
    async together(report, tell, save) {
      report.full = [];
      for (const s of [.5, .65, .8, 1]) { if (stop) break; tell('Everything together', report.full.length, 4); report.now = 'full' + s; save(report, true); try { await apply({ ...FULL, scale: s }); report.full.push({ scale: s, ...await flatOut(g.quickMs ?? 1800, 700) }); } catch (e) { report.full.push({ scale: s, error: String(e?.message ?? e).slice(0, 200) }); } }
      report.now = null; save(report);
    },
    async steady(minutes, report, tell, save) {
      const ok = (report.full ?? []).filter(f => f.ms && f.ms <= 21), start = ok.length ? ok.at(-1).scale : .5; let scale = start;
      await apply({ ...FULL, scale }); frame(1 / 30, true); await finished();
      const s = report.steady = { minutes, start, bins: [], probes: [] }, bin0 = () => ({ gaps: [], cpu: [], lag: [], phys: [], scales: [], chip: [] }); let bin = bin0();
      const t0 = performance.now(), battery = await navigator.getBattery?.().catch(() => null); s.battery0 = battery?.level ?? null; s.charging = battery?.charging ?? null;
      const probe = async () => { await apply({ ...FULL, scale: .65 }); const p = await flatOut(g.quickMs ?? 700, 250); s.probes.push({ t: Math.round((performance.now() - t0) / 1000), ms: p.ms }); await apply({ ...FULL, scale }); frame(1 / 30, true); await finished(); };
      report.now = 'steady'; await probe(); let nextProbe = 60, nextBin = 15, last = 0, lastRaf = 0, changed = performance.now(), skip = 6, busy = 0, calm = 0; const recent = [];
      while (!stop) {
        const now = await new Promise(r => requestAnimationFrame(r)); const el = (performance.now() - t0) / 1000; if (el >= minutes * 60) break;
        if (now - last < 1000 / 30 - 4.3) { lastRaf = now; continue; } const gap = now - last; last = now;
        swayTo(el); if (busy > 2) { bin.gaps.push(gap); continue; }                         // chip is 3 frames behind: this one is lost
        const a = performance.now(); physics = 0; frame(1 / 30, false); const cpu = performance.now() - a, sent = performance.now(); busy++;
        finished().then(() => { busy--; const lag = performance.now() - sent; bin.lag.push(lag); recent.push(lag); if (recent.length > 45) recent.shift(); });
        if (skip > 0) { skip--; continue; } bin.gaps.push(gap); bin.cpu.push(cpu); bin.phys.push(physics); bin.scales.push(scale);
        if (bin.gaps.length % 30 === 0) timers().then(v => v && bin.chip.push(v));
        const at = performance.now();                                                      // picture size follows the load, slowly
        if (recent.length > 40 && at - changed > 2500) { const m = pct(recent, .8); calm = m < 19 ? calm + 1 : 0; const to = m > 29 ? scale - .05 : calm > 240 ? scale + .05 : scale, c = Math.max(.5, Math.min(1, r2(to))); if (c !== scale) { scale = c; post.setScale(c); changed = at; recent.length = 0; calm = 0; skip = 4; } }
        if (el >= nextBin) { nextBin += 15; const g1 = bin.gaps; s.bins.push({ t: Math.round(el), fps: r2(1000 / avg(g1)), late: r2(g1.filter(x => x > 45).length / g1.length * 100), p95: r2(pct(g1, .95)), cpu: r2(avg(bin.cpu)), cpu95: r2(pct(bin.cpu, .95)), phys: r2(avg(bin.phys)), lag: r2(avg(bin.lag)), chip: r2(avg(bin.chip)), scale: r2(avg(bin.scales)), battery: battery?.level ?? null }); bin = bin0(); save(report); }
        if (el >= nextProbe) { nextProbe += 60; await probe(); last = performance.now(); skip = 8; recent.length = 0; }
        tell(el, minutes * 60, s, scale);
      }
      report.now = null; s.hidden = hidden; save(report);
    },
  };
}
export { avg, pct, wait };
