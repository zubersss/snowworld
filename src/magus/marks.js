// Footprints and the trail of his hem, pressed into a 20 metre patch of snow that travels with him.
import { sendInstances } from '../instances.js';
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uv, attribute, smoothstep, length, max, min, step, sin, cos, positionGeometry, select, abs, mix, texture, varying } from 'three/tsl';
import { uniform } from '../shared.js';

export const SPAN = 20.48, SIZE = 2048;
export function createMarks(g) {
  const rt = new THREE.RenderTarget(SIZE, SIZE, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping;
  const u = { centre: uniform(new THREE.Vector2(1e6, 0)), on: uniform(0) }, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1), CAP = 96, A = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), e = new THREE.InstancedBufferGeometry();
  e.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); e.setIndex([0, 1, 2, 0, 2, 3]); e.setAttribute('spot', A); e.setAttribute('kind', B);
  // spot: middle (in patch widths), size. kind: turn, 0 wipe clean / 1 left boot / 2 right boot / 3 hem / 4 combed by a blast / 5 a split hoof, strength
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide }), a = attribute('spot', 'vec4'), b = attribute('kind', 'vec4'), c = b.x.cos(), s = b.x.sin(), l = positionGeometry.xy.mul(a.zw); m.positionNode = vec3(a.x.add(l.x.mul(c)).add(l.y.mul(s)), a.y.add(l.y.mul(c)).sub(l.x.mul(s)), 0); m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const q = varying(positionGeometry.xy.mul(2)), k = varying(b), size = varying(a.zw.mul(SPAN / 2));
  const hoof = p => { const X = abs(p.x), Y = p.y; return min(length(vec2(X.sub(.36).div(.30), Y.sub(.12).div(.62))).sub(1), max(length(vec2(p.x.div(.42), Y.add(.55).div(.30))).sub(1), float(-.4))); };
  const sole = p => select(k.y.greaterThan(4.5), hoof(p), boot(p)), boot = p => { const x = p.x.mul(select(k.y.lessThan(1.5), float(1), float(-1))), ball = length(vec2(x.sub(.06).div(.60), p.y.sub(.38).div(.50))).sub(1), heel = length(vec2(x.div(.46), p.y.add(.58).div(.34))).sub(1), arch = max(abs(x.sub(.10)).sub(.34), abs(p.y.add(.2)).sub(.4)); return min(min(ball, heel), arch.mul(2)); };
  m.colorNode = Fn(() => {
    const split = step(4.5, k.y), boot = step(.5, k.y).mul(step(k.y, 2.5)).add(split), hem = step(2.5, k.y).mul(step(k.y, 3.5)), comb = step(3.5, k.y).mul(split.oneMinus()), E = .06, d = sole(q), dx = sole(q.add(vec2(E, 0))).sub(sole(q.sub(vec2(E, 0)))), dy = sole(q.add(vec2(0, E))).sub(sole(q.sub(vec2(0, E)))), wall = smoothstep(-.30, .0, d).mul(smoothstep(.34, .02, d)), n = vec2(dx, dy).div(max(length(vec2(dx, dy)), .001)).mul(wall);
    // slopes turned back into the world: x east, z south
    const C = k.x.cos(), S = k.x.sin(), w = vec2(n.x.mul(C).add(n.y.mul(S)), n.y.mul(C).sub(n.x.mul(S))), depth = smoothstep(.10, -.22, d), r = length(q);
    const print = vec4(w.mul(-.5).add(.5), depth, smoothstep(.46, .22, d).mul(k.z)), wipe = vec4(.5, .5, 0, 1), drag = vec4(.5, .5, .42, smoothstep(1, .3, r).mul(k.z)); const X = q.x.mul(size.x), Y = q.y.mul(size.y).add(k.w), wave = X.mul(23).add(sin(X.mul(5.3).add(Y.mul(.9))).mul(2.6)).add(sin(Y.mul(1.1).add(X.mul(2.7))).mul(1.7)), patch = smoothstep(-.35, .75, sin(X.mul(3.7).add(sin(Y.mul(.8)).mul(1.9))).mul(sin(Y.mul(1.25).add(X.mul(1.9)))).add(sin(X.mul(9.1).sub(Y.mul(2.1))).mul(.35))), ridge = cos(wave).mul(.50).add(cos(wave.mul(2.3).add(1.7)).mul(.22)).mul(patch.mul(.8).add(.2)), side = vec2(C.mul(ridge), S.mul(ridge).negate()), swept = vec4(side.mul(.5).add(.5), sin(wave).mul(.5).add(.5).pow(2).mul(.26).mul(patch), smoothstep(1, .45, abs(q.x)).mul(smoothstep(1, .5, abs(q.y))).mul(k.z)); return mix(mix(mix(wipe, print, boot), drag, hem), swept, comb);
  })();
  const mesh = new THREE.Mesh(e, m); mesh.frustumCulled = false; scene.add(mesh); let n = 0, cx = null, cz = null, first = true; const CELL = 1.28, H = SPAN / 2;
  const savedA = new Float32Array(A.array.length), savedB = new Float32Array(B.array.length);
  const put = (x, z, w, h, turn, kind, strength, along = 0) => { const px = x / SPAN - Math.floor(x / SPAN), pz = z / SPAN - Math.floor(z / SPAN); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = px + i, Z = pz + j, r = Math.max(w, h) * .71 / SPAN; if (X + r < 0 || X - r > 1 || Z + r < 0 || Z - r > 1 || n >= CAP) continue; A.array.set([X, Z, w / SPAN, h / SPAN], n * 4); B.array.set([turn, kind, strength, along], n * 4); n++; } };
  return {
    u, rt, texture: rt.texture, clear() { first = true; n = 0; },
    step(x, z, yaw, side, strength = 1) { put(x, z, .205, .40, yaw, side + 1, strength); }, hoof(x, z, yaw, size, strength = 1) { put(x, z, size * .95, size * 1.3, yaw, 5, strength); }, comb(x, z, yaw, w, h, strength, along) { put(x, z, w, h, yaw, 4, strength, along); }, hem(x, z, strength) { put(x, z, .75, .75, 0, 3, strength); },
    /** Moves the patch with him, wiping the strips it newly covers, then presses what was queued. */
    update(x, z) {
      const X = Math.round(x / CELL) * CELL, Z = Math.round(z / CELL) * CELL;
      const dx = X - cx, dz = Z - cz;
      const wipe = first || cx == null || Math.abs(dx) > H || Math.abs(dz) > H;
      if (wipe || dx || dz) {
        // A wipe can wrap around both edges and produce several instances.
        // Save pending marks only when moving the patch, then append them
        // after the actual wipe count, up to the same original capacity.
        const queued = n;
        if (queued) { savedA.set(A.array); savedB.set(B.array); }
        n = 0;
        if (wipe) put(X, Z, SPAN, SPAN, 0, 0, 1);
        else {
          if (dx) put(X + Math.sign(dx) * (H - Math.abs(dx) / 2), Z, Math.abs(dx), SPAN, 0, 0, 1);
          if (dz) put(X, Z + Math.sign(dz) * (H - Math.abs(dz) / 2), SPAN, Math.abs(dz), 0, 0, 1);
        }
        const end = n + Math.min(queued, CAP - n);
        for (let i = n * 4, j = 0; i < end * 4; i++, j++) {
          A.array[i] = savedA[j]; B.array[i] = savedB[j];
        }
        n = end;
      }
      if (!n) return;
      cx = X; cz = Z;
      sendInstances(A, n); sendInstances(B, n);
      e.instanceCount = n; u.centre.value.set(X, Z); u.on.value = 1;
      const R = g.renderer, was = R.getRenderTarget(), auto = R.autoClear; R.autoClear = false; R.setRenderTarget(rt); R.render(scene, cam); R.setRenderTarget(was); R.autoClear = auto; n = 0; first = false;
    },
  };
}
