import * as THREE from 'three/webgpu';
import { createGfx } from './gfx.js';
import { createSky } from './world/sky.js';
import { createLand } from './world/land.js';
import { createPost } from './post.js';
import { createLoads } from './world/loads.js';
import { createControls } from './controls.js';
import { createBench, PLAN } from './test/bench.js';
import { show, asText } from './test/report.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), num = (k, d) => (q.get(k) ?? d).split(',').map(Number);
const canvas = document.querySelector('canvas'), errors = [], began = performance.now();
const note = m => { m = String(m).slice(0, 220); if (errors.length < 12 && !errors.includes(m)) errors.push(m); };
addEventListener('error', e => note(e.message)); addEventListener('unhandledrejection', e => note(e.reason?.message ?? e.reason));

// --- results kept on this phone, and in the page's own store when it has one ---------------------
const KEY = 'valley-run-1'; let last = null; try { last = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be off */ }
let db = null; Promise.resolve(self.claude?.use?.('db')).then(v => { db = v ?? null; if (last?.now) push({ ...last, stoppedAt: last.now }); }).catch(() => {});
let writing = false, queued = null, savedOk = false;
async function push(r) { if (!db) return; queued = r; if (writing) return; writing = true; while (queued) { const x = JSON.parse(JSON.stringify(queued)); queued = null; try { await db.doc('runs/' + x.id).set(x); savedOk = true; } catch (e) { savedOk = false; note('save: ' + (e?.message ?? e)); } } writing = false; }
const save = (r, small) => { r.errors = errors; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* full or off */ } if (!small) push(r); };

let g, scene, camera, sky, land, post, loads, bench, controls, mode = 'load', facts, loadSeconds;
const EYE = num('eye', '-75,3,30'), AT = num('at', '40,-6,75'), SUN = num('sun', '84,12');
const setView = () => { camera.position.set(EYE[0], land.height(EYE[0], EYE[2]) + EYE[1], EYE[2]); camera.lookAt(...AT); sky.follow(new THREE.Vector3(AT[0] * .6, 0, AT[2])); };
const swayTo = t => { const a = t / 15 * Math.PI * 2; setView(); camera.position.x += Math.sin(a) * 1.6; camera.position.z += Math.cos(a) * 1.2; camera.rotateY(Math.sin(a) * .16); camera.rotateX(Math.sin(a * 2) * .03); };
const size = () => { const w = innerWidth, h = innerHeight; if (!w || !h) return; g.renderer.setPixelRatio(Math.min(devicePixelRatio * (q.has('ss') ? +q.get('ss') : 1), 1080 / Math.min(w, h))); g.renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w > h ? 42 : 60; camera.updateProjectionMatrix(); };

async function boot() {
  try { g = await createGfx(canvas, { webgl: q.has('webgl') }); } catch (e) { note(e.message); $('say').textContent = 'This browser could not start its 3D graphics. Please open the page in Chrome.'; return; }
  g.onprogress = v => { $('load').firstElementChild.style.width = v * 100 + '%'; };
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(42, 1, .25, 4200);
  if (g.gpu) { const d = g.renderer.backend.device; d.lost.then(i => { note('device lost: ' + i.message); $('hud').firstElementChild.textContent = 'The graphics chip stopped. Reload the page to go on.'; }); d.addEventListener('uncapturederror', e => note(e.error.message)); }
  sky = await createSky(g, scene); land = await createLand(g, scene, sky); post = createPost(g, scene, camera, sky); sky.setSun(...SUN);
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(size, 120); }); size(); setView();
  loads = await createLoads(g, scene, land, sky, camera.position.clone(), new THREE.Vector3(...AT)); await loads.set(q.has('load') ? JSON.parse(q.get('load')) : {});
  if (q.has('quick')) g.quickMs = +q.get('quick') || 60; if (q.has('cut')) g.cut = +q.get('cut');
  bench = createBench({ g, post, loads, sky, camera, setView, swayTo }); controls = createControls($('pad'), camera, land); facts = await g.facts();
  Object.assign(self, { dbg: { g, scene, camera, sky, land, post, loads, bench, controls, THREE, asText } });
  loadSeconds = (performance.now() - began) / 1000; mode = 'idle'; let was = 0;
  const tick = now => { requestAnimationFrame(tick); if (mode !== 'idle' && mode !== 'walk') return; if (now - was < 1000 / (mode === 'walk' ? 60 : 30) - 4) return; const dt = Math.min(.05, (now - was) / 1000); was = now; if (mode === 'walk') { controls.update(dt); sky.follow(new THREE.Vector3(camera.position.x, 0, camera.position.z).addScaledVector(camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), 42)); } g.renderer.info.reset(); loads.tick(dt); post.render(); self.frames = (self.frames > 0 ? self.frames : 0) + 1; };
  requestAnimationFrame(tick); intro();
}
function intro() {
  $('load').hidden = true; $('go').hidden = false; const stoppedAt = last?.now;
  $('say').textContent = stoppedAt ? `The last test stopped during “${stoppedAt}”. The next one will skip it.` : 'The test takes 18 minutes: three to measure, then fifteen to see how heat slows the phone. Unplug the charger, close other apps and leave this page open.';
}
const full = async () => { try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* not allowed here */ } try { await screen.orientation.lock('landscape'); } catch { $('turn').classList.toggle('off', false); } };
let wake = null; const awake = async on => { if (!on) { wake?.release?.().catch(() => {}); wake = null; $('awake').pause(); return 'off'; } try { wake = await navigator.wakeLock.request('screen'); return 'lock'; } catch { try { await $('awake').play(); return 'video'; } catch { return 'none'; } } };
document.addEventListener('visibilitychange', () => { if (!document.hidden && mode === 'test') awake(true); });
const hud = (text, part) => { const h = $('hud'); h.firstElementChild.textContent = text; h.lastElementChild.firstElementChild.style.width = part * 100 + '%'; };
let fade; const corner = (label, fn) => { const c = $('corner'); c.hidden = !label; clearTimeout(fade); if (!label) return; c.textContent = label; c.onclick = fn; c.classList.remove('gone'); fade = setTimeout(() => c.classList.add('gone'), 3500); };
$('pad').addEventListener('pointerdown', () => { const c = $('corner'); if (c.hidden) return; c.classList.remove('gone'); clearTimeout(fade); fade = setTimeout(() => c.classList.add('gone'), 3000); });

async function test() {
  $('start').hidden = $('out').hidden = true; $('hud').hidden = false; hud('Getting ready', 0); full(); mode = 'test'; const kept = await awake(true); await new Promise(r => setTimeout(r, 900)); size(); bench.reset();
  const r = { v: 1, id: new Date().toISOString().replace(/[:.]/g, '-'), facts, loadSeconds, canvas: `${canvas.width}x${canvas.height}`, awake: kept, tests: [], skip: last?.now ? [...(last.skip ?? []), last.now] : [] }; last = null;
  corner('Stop', () => { bench.halt(); hud('Stopping', 0); });
  const names = (g, i, n) => hud(`${g}  ${i + 1} of ${n}`, i / n), mm = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; let shown = 0;
  const holding = (el, total, s, scale) => { if (performance.now() - shown < 500) return; shown = performance.now(); const b = s.bins.at(-1); hud(`${mm(el)} of ${mm(total)}   ${b ? b.fps.toFixed(1) + ' frames a second   ' : ''}${Math.round(1080 * scale)}p`, el / total); };
  try { const plan = q.has('only') ? PLAN.filter(t => q.get('only').split(',').some(k => t.group.startsWith(k))) : PLAN; await bench.quick(plan, r, names, save); if (!bench.stopped) await bench.together(r, names, save); if (!bench.stopped) await bench.steady(+(q.get('min') ?? 15), r, holding, save); } catch (e) { note(e.stack ?? e.message); }
  r.now = null; save(r); awake(false); corner(null); $('hud').hidden = true; await bench.apply({}); post.setScale(.8); setView(); mode = 'idle'; self.lastReport = r;
  for (let i = 0; i < 20 && db && (writing || queued); i++) await new Promise(k => setTimeout(k, 150));
  show($('out'), r, { saved: savedOk, onWalk: walk, onAgain: test }); $('out').hidden = false;
}
async function walk() { $('start').hidden = $('out').hidden = true; full(); await bench.apply({ shafts: 24, bloom: true, scale: .8 }); controls.on = true; mode = 'walk'; awake(true); corner('Menu', () => { controls.on = false; mode = 'idle'; awake(false); corner(null); setView(); $('start').hidden = false; intro(); }); }
$('test').onclick = test; $('walk').onclick = walk;
boot().catch(e => { note(e.stack ?? e.message); $('say').textContent = 'Loading failed: ' + (e.message ?? e); console.error(e); });
