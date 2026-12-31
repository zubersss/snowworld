import * as THREE from 'three/webgpu';
import './app/look.css';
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
import { createSatchel } from './world/satchel.js';
import { createRounds } from './rounds.js';
import { len } from './len.js';
import * as phone from './app/phone.js';
import { kept, save } from './app/store.js';
import { createMenu, clock as spoken } from './app/menu.js';
import { createHud } from './app/hud.js';
import { createLessons } from './app/lessons.js';
import { createDeeds } from './app/deeds.js';
import { buzz } from './app/feel.js';
import { wayOf } from './app/texts.js';
import { ROBES, AURAS, lookOf, has } from './app/looks.js';
import { shop } from './app/shop.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(__TOOLS__ ? location.search || phone.facts.arguments : ''), canvas = document.querySelector('canvas'), errors = [], began = performance.now(), wait = ms => new Promise(r => setTimeout(r, ms));
const blind = q.has('blind');      // for the builder: everything but the picture
const note = m => { m = String(m).slice(0, 300); if (errors.length < 12 && !errors.includes(m)) errors.push(m); };
addEventListener('error', e => note(e.message)); addEventListener('unhandledrejection', e => note(e.reason?.message ?? e.reason));

// mode: load, home (the menu over the painting), view (he is out there), halt (time stands still), end (the run is over), test, away (nothing is drawn any more)
let mode = 'load', way = wayOf('road'), g, scene, camera, sky, light, ground, things, air, film, magus, water, mirror, weather, hours, view, governor, bench, play, gusts, powder, marks, change, flames, blaze, loose, gravityFx, discs, beasts, satchel, rounds, lessons, deeds, facts, loadSeconds, ready = false;
// what belongs to this run and to no other: id, whether he has stood up again, and what of it is already written into the records
let run = { id: '', risen: false, told: [0, 0, 0] };
let loadedOf = 0; const beats = { n: 0, at: 0, now: 0 };
const sound = createSound(), hud = createHud({ root: document.body, onpause: () => halt() });
const menu = createMenu({ root: document.body, tick: () => { sound.start(); sound.click(); buzz(6); }, on: { go: id => setOut(id), resume: run => goOn(run), unpause: () => unhalt(), leave: over => leave(over), rise: how => rise(how), wear: v => wear(v), changed: k => apply(k), test: () => self.valleyTest?.() } });

// ---- the run and the reason, should the game be stopped from outside ----------------------------------------------------------
const keeper = createKeeper({
  build: phone.facts.version ? `${phone.facts.version}.${phone.facts.build}` : /index-([\w-]+)\.js/.exec(import.meta.url)?.[1] ?? 'dev',
  state: () => !play || (mode !== 'view' && mode !== 'halt') ? undefined : play.fate.over && run.risen ? null : { ...run, used: { ...play.powers.used }, hard: Math.round(play.horde.t), fallen: play.fate.over, cause: play.fate.cause, way: way.id, x: play.magusAt.x, z: play.magusAt.z, yaw: play.cam.a, clock: hours.clock, life: play.fate.life, cap: play.fate.cap, time: play.fate.time, power: play.powers.power.id, size: play.powers.size, dead: play.horde.tally, rounds: rounds.keep() },
  yields: async () => { if (g?.over) return; keeper.bye('gave way to another copy'); g?.end(); mode = 'away'; sound.quiet(true); stopped('The valley is open somewhere else. Only one can run at a time.', 'Play here instead', phone.again); },
});
/** nothing more is drawn: one line, and one button */
function stopped(text, button, act) { hud.show(false); menu.hide(); const el = $('still'); el.hidden = false; el.classList.remove('gone'); el.innerHTML = '<div><p></p></div>'; el.querySelector('p').textContent = text; if (button) { const b = document.createElement('button'); b.textContent = button; b.onclick = act; el.firstChild.append(b); } }
/** The chip has stopped by itself: write down why, then start again where he stood. */
async function fallen(i) {
  if (g.over) return; g.over = true; const why = `${i.reason ?? '?'}: ${i.message ?? ''}`.slice(0, 280), played = mode === 'view' || mode === 'test'; note('device lost: ' + why); keeper.note('chip stopped');
  Object.assign(keeper.me, { rung: governor?.rung, hidden: document.hidden, dead: play?.horde.shown.length, hour: hours?.t }); if (played) keeper.fell(governor.rung, governor.list.length - 1); keeper.bye('lost ' + why); mode = 'away'; sound.quiet(true);
  if (keeper.me.falls > 2) return stopped('The picture has stopped three times. Please close other apps and games. The valley will start with a simpler way of drawing.', 'Go on', () => { keeper.simpler(); phone.again(); });
  stopped('One moment. The valley is coming back.'); while (document.hidden) await wait(300); await wait(400); phone.again();
}
addEventListener('pagehide', () => { keeper.bye('left'); g?.end(); }); addEventListener('pageshow', e => { if (e.persisted) phone.again(); });

// ---- the picture ----------------------------------------------------------------------------------------------------------------
const setView = () => { const [x, z] = view.eye; camera.position.set(x, view.y, z); camera.lookAt(view.at[0], view.atY, view.at[1]); camera.updateMatrixWorld(true); };
// a wide phone sees what the painting sees; a narrow one keeps the oak, the path and the hamlet
let lines = +(q.get('lines') ?? 1080); const size = () => { const w = innerWidth, h = innerHeight; if (!w || !h) return; g.renderer.setPixelRatio(Math.min(devicePixelRatio * (q.has('ss') ? +q.get('ss') : 1), lines / Math.min(w, h))); g.renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w > h ? view.fov : 58; camera.updateProjectionMatrix(); film.cut(); };
const D = new THREE.Vector3(), P = new THREE.Vector3();
let burned = 0; const him = { r: .26 };
/** first: everything there is gets drawn, seen or not, so that the chip learns it now and not in the middle of a fight */
function draw(first = false) {
  if (blind) return;
  change.draw(); const hidden = [];
  { const now = performance.now(), L = light.lamps, w = play.magusAt, B = L.bodies; B.length = 0; him.x = w.x; him.z = w.z; him.top = ground.height(w.x, w.z) + 1.75; B.push(him); for (const b of play.horde.shown) B.push(b); L.update(Math.min(.05, (now - burned) / 1000) * play.powers.world.pace, camera.position, hours.t); things.u.lamps.value = .45 + .55 * L.level; burned = now; }
  camera.getWorldDirection(D); D.y = 0; D.normalize(); const { x, z } = camera.position, fresh = light.shadow.follow(P.set(x, ground.height(x, z), z), D);
  things.choose(camera); ground.choose(camera); air.follow(camera); if (fresh) things.chooseCasters(camera.position); beasts.draw(); play.horde.draw(); magus.draw(camera);
  if (first) scene.traverse(o => { if (o.isLight) return; const e = o.geometry, none = e?.instanceCount === 0; hidden.push([o, o.visible, o.frustumCulled, none]); o.visible = true; o.frustumCulled = false; if (none) e.instanceCount = 1; });
  light.shadow.step(); mirror.draw(camera, film.size); film.render(); for (const [o, v, c, none] of hidden) { o.visible = v; o.frustumCulled = c; if (none) o.geometry.instanceCount = 0; }
}

// everything the game can show is drawn once behind the loading screen, or its first showing would make the phone stutter
async function prepare() {
  const look = async (x, z, yaw, act, n = 3) => { play.place(x, z, yaw); act?.(); for (let i = 0; i < n; i++) play.update(1 / 30); draw(); draw(); await wait(0); await g.rest(); keeper.step('prepare ' + ++seen); menu.loading(.8 + .2 * seen / 13); }, was = play.powers.power.id; let seen = 0;
  const P = play.powers; P.pick('wind'); await look(114, 44, -1.9, () => play.key(1), 24); play.let_go(); for (let i = 0; i < 6; i++) play.update(1 / 30); draw();
  P.pick('water'); await look(114, 44, -1.9, () => play.key(0), 14); play.let_go(); await look(114, 44, -1.9, () => play.key(1), 24); play.let_go(); for (let i = 0; i < 6; i++) play.update(1 / 30); draw(); P.clear();
  await look(114, 44, -1.9, () => P.kit.show(108, 42), 0); P.kit.clear();
  for (const at of [[4, 4, 4, 4, 11, 11, 11, 11], [25, 25, 25, 25, 45, 45, 45, 45]]) { await look(114, 44, -1.9, () => { play.horde.clear(); play.horde.ring(114, 44, -1.9, at); }, 2); } play.horde.clear(); play.horde.want = undefined;
  // fire, weight and light: one of each shape and glow, a dug place, and a place with another hour
  await look(114, 44, -1.9, () => { change.dig('warm', 106, 41, 2, 1); for (const k of [.1, -.1]) change.stamp(106, 41, 1, { melt: k }); P.pick('light'); play.tap(2); }, 4); const [x, , z] = camera.position.toArray(); flames.show(); P.strands.show(106, 42); P.by.water.ready(105, 42); P.blade.show(106, 1.4, 42); P.felled.show(); P.sigils.show?.(106, 42); beasts.show(106, 0, 42); loose.show(x - 6, z - 2); gravityFx.show(); discs.show(); satchel.show(107, 43); light.shadow.version++; draw(true); light.shadow.version++; hours.set(1); draw(true); hours.set(0); loose.lay(camera.position); gravityFx.hide(); P.blade.hide(); P.felled.hide(); P.strands.clear(); P.by.water.unready(); satchel.away();
  P.pick('wind'); await look(16, 37.5, .35, () => play.tap(0)); await look(-60, 30, 2.2); P.pick(was); play.home(); setView(); mirror.cut(); draw(); if (g.gpu) await g.renderer.backend.device.queue.onSubmittedWorkDone();
}
async function boot() {
  menu.loading(0, 'Snow is settling.'); await keeper.alone(); keeper.step('chip');
  try { g = await createGfx(canvas, { webgl: q.has('webgl') || keeper.plain || blind, context: __TOOLS__ && blind ? (await import('./test/blind.js')).noChip(canvas) : null, tiny: +(q.get('tiny') ?? 0) }); } catch (e) { note(e.message); return stopped(phone.app ? 'The valley needs an iPhone with iOS 26 or later.' : 'This browser could not start its 3D graphics.'); }
  g.onprogress = v => { loadedOf = Math.round(v * 100) / 100; menu.loading(v * .8); };
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, 1, .12, 18000);
  if (g.gpu) { const d = g.renderer.backend.device; d.lost.then(fallen); d.addEventListener('uncapturederror', e => note(e.error.message)); } else canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fallen({ reason: 'context lost' }); });
  keeper.step('valley'); sky = await createSky(g, scene); light = await createLight(g, sky); sky.u.sunDir.value = light.dir; marks = createMarks(g); change = createChange(g); gusts = createGusts(); weather = createWeather(); ground = await createGround(g, scene, sky, light, marks, change); change.of(ground); ground.change = change; things = await createThings(g, scene, sky, light, ground, gusts, weather); water = await createWater(g, scene, sky, light, ground, LEVEL, weather); mirror = createMirror(g, ground, things, LEVEL, water.mirror); 
  keeper.step('people'); view = things.place.view; film = createFilm(g, scene, camera, sky, light, ground, gusts, weather); hours = createHours({ sky, light, film }); hours.set(q.has('time') ? +q.get('time') : 0); magus = await createMagus(g, scene, sky, light, ground, film, LEVEL); const acts = await createActs(g, magus, ground, water, LEVEL), skins = await createSkins(g, scene, sky, light, ground, gusts, weather, magus.weave, KINDS), lib = await loadClips(g, 'assets/dead/motion'); powder = createPowder(scene, sky, light, ground, film, gusts); air = createAir(g, scene, sky, light, things, things.texOf.leaf[0], film, ground, gusts, weather); hours.also = t => { things.u.bare.value = .3 + .56 * t; things.u.pale.value = t; air.u.flake.value = 1 + .45 * t; }; hours.also(hours.t); const fx = createEffects({ scene, sky, light, ground, film, gusts, weather }), [sigils, emblems] = await Promise.all([createSigils({ g, light, ground, film }), loadEmblems(g)]); const strands = createStrands({ scene, sky, light, ground, film, gusts, things }), [blade, wyrm] = await Promise.all([createBlade({ g, scene, sky, light, ground, gusts }), createWyrm({ g, scene, sky, light, gusts, film })]); flames = createFlames({ scene, sky, light, ground, film, gusts, weather }); blaze = createBlaze({ ground, things, change, flames, light, weather, water, LEVEL }); const solids = light.lamps.solids = createSolids(things, ground); loose = createLoose({ things, ground, solids, scene, light, flames, skins, sound, water, LEVEL }); discs = createDiscs({ scene, gusts }); change.on(solids, LEVEL); gravityFx = createWeight({ scene, sky, light, ground, film, gusts, camera }); for (const [x, z] of things.dress.fires) blaze.hearth(x, ground.height(x, z) + .16, z); blaze.onsteam = (x, z, k) => { const c = camera.matrixWorld.elements, dx = x - camera.position.x, dz = z - camera.position.z, d = Math.sqrt(dx * dx + dz * dz) || 1; sound.sizzle(k, d, (dx * c[0] + dz * c[2]) / d); }; governor = createGovernor({ g, film, things }); governor.onset = i => { keeper.note('picture ' + i); crowd(); }; governor.top = keeper.top; satchel = createSatchel({ scene, light, ground, gusts }); play = createPlay({ root: $('pad'), camera, light, ground, things, magus, solids, gusts, powder, marks, sound, film, view, weather, water, hours, fx, sigils, strands, blade, wyrm, emblems, change, flames, blaze, loose, gravityFx, discs, acts, LEVEL, skins, lib, scene, sky, onend: ended }); beasts = play.beasts = await createBeasts({ g, scene, sky, light, skins, play, things, ground, weather, gusts, loose, powder, water, sound, camera, hours, blaze, time, marks, flames, LEVEL }); size(); play.home(); setView();
  rounds = createRounds({ things, ground, solids: play.solids, satchel, sound, buzz, fate: play.fate, horde: play.horde, hours }); rounds.event = told; play.horde.refuge = rounds.refuge; play.horde.homeAt = rounds.homeAt; lessons = createLessons({ hud, play, target: () => rounds.target }); deeds = createDeeds({ play, rounds, hours, felled: play.powers.felled });
  governor.choose(kept.set.picture, keeper.pace(kept.set.picture)); governor.limit(phone.heat(), phone.saver());
  if (q.has('scale')) { film.scale = +q.get('scale'); things.u.lod = +(q.get('lod') ?? 1); film.outScale = +(q.get('out') ?? 1); governor.step = () => {}; }
  facts = await g.facts(); film.follow(film.overlay); keeper.step('first picture'); apply('all'); draw(); if (!q.has('skip') && !blind) await prepare();
  loadSeconds = (performance.now() - began) / 1000; g.loaded(); if (__TOOLS__) await tools(); rounds.rest(); ready = true; keeper.step('ready'); requestAnimationFrame(tick); mode = 'home';
  if (keeper.straight) { goOn(kept.run); halt(); } else menu.home(); shop.refresh(); $('still').classList.add('gone'); setTimeout(() => { if ($('still').classList.contains('gone')) $('still').hidden = true; }, 1400);
}
/** for the builder's tests, never part of the released app: numbers on the glass, and the valley in the console's hands */
async function tools() {
  const { createTests } = await import('./test/tests.js');
  bench = createTests({ g, film, things, governor, camera, draw, play, magus, hours, weather, mirror, facts, errors, q, canvas, loadSeconds, setMode: v => { mode = v; }, home: () => { play.home(); setView(); mode = 'home'; menu.home(); }, hide: () => { menu.hide(); hud.show(false); }, resize: n => { const v = n ?? 1080; if (v !== lines && !q.has('lines')) { lines = v; size(); } } });
  Object.assign(self, { dbg: { shop, get run() { return run; }, g, scene, camera, sky, light, ground, things, air, film, magus, governor, play, gusts, powder, marks, change, flames, blaze, loose, gravityFx, discs, beasts, sound, water, mirror, weather, hours, satchel, rounds, lessons, deeds, menu, hud, kept, keeper, phone, THREE, errors, frame: draw, setView, go: setOut, goOn, halt, unhalt, leave, get mode() { return mode; } } });
}

// ---- the beat ---------------------------------------------------------------------------------------------------------------------
let was = 0, keptAt = 0, opened = 0, doing = '';
const tick = now => {
  requestAnimationFrame(tick); if (self.pause || g.over || (mode !== 'view' && mode !== 'home' && mode !== 'end') || document.hidden || (mode === 'end' && play.fate.t > 6) || !governor.due(now)) return;      // when he has lain there for a while the picture stands still, and so does everything in it
  const dt = Math.min(.05, (now - was) / 1000), a = performance.now(); was = now; step(dt); g.renderer.info.reset(); draw(); governor.sent(performance.now() - a); if (mode !== 'home' || menu.shown === 'home') governor.step(); hud.frame(now); beats.n++; if (now - beats.at > 2000) { beats.now = Math.round(beats.n * 1000 / (now - beats.at)); beats.at = now; beats.n = 0; }
  if (mode === 'view') { const m = play.moves.name && play.moves.part, d = m ? play.powers.power.id + ' ' + m : ''; if (d !== doing) { doing = d; if (d) keeper.note(d); } if (now - keptAt > 5000) { keptAt = now; if (now - opened > 120e3) keeper.me.falls = 0; if (now - opened > 45e3) keeper.settle(governor.mode, governor.rung); keeper.write(); } }
};
/** one step of the valley, and of what he is doing there */
function step(dt) {
  play.update(dt); if (mode !== 'view') { rounds.update(0, play.magusAt); return; }
  const w = dt * play.powers.world.pace, s = play.magusAt; rounds.update(w, { x: s.x, z: s.z, speed: s.speed }); deeds.update(w); lessons.update(dt, s.speed);
  hud.update(dt, { target: play.fate.over ? null : rounds.target, doses: rounds.doses, part: rounds.part, yaw: play.cam.a, him: s, fighting: play.fate.busy, time: play.fate.time, dead: play.horde.tally });
}
/** what happened on his round, in one line */
const NUMBER = ['No doses', 'One dose', 'Two doses', 'Three doses'];
const told = (what, d) => {
  if (what === 'given') { deeds.given(d); kept.given++; const n = rounds.doses; hud.say(`${d.name[0].toUpperCase() + d.name.slice(1)} is lit again.${n && rounds.doors.some(x => x.state === 'waits') ? ` ${NUMBER[n] ?? n + ' doses'} left.` : ''}`); }
  if (what === 'silent') hud.say(`${d.name[0].toUpperCase() + d.name.slice(1)} has gone silent.`); if (what === 'burns') hud.say('The lamps are burning down. They won’t hold much longer.'); if (what === 'fading') hud.say(`They can't wait much longer in ${d.name}.`);
  if (what === 'empty') hud.say(`The case is empty. Another courier was lost ${d.place}. Find what they carried.`, 8); if (what === 'found') { deeds.found(); hud.say('A full case. The fever is back, and the windows are dark again.', 7); }
  if (what === 'alone') hud.say('No one is left to carry it to. Stay alive as long as you can.', 8); keeper.write();
};

// ---- setting out, stopping, coming back ----------------------------------------------------------------------------------------------
/** a chip or a phone that is near its end gets a smaller crowd, and thinks less often about those far away */
function crowd() { if (!play || !governor) return; const left = governor.list.length - 1 - governor.rung, hot = phone.heat(); play.horde.limit = hot >= 3 ? 20 : hot >= 2 || left < 2 ? 26 : left < 4 ? 30 : 34; play.horde.thrift = hot >= 2 || left < 3 ? 1 : 0; }
/** what the player has set takes hold */
function apply(k) {
  if ((k === 'all' || k === 'robe' || k === 'aura') && play) dress();
  const S = kept.set, all = k === 'all', c = document.documentElement; if (all || k === 'sound') sound.volume = S.sound; if (all || k === 'bright') c.style.setProperty('--bright', S.bright); if (all || k === 'buttons') c.style.setProperty('--big', S.buttons); if (all || k === 'left') document.body.classList.toggle('left', S.left);
  if (k === 'picture' && governor) governor.choose(S.picture, keeper.pace(S.picture)); if (k === 'feel' && S.feel) buzz([20, 40, 30]);
}
function begin() { $('still').hidden = true; menu.hide(); hud.show(true); play.on = true; mode = 'view'; opened = performance.now(); was = opened; governor.quiet(); awake(true); sound.quiet(false); sound.start(); lessons.clear(); keeper.back(); keeper.step('play'); }
/** his coat and the colour of his magic. What came with Premium goes when Premium goes (a purchase that was given back) */
function dress() { const S = kept.set, r = lookOf(ROBES, S.robe), a = lookOf(AURAS, S.aura); magus.dress(has(r, kept, shop.premium) ? r : ROBES[0]); play.powers.aura = has(a, kept, shop.premium) && a.tint ? a : null; }
/** he turns round and stands in the lamplight, so that the robe can be seen */
function wear(on) { if (mode !== 'home') return; if (on) { hours.set(.72); play.on = false; play.place(61.6, 43.2, 1.9); play.cam.a = 1.9 + Math.PI + .5; play.cam.pose = { side: -1.45, far: 3.1 }; } else { play.cam.pose = null; play.home(); hours.set(0); setView(); } governor.quiet(); }
/** a new run. id: the way he chose, or null for the one he walked last */
function setOut(id) {
  way = wayOf(id ?? kept.lastWay); kept.lastWay = way.id; kept.run = null; kept.runs++; run = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), risen: false, told: [0, 0, 0] }; for (const k in play.powers.used) delete play.powers.used[k]; play.home(); rules(); hours.set(null); hours.restart(way.night ? 245 : 104); rounds.start(); rounds.on = true; deeds.start(); begin();
  if (kept.runs < 4) hud.say('Survive as long as you can. The lit doors of the valley hold them off for a while.', 7);
}
/** the run he left. One in which he fell opens where he lies, and he can still choose */
function goOn(r) {
  if (!r) return setOut(null); way = wayOf(r.way); run = { id: r.id ?? '', risen: !!r.risen, told: r.told ?? [0, 0, 0], cast: r.cast ?? {} }; play.home(); rules(); hours.set(null); play.place(r.x, r.z, r.yaw); hours.clock = r.clock; Object.assign(play.powers.used, r.used ?? {}); Object.assign(play.fate, { life: Math.max(.35, r.life), cap: Math.max(.35, r.cap), time: r.time, grace: 6 }); play.powers.pick(r.power); play.powers.setSize(r.size); play.horde.tally = r.dead ?? 0; play.horde.t = r.hard ?? r.time; rounds.take(r.rounds); rounds.on = true; deeds.start(); begin();
  if (r.fallen) { play.fate.lie(r.cause); ended(); }
}
const rules = () => { play.fate.hard = way.hurt; play.powers.noise.ears = way.ears; play.horde.hard = way.hard; weather.set(null); weather.always = way.storm ? { mist: .34, strength: .55 } : null; };
/** time stands still. Nothing is drawn, so the phone cools down */
function halt() { if (mode !== 'view' || play.fate.over) return; keeper.write(); mode = 'halt'; play.drop(); play.on = false; hud.show(false); sound.quiet(true); awake(false); keeper.step('halt'); menu.halt({ time: play.fate.time, dead: play.horde.tally, best: kept.best[way.id]?.time ?? 0, night: hours.t < .3 && hours.past === 0 ? 'not yet' : ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][hours.nights - 1] ?? hours.nights, homes: rounds.doors.map(d => [d.name, d.state]) }); }
function unhalt() { if (mode === 'halt') begin(); }
/** back to the painting. over: the run has ended */
function leave(over) { if (mode === 'halt') keeper.write(); mode = 'home'; play.on = false; play.home(); weather.always = null; setView(); rounds.rest(); hours.set(0); hud.show(false); awake(false); governor.quiet(); was = performance.now(); keeper.step('menu'); if (over) kept.run = null; save(); menu.home(); }
/** Writes into the records what this run has added since the last time. Safe to call again and again: told says what is in there already. */
function book() { const f = play.fate, now = [Math.round(f.time), play.horde.tally, hours.past], b = kept.best[way.id]; kept.total.time += now[0] - run.told[0]; kept.total.dead += now[1] - run.told[1]; kept.total.nights += now[2] - run.told[2]; run.told = now; kept.best[way.id] = { time: Math.max(b?.time ?? 0, now[0]), dead: Math.max(b?.dead ?? 0, now[1]), nights: Math.max(b?.nights ?? 0, now[2]), doses: Math.max(b?.doses ?? 0, rounds.given) }; for (const [id, n] of Object.entries(play.powers.used)) { const was = run.cast?.[id] ?? 0; kept.used[id] = (kept.used[id] ?? 0) + n - was; } run.cast = { ...play.powers.used }; }
/** He fell. The first time he may still stand up: until he has chosen, the run is kept as it is, even if the phone closes the game. */
function ended() {
  if (mode !== 'view') return; const f = play.fate, best = kept.best[way.id]?.time ?? 0, used = Object.entries(play.powers.used).sort((a, b) => b[1] - a[1])[0]?.[0]; book(); keeper.write(); mode = 'end'; hud.show(false); play.on = false; awake(false); if (run.risen) kept.run = null;
  const way2 = run.risen ? null : shop.premium ? 'premium' : phone.earned() && phone.earned() === run.id ? 'earned' : shop.ads ? 'ad' : null; if (!way2) kept.run = null;
  menu.end({ time: f.time, dead: play.horde.tally, nights: hours.past, best, record: Math.floor(f.time) > best && best > 0, cause: f.cause, power: used, way, feats: deeds.fresh, rise: way2, second: run.risen }); keeper.step('end'); save(); if (way2 === 'ad') shop.ready();
}
/** Standing up again: once in a run. That it is used up is written down before he stands, so nothing that happens in between can give it to him twice. */
function stand() { if (mode !== 'end' || run.risen || !play.fate.over) return false; run.risen = true; kept.total.risen++; phone.spent(run.id); if (kept.run) kept.run.risen = true; save(); begin(); play.rise(); hud.say('Five seconds. Nothing can touch you.', 4); keeper.write(); return true; }
let asking = false;
async function rise(how) {
  if (mode !== 'end' || run.risen || asking) return; if (how === 'premium') return shop.premium ? stand() : undefined; if (how === 'earned') return phone.earned() === run.id ? stand() : undefined;
  asking = true; const id = run.id; menu.waiting('One moment. The ad is on its way.', 'Never mind'); sound.quiet(true); const got = await shop.watch(id); asking = false; if (mode !== 'end' || run.id !== id) return; sound.quiet(false); governor.quiet();
  if (got === 'earned') return stand(); menu.waiting({ left: 'The ad was not watched to its end, so you stay down. You can try again.', none: 'There is no ad to show right now. You can try again in a moment.', offline: 'An ad needs the internet. Without it, only a new run is possible.', declined: 'Without your choice about ads, no ad can be shown.' }[got] ?? 'That did not work. You can try again.'); shop.ready();
}
let wake = null; const awake = async on => { if (phone.app) return phone.awake(on); try { if (on) wake ??= await navigator.wakeLock?.request('screen'); else { wake?.release?.(); wake = null; } } catch { /* not here */ } };

// ---- what the phone tells ----------------------------------------------------------------------------------------------------------------
phone.on('active', on => { if (!on) { halt(); if (mode === 'home' || mode === 'end') sound.quiet(true); } else { keeper.back(); if (mode === 'home' || mode === 'end') sound.quiet(false); governor?.quiet(); } }); phone.on('background', () => { halt(); keeper.bye('left'); save(); return true; });
phone.on('heat', () => { governor?.limit(phone.heat(), phone.saver()); crowd(); }); phone.on('saver', () => governor?.limit(phone.heat(), phone.saver())); phone.on('memory', () => { keeper.note('short of memory'); governor?.ease(); });
document.addEventListener('visibilitychange', () => { keeper.note(document.hidden ? 'hidden' : 'seen'); if (document.hidden) halt(); else { keeper.back(); governor?.quiet(); } });
let turned; addEventListener('resize', () => { clearTimeout(turned); turned = setTimeout(() => { if (ready && !g.over) { size(); if (mode === 'halt') draw(); } }, 120); }); addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault());

let answers = null; if (__TOOLS__) import('./test/probe.js').then(p => { answers = p.answers; p.probe(); });
let tourAt = null; if (__TOOLS__ && q.has('fall')) import('./test/tour.js').then(async t => { while (!self.dbg || mode !== 'home') await wait(500); t.fall({ d: self.dbg }); });
if (__TOOLS__ && q.has('tour')) import('./test/tour.js').then(async t => { tourAt = t.at; while (!self.dbg || mode !== 'home') await wait(500); t.tour({ d: self.dbg, posters: blind }).catch(e => note('tour: ' + e.message)); });
if (__TOOLS__ && phone.app) setInterval(() => phone.report({ tour: tourAt?.name, late: g?.made?.filter(x => x.startsWith('late')).slice(-12), answers, open: [...g?.open ?? []].slice(0, 20), screen: menu.shown, mode, dead: play?.horde.list.length, errors, facts, loadSeconds, step: keeper.me.step, loaded: loadedOf, fps: beats.now, gpu: !!navigator.gpu, secure: isSecureContext, rung: governor?.rung, picture: governor?.mode, sound: sound.state, at: play && [play.magusAt.x, play.magusAt.z], crumbs: keeper.me.crumbs, view: [innerWidth, innerHeight, devicePixelRatio] }), 2000);
boot().catch(e => { note(e.stack ?? e.message); console.error(e); if (!g?.over) stopped('The valley could not be opened.', 'Try again', phone.again); });
