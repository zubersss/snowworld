// What the river shows of the world above it: a small second picture, taken from below the surface with the light far-away trees.
import { len } from '../len.js';
import * as THREE from 'three/webgpu';
import { createEcho } from './bundle.js';

export function createMirror(g, ground, things, LEVEL, u) {      // u: the water's own mirror settings (map, mat, on)
  const rt = new THREE.RenderTarget(8, 8, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), echo = [], P = new THREE.Vector3(), T = new THREE.Vector3(), U = new THREE.Vector3(); let on = 0, w = 0, h = 0, fresh = true;
  u.map.value = rt.texture; for (const m of ground.mirrored()) scene.add(m);
  const many = g.gpu ? createEcho(g, scene, things.many) : null, twin = o => { const m = new THREE.Mesh(o.geometry, o.material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.userData.fit = o.userData.fit; m.renderOrder = o.renderOrder; if (many && o.parent?.isBundleGroup) { many.group.add(m); return; } scene.add(m); echo.push([m, o]); };
  for (const L of things.lists) if (/^(rock|root|stump|idol|bush)/.test(L.kind)) for (const v of L.level) v.meshes.forEach(twin);
  for (const h of things.houses) h.group.forEach((o, i) => { twin(o); echo[echo.length - 1][1] = { get visible() { return h.group[Math.max(0, i - 1)].visible && i > 0 || (i === h.group.length - 1 && o.visible); } }; });      // one level simpler than seen directly
  const cards = things.mirrorCards(); scene.add(cards.mesh);
  return {
    rt, scene, twin, get on() { return on > .01; }, enabled: true, cut() { fresh = true; },
    /** Decides whether the river is close enough to need a mirror, and takes the picture. */
    draw(camera, size, dt = 1 / 30) {
      const p = camera.position; let near = 1e9; camera.getWorldDirection(T); const l = len(T.x, T.z) || 1; for (const d of [0, 8, 18, 30, 45]) near = Math.min(near, ground.riverDist(p.x + T.x / l * d, p.z + T.z / l * d) + d * .3); const want = this.enabled && near < 26 && p.y < 24 && p.y > LEVEL + .02 ? 1 : 0; on = fresh ? want : on + Math.max(-dt * 1.4, Math.min(dt * 1.4, want - on)); fresh = false; u.on.value = on; if (on <= .01) return;
      const a = Math.max(8, Math.round(size[0] * .5)), b = Math.max(8, Math.round(size[1] * .5)); if (a !== w || b !== h) rt.setSize(w = a, h = b);
      cam.fov = camera.fov + 5; cam.aspect = camera.aspect; cam.near = .15; cam.far = 900; cam.position.set(p.x, 2 * LEVEL - p.y, p.z); U.set(0, 1, 0).applyQuaternion(camera.quaternion); U.y *= -1; cam.up.copy(U).negate(); cam.lookAt(P.set(p.x + T.x, 2 * LEVEL - p.y - T.y, p.z + T.z)); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); u.mat.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      for (const [m, o] of echo) m.visible = o.visible; many?.trim(); cards.fill(camera);
      const r = g.renderer, was = r.getRenderTarget(), c = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(scene, cam); r.setRenderTarget(was); r.setClearColor(0, c);
    },
    cut() { fresh = true; },
  };
}
