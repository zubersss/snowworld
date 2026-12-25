import * as THREE from 'three/webgpu';
import { createGfx } from './gfx.js';
import { createSky } from './world/sky.js';
import { createLight } from './world/light.js';
import { createGround } from './world/ground.js';
import { createThings } from './world/things.js';
import { createAir } from './world/air.js';
import { createFilm } from './film.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), canvas = document.querySelector('canvas'), errors = [], began = performance.now();
const note = m => { m = String(m).slice(0, 300); if (errors.length < 12 && !errors.includes(m)) errors.push(m); };
addEventListener('error', e => note(e.message)); addEventListener('unhandledrejection', e => note(e.reason?.message ?? e.reason));
let g, scene, camera, sky, light, ground, things, air, film, view, mode = 'load';
const setView = () => { const [x, z] = view.eye; camera.position.set(x, view.y, z); camera.lookAt(view.at[0], view.atY, view.at[1]); };
const size = () => { const w = innerWidth, h = innerHeight; if (!w || !h) return; g.renderer.setPixelRatio(Math.min(devicePixelRatio, 1080 / Math.min(w, h))); g.renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w > h ? view.fov : 62; camera.updateProjectionMatrix(); };
const D = new THREE.Vector3();
function frame() {
  camera.getWorldDirection(D); D.y = 0; D.normalize(); const c = light.shadow.follow(new THREE.Vector3(camera.position.x, ground.height(camera.position.x, camera.position.z), camera.position.z), D);
  things.choose(camera); if (c) { things.chooseCasters(camera.position); light.shadow.draw(); } film.render();
}
async function boot() {
  try { g = await createGfx(canvas, { webgl: q.has('webgl') }); } catch (e) { note(e.message); $('say').textContent = 'This browser could not start its 3D graphics. Please open the page in Chrome.'; return; }
  g.onprogress = v => { $('load').firstElementChild.style.width = v * 100 + '%'; };
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, 1, .12, 18000);
  if (g.gpu) g.renderer.backend.device.addEventListener('uncapturederror', e => note(e.error.message));
  sky = await createSky(g, scene); light = await createLight(g, sky); sky.u.sunDir.value.copy(light.dir); ground = await createGround(g, scene, sky, light); things = await createThings(g, scene, sky, light, ground); air = createAir(g, scene, sky, light, things, things.texOf.leaf[0]);
  view = things.place.view; film = createFilm(g, scene, camera, sky, light, ground); if (q.has('scale')) film.scale = +q.get('scale'); let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(size, 120); }); size(); setView();
  Object.assign(self, { dbg: { g, scene, camera, sky, light, ground, things, air, film, THREE, errors, frame, setView } }); self.loadSeconds = (performance.now() - began) / 1000; mode = 'idle'; $('start').hidden = true; let was = 0;
  const tick = now => { requestAnimationFrame(tick); if (self.pause || now - was < 29) return; was = now; g.renderer.info.reset(); frame(); self.frames = (self.frames ?? 0) + 1; }; requestAnimationFrame(tick);
}
boot().catch(e => { note(e.stack ?? e.message); $('say').textContent = 'Loading failed: ' + (e.message ?? e); console.error(e); });
