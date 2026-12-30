// Space, really bent. The land keeps its true places; what changes is where they are drawn. Along one line that begins before his feet the ground is drawn together (a bend: the far side comes to him)
// or drawn out (a stretch), and whatever stands on it goes along: snow, trees, houses, the dead. Who walks there covers more or less ground with each step by exactly as much, so his eyes and his feet agree.
// Every material of the valley is put on the screen by the same last step, so it is said once, here.
import * as THREE from 'three/webgpu';
import { Fn, vec3, vec4, If, dot, smoothstep, abs, positionLocal, modelWorldMatrix, cameraProjectionMatrix, cameraViewMatrix, positionView } from 'three/tsl';
import { uniform } from '../shared.js';

const A = uniform(new THREE.Vector4(0, 0, 0, 1)), B = uniform(new THREE.Vector4(0, 1, 0, 6)), C = uniform(new THREE.Vector4(0, 0, 0, 0)), on = uniform(0);      // A: where it begins, which way. B: from, to (metres along it), how far it is drawn, how wide. C: how far he himself is drawn (x, y, z)
const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** how far a place is drawn along the line, and up or down */
const drawnTo = Fn(([p]) => {
  const d = p.xz.sub(A.xy), s = dot(d, A.zw).toVar(), q = abs(d.x.mul(A.w).sub(d.y.mul(A.z))), wide = B.w.add(s.max(0).mul(.55)), w = smoothstep(wide.mul(2.1), wide, q).toVar(), t = smoothstep(B.x, B.y, s).toVar(), go = B.z.mul(t).mul(w).toVar();
  return vec3(A.z.mul(go), t.mul(t.oneMinus()).mul(4).mul(B.z).mul(-.075).mul(w), A.w.mul(go));      // a bend heaves the ground up like a rug pushed together; a stretch lets it sag
});
{ const plain = THREE.NodeMaterial.prototype.setupModelViewProjection; THREE.NodeMaterial.prototype.setupModelViewProjection = function (builder) {
  if (this.still || this.isSpriteNodeMaterial) return plain.call(this, builder);
  return Fn(() => { const at = positionView.toVar(); If(on.greaterThan(.5), () => { const p = modelWorldMatrix.mul(positionLocal).xyz.toVar(); at.addAssign(cameraViewMatrix.mul(vec4(drawnTo(p).sub(C.xyz), 0)).xyz); }); return cameraProjectionMatrix.mul(vec4(at, 1)); })();
}; }

/** where something is seen, for whoever asks what stands before it */
export const bentPlace = p => p.add(Fn(() => { const o = vec3(0).toVar(); If(on.greaterThan(.5), () => { o.assign(drawnTo(p).sub(C.xyz)); }); return o; })());

const at = (x, z, o) => { const a = A.value, b = B.value, X = x - a.x, Z = z - a.y, s = X * a.z + Z * a.w, q = Math.abs(X * a.w - Z * a.z), wide = b.w + Math.max(0, s) * .55, w = 1 - ss(wide, wide * 2.1, q), t = ss(b.x, b.y, s); o[0] = b.z * t * w; o[1] = t * (1 - t) * 4 * b.z * -.075 * w; const u = Math.max(0, Math.min(1, (s - b.x) / (b.y - b.x))); o[2] = 6 * u * (1 - u) / (b.y - b.x) * b.z * w; o[3] = s; return o; }, tmp = [0, 0, 0, 0];
export const warp = {
  /** the bend that is there now, or null: x, z where it begins; dx, dz; from, to; much (metres; less than nothing draws it nearer); wide */
  now: null,
  /** only the picture itself is bent, never the shadows' or the mirror's own pictures */
  picture(v) { on.value = v && warp.now && Math.abs(warp.now.much) > .01 ? 1 : 0; },
  set(w, x, z) { warp.now = w; if (!w) { B.value.z = 0; C.value.set(0, 0, 0, 0); return; } A.value.set(w.x, w.z, w.dx, w.dz); B.value.set(w.from, w.to, w.much, w.wide); at(x, z, tmp); C.value.set(w.dx * tmp[0], tmp[1], w.dz * tmp[0], 0); },
  /** how much ground a step along the line covers here: more than 1 in a bend, less in a stretch */
  pace(x, z) { if (!warp.now) return 1; at(x, z, tmp); return Math.max(.08, Math.min(2.6, 1 / Math.max(.05, 1 + tmp[2]))); },
  /** a step, as it comes out */
  step(x, z, dx, dz, out = [0, 0]) { out[0] = dx; out[1] = dz; const w = warp.now; if (!w) return out; const k = warp.pace(x, z) - 1; if (Math.abs(k) < .002) return out; const a = dx * w.dx + dz * w.dz; out[0] += w.dx * a * k; out[1] += w.dz * a * k; return out; },
  /** how far along the line somebody stands */
  along(x, z) { const w = warp.now; return w ? (x - w.x) * w.dx + (z - w.z) * w.dz : 0; },
  /** how far a place is drawn from where it truly is, as seen by him */
  shift(x, z, o = [0, 0, 0]) { if (!warp.now) { o[0] = o[1] = o[2] = 0; return o; } at(x, z, tmp); const c = C.value; o[0] = warp.now.dx * tmp[0] - c.x; o[1] = tmp[1] - c.y; o[2] = warp.now.dz * tmp[0] - c.z; return o; },
};
