// Turns the numbers into plain sentences, two charts and a text to copy.
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, f1 = v => (Math.round(v * 10) / 10).toFixed(1);

export function judge(r) {
  const s = r.steady, bins = s?.bins ?? [], end = bins.slice(-12), base = r.tests.find(t => t.group === 'Empty valley')?.ms ?? 0, out = { base };
  if (end.length) Object.assign(out, { fps: avg(end.map(b => b.fps)), late: avg(end.map(b => b.late)), scale: avg(end.map(b => b.scale)), cpu: avg(end.map(b => b.cpu)), secs: bins.at(-1).t });
  if (s?.probes?.length > 1) out.slower = s.probes.slice(-3).reduce((a, p) => a + p.ms, 0) / s.probes.slice(-3).length / s.probes[0].ms - 1;
  out.done = s && out.secs >= s.minutes * 60 - 20; out.holds = out.fps >= 29.3 && out.late < 3; return out;
}
export function asText(r) {
  const j = judge(r), L = [`VALLEY SPEED TEST ${r.id}`, `${r.facts.api} | ${r.facts.gpu} | ${r.facts.view} x${r.facts.dpr} | timers ${r.facts.timers} | astc ${r.facts.astc}`, `load ${f1(r.loadSeconds ?? 0)} s | ${r.canvas}`];
  for (const t of r.tests) L.push(`${t.group} ${t.label}: ${t.error ? 'ERROR ' + t.error : `${t.ms} ms (chip ${t.chip}, cpu ${t.cpu}, phys ${t.physics}, ${Math.round(t.tris / 1000)}k tris, ${t.draws} draws)`}`);
  for (const t of r.full ?? []) L.push(`ALL @${t.scale}: ${t.error ? 'ERROR ' + t.error : `${t.ms} ms (chip ${t.chip}, cpu ${t.cpu}, ${Math.round(t.tris / 1000)}k tris, ${t.draws} draws)`}`);
  const s = r.steady; if (s) { L.push(`STEADY start ${s.start} battery ${s.battery0} charging ${s.charging} hidden ${s.hidden ?? false}`, 'probes ' + s.probes.map(p => `${p.t}s:${p.ms}`).join(' '), 't fps late% p95 cpu cpu95 lag chip scale batt'); for (const b of s.bins) L.push([b.t, b.fps, b.late, b.p95, b.cpu, b.cpu95, b.lag, b.chip, b.scale, b.battery].join(' ')); }
  if (r.stoppedAt) L.push('STOPPED DURING ' + r.stoppedAt); if (r.errors?.length) L.push('errors: ' + r.errors.join(' | ')); void j; return L.join('\n');
}

export function show(root, r, { saved, onWalk, onAgain }) {
  root.replaceChildren(); const j = judge(r), head = el('header');
  const title = j.fps == null ? 'The short test is done' : !j.done ? `Stopped after ${Math.floor(j.secs / 60)} min ${j.secs % 60} s` : j.holds ? 'It holds 30 frames a second' : `It ends at ${f1(j.fps)} frames a second`;
  head.append(el('h1', '', title));
  const notes = [];
  if (j.fps != null) notes.push(`Over the last ${j.secs >= 180 ? 'three minutes' : 'stretch'} it ran at ${f1(j.fps)} frames a second with ${f1(j.late)}% late frames, at a ${Math.round(1080 * j.scale)}p picture.`);
  if (j.slower != null) notes.push(j.slower > .04 ? `Heat made the graphics chip ${Math.round(j.slower * 100)}% slower than at the start.` : 'The graphics chip kept its full speed.');
  if (r.steady?.hidden) notes.push('The screen went off or the page was left during the test, so please run it again.');
  if (r.facts.api !== 'WebGPU') notes.push('This browser used the older WebGL2 path, so grass, leaves and river were not measured.');
  notes.push(saved ? 'The numbers are saved, so Claude can read them. Say “the test is done” in the chat.' : 'Press Copy and paste the numbers into the chat with Claude.');
  head.append(el('p', '', notes.join(' '))); root.append(head);

  const bar = el('div', 'row'), copy = el('button', 'main', 'Copy numbers'), walk = el('button', '', 'Walk around'), again = el('button', '', 'Test again');
  copy.onclick = async () => { const t = asText(r); try { await navigator.clipboard.writeText(t); copy.textContent = 'Copied'; } catch { const a = el('textarea'); a.value = t; a.readOnly = true; bar.after(a); a.select(); copy.textContent = 'Select and copy below'; } };
  walk.onclick = onWalk; again.onclick = onAgain; bar.append(copy, walk, again); root.append(bar);

  if (r.steady?.bins.length > 1) {
    const mins = r.steady.bins.map(b => b.t / 60);
    line(root, 'Frames a second over time', mins, r.steady.bins.map(b => b.fps), { min: 0, max: 36, goal: 30, unit: ' fps' });
    line(root, 'Picture height it could afford', mins, r.steady.bins.map(b => b.scale * 1080), { min: 400, max: 1100, unit: 'p' });
    line(root, 'Time to draw one full frame, flat out', r.steady.probes.map(p => p.t / 60), r.steady.probes.map(p => p.ms), { min: 0, max: Math.max(28, ...r.steady.probes.map(p => p.ms * 1.1)), goal: 24, unit: ' ms' });
  }
  const sec = el('section'); sec.append(el('h2', '', 'What each thing costs'), el('p', 'sub', `Milliseconds added to one frame. The empty valley alone takes ${f1(j.base)} ms, and the limit is 24 ms.`));
  const rows = r.tests.filter(t => t.group !== 'Empty valley' && !t.error).map(t => ({ ...t, add: t.group === 'Falling stones' ? t.physics : t.ms - j.base, cpuOnly: t.group === 'Falling stones' })), top = Math.max(1, ...rows.map(t => Math.abs(t.add)));
  let g = '', box, table = el('div', 'bars');
  for (const t of rows) { if (t.group !== g) { g = t.group; box = el('div', 'set'); table.append(box); box.append(el('h3', '', t.cpuOnly ? g + ' (game logic, limit 8 ms)' : g)); } const w = el('div', 'bar'), k = el('i'); k.style.width = Math.max(.6, Math.abs(t.add) / top * 100) + '%'; if (t.add < 0) k.className = 'less'; const tr = el('span', 'track'); tr.append(k); w.append(el('span', 'name', t.label), tr, el('span', 'val', (t.add < 0 ? '−' : '+') + f1(Math.abs(t.add)))); box.append(w); }
  sec.append(table); for (const t of r.tests.filter(t => t.error)) sec.append(el('p', 'sub', `${t.group} ${t.label} failed: ${t.error}`)); root.append(sec); root.scrollTop = 0;
}

function line(root, name, xs, ys, { min, max, goal, unit }) {
  const s = el('section', 'chart'), read = el('span', 'read'), h = el('h2', '', name); s.append(h, read); const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); s.append(svg); root.append(s);
  const mk = (t, a, x) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (x != null) e.textContent = x; svg.append(e); return e; };
  const idle = () => { read.textContent = `ends at ${Math.round(ys.at(-1) * 10) / 10}${unit}`; };
  const draw = () => {
    svg.replaceChildren(); const W = svg.clientWidth, H = 120, L = 34, R = 12, B = 20, X = v => L + (v - xs[0]) / Math.max(.01, xs.at(-1) - xs[0]) * (W - L - R), Y = v => 8 + (1 - (Math.min(max, Math.max(min, v)) - min) / (max - min)) * (H - 8 - B); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    for (const v of goal ? [min, goal] : [min, max]) { mk('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: v === goal ? 'goal' : 'grid' }); mk('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, Math.round(v)); }
    for (const v of [xs[0], xs.at(-1)]) mk('text', { x: X(v), y: H - 4, 'text-anchor': v === xs[0] ? 'start' : 'end' }, `${Math.round(v * 10) / 10} min`);
    mk('polyline', { points: xs.map((x, i) => `${X(x)},${Y(ys[i])}`).join(' '), class: 'line' }); const dot = mk('circle', { r: 4.5, class: 'dot', cx: X(xs.at(-1)), cy: Y(ys.at(-1)) }), cross = mk('line', { class: 'cross', y1: 4, y2: H - B, x1: -9, x2: -9 });
    svg.onpointermove = svg.onpointerdown = e => { const x = e.clientX - svg.getBoundingClientRect().left; let i = 0; xs.forEach((v, k) => { if (Math.abs(X(v) - x) < Math.abs(X(xs[i]) - x)) i = k; }); dot.setAttribute('cx', X(xs[i])); dot.setAttribute('cy', Y(ys[i])); cross.setAttribute('x1', X(xs[i])); cross.setAttribute('x2', X(xs[i])); read.textContent = `${Math.round(ys[i] * 10) / 10}${unit} at ${Math.round(xs[i] * 10) / 10} min`; };
    svg.onpointerleave = () => { cross.setAttribute('x1', -9); cross.setAttribute('x2', -9); idle(); };
  };
  idle(); const ro = new ResizeObserver(draw); ro.observe(svg);
}
