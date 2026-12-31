import * as THREE from 'three/webgpu';
import { createGfx } from './gfx.js';
import './world/warp.js';
import { createWyrm } from './powers/wyrm.js';
import { createSky } from './world/sky.js';
import { createLight } from './world/light.js';
import { createGround, LEVEL } from './world/ground.js';
import { createWater } from './world/water.js';
import { createMirror } from './world/mirror.js';
import { createThings } from './world/things.js';
import { createAir } from './world/air.js';
import { createWeather } from './world/weather.js';
import { createHours } from './world/hours.js';
import { createFilm } from './film.js';
import { createGovernor, START, RUNGS } from './governor.js';
import { createKeeper } from './keeper.js';
import { createMagus } from './magus/magus.js';
import { createActs } from './magus/acts.js';
import { createSkins } from './dead/skins.js';
import { loadClips } from './dead/poser.js';
import { KINDS } from './dead/horde.js';
import { createPlay } from './play.js';
import { createBeasts } from './beasts/beasts.js';
import { time } from './shared.js';
import { createSolids } from './magus/solids.js';
import { createMarks } from './magus/marks.js';
import { createChange } from './world/change.js';
import { createFlames } from './world/flames.js';
import { createBlaze } from './world/blaze.js';
import { createLoose } from './world/loose.js';
import { createWeight } from './powers/weight.js';
import { createDiscs } from './powers/suns.js';
import { createGusts, createPowder } from './world/gusts.js';
import { createEffects } from './powers/effects.js';
import { createSigils } from './powers/sigil.js';
import { createStrands } from './powers/strands.js';
import { loadEmblems } from './powers/pad.js';
import { createBlade } from './powers/blade.js';
import { createSound } from './sound.js';
import { createBench, PLAN } from './test/bench.js';
import { show, asText } from './test/report.js';
import * as phone from './app/phone.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search || phone.facts.arguments), canvas = document.querySelector('canvas'), errors = [], began = performance.now();
const note = m => { m = String(m).slice(0, 300); if (errors.length < 12 && !errors.includes(m)) errors.push(m); };
addEventListener('error', e => note(e.message)); addEventListener('unhandledrejection', e => note(e.reason?.message ?? e.reason));

// --- test results: kept on this phone, and in the page's own store when it has one -----------------
const KEY = 'overlook-run-2'; let last = null; try { last = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be off */ }
let db = null; Promise.resolve(self.claude?.use?.('db')).then(v => { db = v ?? null; if (last?.now) push({ ...last, stoppedAt: last.now }); }).catch(() => {});
let writing = false, queued = null, savedOk = false;
async function push(r) { if (!db) return; queued = r; if (writing) return; writing = true; while (queued) { const x = JSON.parse(JSON.stringify(queued)); queued = null; try { await db.doc('runs/' + x.id).set(x); savedOk = true; } catch (e) { savedOk = false; note('save: ' + (e?.message ?? e)); } } writing = false; }
const save = (r, small) => { r.errors = errors; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* full or off */ } if (!small) push(r); };

// how the game itself runs, one line for every half minute of play, kept beside the speed tests
let day = null, timedAt = 0; function diary(now, cpu) {
  if (!day || now - day.last > 5000) day = { r: { v: 1, kind: 'play', id: 'play-' + new Date().toISOString().replace(/[:.]/g, '-'), facts, loadSeconds, bins: [], errors }, from: now, t: now, last: now, n: 0, late: 0, cpu: 0, chip: 0, chips: 0, scale: 0, own: governor.hitches, falls: governor.falls };
  if (now - day.last > 45) day.late++; day.last = now; day.n++; day.cpu += cpu; day.scale += film.scale; const s = (now - day.t) / 1000; if (s < 30) return; const x = v => Math.round(v * 100) / 100; if (day.r.bins.length > 60) day.r.bins.splice(20, 1);
  day.r.bins.push({ t: Math.round((now - day.from) / 1000), fps: x(day.n / s), late: x(day.late / day.n * 100), cpu: x(day.cpu / day.n), scale: x(day.scale / day.n), rung: governor.rung, own: governor.hitches - day.own, falls: governor.falls - day.falls, lag: x(governor.ms), chip: day.chips ? x(day.chip / day.chips) : 0, parts: day.chips ? bench?.parts() : undefined, night: x(hours.t), dead: play.horde.shown.length, kt: Math.round((things.many?.tris ?? 0) / 1000) }); Object.assign(day, { t: now, n: 0, late: 0, cpu: 0, chip: 0, chips: 0, scale: 0, own: governor.hitches, falls: governor.falls }); if (!writing) push(day.r); if (now - day.from > 45e3 && play.fate && !q.has('scale')) keeper.pace = governor.rung;
}

// the run and the reason, should the game be stopped from outside
const wait = ms => new Promise(r => setTimeout(r, ms)), message = (say, button, fn) => { $('hud').hidden = $('hint').hidden = $('out').hidden = $('load').hidden = $('go').hidden = $('credit').hidden = true; corner(null); $('say').textContent = say; $('start').hidden = false; $('wide').textContent = say; $('upright').hidden = true; if (!button) return; const b = $('again'); b.hidden = false; b.textContent = button; b.onclick = fn; };
if (phone.app) setInterval(() => phone.report({ mode, errors, facts, loadSeconds, step: keeper.me.step, gpu: !!navigator.gpu, secure: isSecureContext, rung: governor?.rung, fps: self.drawn, sound: sound.state?.(), crumbs: keeper.me.crumbs }), 3000);
const reload = () => location.reload(), keeper = createKeeper({
  build: /index-([\w-]+)\.js/.exec(import.meta.url)?.[1] ?? 'dev',
  state: () => mode !== 'view' || !play ? undefined : play.fate.over ? null : { x: play.magusAt.x, z: play.magusAt.z, yaw: play.cam.a, clock: hours.clock, night: nightly, life: play.fate.life, cap: play.fate.cap, time: play.fate.time, power: play.powers.power.id, size: play.powers.size },
  yields: async () => { if (g?.over) return; keeper.bye('gave way to another copy'); g?.end(); mode = 'away'; sound.quiet(true); message('The valley is open somewhere else on this phone. Only one can run at a time.', 'Play here instead', reload); },
});
const stop = r => push({ ...r, kind: 'stop', id: 'stop-' + r.id, facts, errors, now: null });
/** The chip has stopped by itself: write down why, then start again where he stood. */
async function fallen(i) {
  if (g.over) return; g.over = true; const why = `${i.reason ?? '?'}: ${i.message ?? ''}`.slice(0, 280), played = mode === 'view' || mode === 'test'; note('device lost: ' + why); keeper.note('chip stopped');
  Object.assign(keeper.me, { rung: governor?.rung, lag: Math.round(governor?.ms ?? 0), hidden: document.hidden, dead: play?.horde.shown.length, hour: hours?.t, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) }); keeper.bye('lost ' + why); if (played) keeper.fell(governor.rung, RUNGS.length - 1); mode = 'away'; sound.quiet(true);
  message('The picture stopped. The valley is starting again.'); stop(keeper.me); for (let n = 0; n < 12 && db && (writing || queued); n++) await wait(150);
  if (keeper.me.falls > 2) return message('The graphics chip has stopped three times. Close other apps and games. The valley will start with a simpler way of drawing.', 'Start again', () => { keeper.simpler(); reload(); });
  while (document.hidden) await wait(300); reload(); await wait(6000); message('The picture stopped. Reload the page to go on. Your run is kept.', 'Reload', reload);
}
addEventListener('pagehide', () => { keeper.write(); keeper.bye('left'); g?.end(); }); addEventListener('pageshow', e => { if (e.persisted) reload(); });
let nightly = false, kept = 0, doing = ''; const watch = now => { const a = play.moves.name && play.moves.part, d = a ? play.powers.power.id + ' ' + a : ''; if (d !== doing) { doing = d; if (d) keeper.note(d); } if (now - kept > 5000) { kept = now; if (now - opened > 120e3) keeper.me.falls = 0; keeper.write(); } }; let opened = 0;

let g, scene, camera, sky, light, ground, things, air, film, magus, water, mirror, weather, hours, view, governor, bench, play, gusts, powder, marks, change, flames, blaze, loose, gravityFx, discs, beasts, facts, mode = 'load', loadSeconds;
const sound = createSound(), setView = () => { const [x, z] = view.eye; camera.position.set(x, view.y, z); camera.lookAt(view.at[0], view.atY, view.at[1]); camera.updateMatrixWorld(true); };
// a wide phone sees what the painting sees; a narrow one keeps the oak, the path and the hamlet
let lines = +(q.get('lines') ?? 1080); const size = () => { const w = innerWidth, h = innerHeight; if (!w || !h) return; g.renderer.setPixelRatio(Math.min(devicePixelRatio * (q.has('ss') ? +q.get('ss') : 1), lines / Math.min(w, h))); g.renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w > h ? view.fov : 58; camera.updateProjectionMatrix(); film.cut(); };
const D = new THREE.Vector3(), P = new THREE.Vector3();
let burned = 0; const him = { r: .26 };
function draw() {
  change.draw();
  { const now = performance.now(), L = light.lamps, w = play.magusAt, B = L.bodies; B.length = 0; him.x = w.x; him.z = w.z; him.top = ground.height(w.x, w.z) + 1.75; B.push(him); for (const b of play.horde.shown) B.push(b); L.update(Math.min(.05, (now - burned) / 1000) * play.powers.world.pace, camera.position, hours.t); things.u.lamps.value = .45 + .55 * L.level; burned = now; }
  camera.getWorldDirection(D); D.y = 0; D.normalize(); const { x, z } = camera.position, fresh = light.shadow.follow(P.set(x, ground.height(x, z), z), D);
  things.choose(camera); ground.choose(camera); air.follow(camera); if (fresh) things.chooseCasters(camera.position); light.shadow.step(); beasts.draw(); play.horde.draw(); magus.draw(camera); mirror.draw(camera, film.size); film.render();
}

// everything the game can show is drawn once behind the loading screen, or its first showing would make the phone stutter
async function prepare() {
  const look = async (x, z, yaw, act, n = 3) => { play.place(x, z, yaw); act?.(); for (let i = 0; i < n; i++) play.update(1 / 30); draw(); draw(); await wait(0); await g.rest(); keeper.step('prepare ' + ++seen); }, was = play.powers.power.id; let seen = 0;
  const P = play.powers; P.pick('wind'); await look(114, 44, -1.9, () => play.key(1), 24); play.let_go(); for (let i = 0; i < 6; i++) play.update(1 / 30); draw();
  P.pick('water'); await look(114, 44, -1.9, () => play.key(0), 14); play.let_go(); await look(114, 44, -1.9, () => play.key(1), 24); play.let_go(); for (let i = 0; i < 6; i++) play.update(1 / 30); draw(); P.clear();
  await look(114, 44, -1.9, () => P.kit.show(108, 42), 0); P.kit.clear();
  for (const at of [[4, 4, 4, 4, 11, 11, 11, 11], [25, 25, 25, 25, 45, 45, 45, 45]]) { await look(114, 44, -1.9, () => { play.horde.clear(); play.horde.ring(114, 44, -1.9, at); }, 2); } play.horde.clear(); play.horde.want = undefined;
  // fire, weight and light: one of each shape and glow, a dug place, and a place with another hour
  await look(114, 44, -1.9, () => { change.dig('warm', 106, 41, 2, 1); for (const k of [.1, -.1]) change.stamp(106, 41, 1, { melt: k }); P.pick('light'); play.tap(2); }, 4); const [x, , z] = camera.position.toArray(); flames.show(); P.strands.show(106, 42); P.by.water.ready(105, 42); P.blade.show(106, 1.4, 42); P.felled.show(); P.sigils.show?.(106, 42); beasts.show(106, 0, 42); loose.show(x - 6, z - 2); gravityFx.show(); discs.show(); light.shadow.version++; draw(); loose.lay(camera.position); gravityFx.hide(); P.blade.hide(); P.felled.hide(); P.strands.clear(); P.by.water.unready();
  P.pick('wind'); await look(16, 37.5, .35, () => play.tap(0)); await look(-60, 30, 2.2); P.pick(was); play.home(); setView(); mirror.cut(); draw(); if (g.gpu) await g.renderer.backend.device.queue.onSubmittedWorkDone();
}
async function boot() {
  await keeper.alone(); keeper.step('chip'); setTimeout(() => { const c = keeper.cut; if (c) push({ ...c, kind: 'stop', id: 'stop-' + c.id, facts, now: null }); }, 4000);;
  try { g = await createGfx(canvas, { webgl: q.has('webgl') || keeper.plain }); } catch (e) { note(e.message); $('say').textContent = 'This browser could not start its 3D graphics. Please open the page in Chrome.'; return; }
  g.onprogress = v => { $('load').firstElementChild.style.width = v * 100 + '%'; };
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, 1, .12, 18000);
  if (g.gpu) { const d = g.renderer.backend.device; d.lost.then(fallen); d.addEventListener('uncapturederror', e => note(e.error.message)); }
  keeper.step('valley'); sky = await createSky(g, scene); light = await createLight(g, sky); sky.u.sunDir.value = light.dir; marks = createMarks(g); change = createChange(g); gusts = createGusts(); weather = createWeather(); ground = await createGround(g, scene, sky, light, marks, change); change.of(ground); ground.change = change; things = await createThings(g, scene, sky, light, ground, gusts, weather); water = await createWater(g, scene, sky, light, ground, LEVEL, weather); mirror = createMirror(g, ground, things, LEVEL, water.mirror); 
  keeper.step('people'); view = things.place.view; film = createFilm(g, scene, camera, sky, light, ground, gusts, weather); hours = createHours({ sky, light, film }); hours.set(q.has('time') ? +q.get('time') : 0); magus = await createMagus(g, scene, sky, light, ground, film, LEVEL); const acts = await createActs(g, magus, ground, water, LEVEL), skins = await createSkins(g, scene, sky, light, ground, gusts, weather, magus.weave, KINDS), lib = await loadClips(g, 'assets/dead/motion'); powder = createPowder(scene, sky, light, ground, film, gusts); air = createAir(g, scene, sky, light, things, things.texOf.leaf[0], film, ground, gusts, weather); hours.also = t => { things.u.bare.value = .3 + .56 * t; things.u.pale.value = t; air.u.flake.value = 1 + .45 * t; }; hours.also(hours.t); const fx = createEffects({ scene, sky, light, ground, film, gusts, weather }), [sigils, emblems] = await Promise.all([createSigils({ g, light, ground, film }), loadEmblems(g)]); const strands = createStrands({ scene, sky, light, ground, film, gusts, things }), [blade, wyrm] = await Promise.all([createBlade({ g, scene, sky, light, ground, gusts }), createWyrm({ g, scene, sky, light, gusts, film })]); flames = createFlames({ scene, sky, light, ground, film, gusts, weather }); blaze = createBlaze({ ground, things, change, flames, light, weather, water, LEVEL }); const solids = light.lamps.solids = createSolids(things, ground); loose = createLoose({ things, ground, solids, scene, light, flames, skins, sound, water, LEVEL }); discs = createDiscs({ scene, gusts }); change.on(solids, LEVEL); gravityFx = createWeight({ scene, sky, light, ground, film, gusts, camera }); for (const [x, z] of things.dress.fires) blaze.hearth(x, ground.height(x, z) + .16, z); blaze.onsteam = (x, z, k) => { const c = camera.matrixWorld.elements, dx = x - camera.position.x, dz = z - camera.position.z, d = Math.sqrt(dx * dx + dz * dz) || 1; sound.sizzle(k, d, (dx * c[0] + dz * c[2]) / d); }; governor = createGovernor({ g, film, things }); governor.onset = i => keeper.note('picture ' + i); governor.top = keeper.top; let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(size, 120); }); play = createPlay({ root: $('pad'), camera, light, ground, things, magus, solids, gusts, powder, marks, sound, film, view, weather, water, hours, fx, sigils, strands, blade, wyrm, emblems, change, flames, blaze, loose, gravityFx, discs, acts, LEVEL, skins, lib, scene, sky, onend: () => { if (mode === 'view') again(); } }); beasts = play.beasts = await createBeasts({ g, scene, sky, light, skins, play, things, ground, weather, gusts, loose, powder, water, sound, camera, hours, blaze, time, marks, flames, LEVEL }); size(); play.home(); setView();
  if (keeper.pace !== null) governor.set(Math.min(RUNGS.length - 1, Math.max(3, keeper.pace - 1)));
  if (q.has('scale')) { film.scale = +q.get('scale'); things.u.lod = +(q.get('lod') ?? 1); film.outScale = +(q.get('out') ?? 1); governor.step = () => {}; } if (q.has('quick')) g.quickMs = +q.get('quick') || 60;
  bench = createBench({ g, film, things, governor, camera, draw, play, magus, hours, weather, mirror, canvas: n => { const v = n ?? 1080; if (v !== lines && !q.has('lines')) { lines = v; size(); } } }); facts = await g.facts(); film.follow(film.overlay); keeper.step('first picture'); draw(); if (!q.has('skip')) await prepare();
  Object.assign(self, { dbg: { g, scene, camera, sky, light, ground, things, air, film, magus, governor, bench, play, gusts, powder, marks, change, flames, blaze, loose, gravityFx, discs, beasts, sound, water, mirror, weather, hours, THREE, errors, get day() { return day; }, frame: draw, setView, asText } }); loadSeconds = (performance.now() - began) / 1000; mode = 'idle'; g.loaded(); keeper.step('ready'); let was = 0;
  const tick = now => { requestAnimationFrame(tick); if (self.pause || g.over || mode === 'test' || mode === 'load' || mode === 'away' || !governor.due(now)) return; const dt = Math.min(.05, (now - was) / 1000); was = now; const a = performance.now(), look = mode === 'view' && now - timedAt > 3000; if (look) { timedAt = now; g.timed(true); } play.update(dt); g.renderer.info.reset(); draw(); if (look) { bench.timers().then(v => { if (v && day) { day.chip += v; day.chips++; } }); g.timed(false); } const cpu = performance.now() - a;      /* one frame in ninety is timed on the chip itself, for the diary */ governor.sent(cpu); governor.step(); if (mode === 'view') { diary(now, cpu); watch(now); } self.drawn = (self.drawn ?? 0) + 1; };
  requestAnimationFrame(tick); intro();
}
function intro() {
  $('load').hidden = true; $('go').hidden = $('credit').hidden = $('upright').hidden = false; $('wide').textContent = 'The valley is made for a wide screen.'; const only = location.hash === '#speedtest'; document.body.classList.toggle('justtest', only); $('start').firstElementChild.textContent = only ? 'Speed test' : 'The overlook'; const run = !only && keeper.run; for (const b of ['open', 'open2']) $(b).textContent = run ? 'Go on' : 'Walk out'; $('night').textContent = run ? 'New run' : 'At night';
  $('say').textContent = only && !last?.now ? 'It takes about eight minutes. Unplug the charger, press Speed test and leave the page open. The result is saved by itself.' : last?.now ? `The last test stopped during “${last.now}”. The next one will skip it.` : run ? (keeper.cut ? 'The picture stopped, so the valley was started again. ' : '') + 'Your run is where you left it.' : 'Last light in the valley, and it is not empty. Night comes after four minutes. Noise draws them. If one gets hold of you, sweep your right thumb to break free. Seven powers are behind the round button above the three. Sound on, if you can.';
}
let upright = false; const full = async () => { try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* not allowed here */ } try { await screen.orientation.lock('landscape'); } catch { if (!upright) $('turn').classList.remove('off'); } };
let wake = null; const awake = async on => { if (!on) { wake?.release?.().catch(() => {}); wake = null; $('awake').pause(); return 'off'; } try { wake = await navigator.wakeLock.request('screen'); return 'lock'; } catch { try { await $('awake').play(); return 'video'; } catch { return 'none'; } } };
document.addEventListener('visibilitychange', () => { keeper.note(document.hidden ? 'hidden' : 'seen'); if (mode === 'view') keeper.write(); if (mode === 'view') sound.quiet(document.hidden); if (!document.hidden && (mode === 'test' || mode === 'view')) awake(true); });
const hud = (text, part) => { const h = $('hud'); h.firstElementChild.textContent = text; h.lastElementChild.firstElementChild.style.width = part * 100 + '%'; };
// the touch that brings the button up does not press it
let fade, armed = false; const corner = (label, fn) => { const c = $('corner'); c.hidden = !label; clearTimeout(fade); if (!label) return; c.textContent = label; armed = false; c.onpointerdown = () => { armed = true; }; c.onclick = e => { if (armed || !e.detail) fn(); }; c.classList.remove('gone'); fade = setTimeout(() => c.classList.add('gone'), 2500); };
const hint = [...$('hint').children], hush = i => hint[i].classList.add('gone'); let hinted;
$('pad').addEventListener('pointerdown', e => { if (mode === 'view') setTimeout(hush, 900, e.clientX < innerWidth / 2 ? 0 : 1); const c = $('corner'); if (c.hidden || (mode === 'view' && (e.clientY > innerHeight * .2 || e.clientX < innerWidth * .8))) return; armed = false; c.classList.remove('gone'); clearTimeout(fade); fade = setTimeout(() => c.classList.add('gone'), 4000); });

/** he died: the world begins again with him */
const again = () => { nightly = false; if (!q.has('time')) { hours.set(null); hours.restart(); } weather.set(null); play.home(); play.on = true; };
function openView(night) { const run = night?.clock === undefined ? null : night; night = nightly = run ? run.night : night === true; keeper.forget(); keeper.step('play'); opened = performance.now(); $('start').hidden = $('out').hidden = true; full(); awake(true); sound.start(); play.home(); if (!q.has('time')) { hours.set(night === true ? 1 : 0); if (night !== true) { hours.set(null); hours.restart(); } } weather.set(null); if (run) { play.place(run.x, run.z, run.yaw); if (!night && !q.has('time')) hours.clock = run.clock; Object.assign(play.fate, { life: Math.max(.35, run.life), cap: Math.max(.35, run.cap), time: run.time, grace: 6 }); play.powers.pick(run.power); play.powers.setSize(run.size); } play.on = true; mode = 'view'; $('hint').hidden = false; hint.forEach(h => h.classList.remove('gone')); clearTimeout(hinted); hinted = setTimeout(() => { hush(0); hush(1); }, 9000); corner('Menu', () => { $('hint').hidden = true; play.on = false; play.home(); sound.quiet(true); mode = 'idle'; keeper.forget(); keeper.step('menu'); if (!q.has('time')) hours.set(0); awake(false); corner(null); $('start').hidden = false; intro(); }); }
async function test() {
  $('start').hidden = $('out').hidden = true; $('hud').hidden = false; hud('Eight minutes. Unplug the charger, leave the page open', 0); full(); mode = 'test'; keeper.forget(); keeper.step('test'); g.timed(true); const kept = await awake(true); await new Promise(r => setTimeout(r, 900)); size(); play.on = false; play.home(); bench.reset();
  const r = { v: 3, stage: 10, id: new Date().toISOString().replace(/[:.]/g, '-'), facts, loadSeconds, canvas: `${canvas.width}x${canvas.height}`, awake: kept, tests: [], skip: last?.now ? [...(last.skip ?? []), last.now] : [] }; last = null; corner('Stop', () => { bench.halt(); hud('Stopping', 0); });
  const mm = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; let shown = 0;
  try {
    await bench.warm(+(q.get('warm') ?? 25), p => hud('Warming the chip up', p)); if (!bench.stopped) await bench.quick(PLAN, r, (n, i, k) => hud(`${n}  ${i + 1} of ${k}`, i / k), save);
    if (!bench.stopped) await bench.steady(+(q.get('min') ?? 5), r, (el, total, s, scale) => { if (performance.now() - shown < 500) return; shown = performance.now(); const b = s.bins.at(-1); hud(`${mm(el)} of ${mm(total)}   ${b ? b.fps.toFixed(1) + ' frames a second   ' : ''}${Math.round(Math.min(lines, 1080) * scale)}p`, el / total); }, save);
  } catch (e) { note(e.stack ?? e.message); }
  r.now = null; save(r); awake(false); corner(null); $('hud').hidden = true; bench.done(); g.timed(false); weather.set(null); governor.set(START); play.home(); mode = 'idle'; self.lastReport = r;
  for (let i = 0; i < 20 && db && (writing || queued); i++) await new Promise(k => setTimeout(k, 150)); show($('out'), r, { saved: savedOk, onWalk: () => openView(), onAgain: test }); $('out').hidden = false;
}
$('test').onclick = test; $('open').onclick = () => openView(keeper.run); $('night').onclick = () => openView(!keeper.run); for (const [b, f] of [['test2', test], ['open2', () => openView(keeper.run)]]) $(b).onclick = () => { upright = true; $('turn').classList.add('off'); f(); }; addEventListener('hashchange', () => { if (mode === 'idle' && !$('start').hidden) intro(); });
boot().catch(e => { note(e.stack ?? e.message); if (g?.over) return; $('say').textContent = 'Loading failed: ' + (e.message ?? e); console.error(e); });
