// The sword of Dash Cut: a scanned estoc. It is not carried: when he takes up this power it grows out of the grip in his hand, and goes again when he puts it down.
import * as THREE from 'three/webgpu';
import { Fn, vec3, vec4, float, attribute, texture, mix, max, min, normalize, smoothstep, dot, reflect, varying, cameraPosition, abs, step, sin, length } from 'three/tsl';
import { uniform, moved, trail } from '../shared.js';

const TIP = -1.293, GRIP = .0, SIZE = .86;
export async function createBlade({ g, scene, sky, light, ground, gusts }) {
  const b = await g.bin('assets/magus/estoc.bin'), [n, k] = new Uint32Array(b, 0, 2), e = new THREE.BufferGeometry(), bytes = new Uint8Array(b, 8, n * 20), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4);
  const pos = new Float32Array(n * 3), v = new DataView(b, 8); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) pos[i * 3 + j] = v.getFloat32(i * 20 + j * 4, true); for (let j = 0; j < 4; j++) { nor[i * 4 + j] = v.getInt8(i * 20 + 12 + j); col[i * 4 + j] = bytes[i * 20 + 16 + j]; } }
  e.setAttribute('position', new THREE.BufferAttribute(pos, 3)); e.setAttribute('nor', new THREE.BufferAttribute(nor, 4, true)); e.setAttribute('col', new THREE.BufferAttribute(col, 4, true)); e.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(8 + n * 20, 8 + n * 20 + k * 2)), 1));
  const now = uniform(new THREE.Matrix4()), was = uniform(new THREE.Matrix4()), grow = uniform(0), hot = uniform(0), at = attribute('position', 'vec3'), N = attribute('nor', 'vec4'), C = attribute('col', 'vec4'), s = at.z.negate().add(.2).div(1.5), p = now.mul(vec4(at, 1)).xyz, p0 = was.mul(vec4(at, 1)).xyz, wn = normalize(now.mul(vec4(N.xyz, 0)).xyz), P = varying(p), M = varying(wn), Q = varying(vec4(s, N.w, C.w, at.x)), K = varying(C.rgb.mul(C.rgb)), sun = varying(light.sunBaked(p, float(1)));
  const m = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }); m.positionNode = Fn(() => { moved.assign(trail(p, p0)); return p; })(); m.colorNode = Fn(() => {
    Q.x.sub(grow.mul(1.02)).greaterThan(0).discard(); const v = normalize(cameraPosition.sub(P)), n0 = normalize(M).toVar(); n0.assign(n0.mul(step(0, dot(n0, v)).mul(2).sub(1))); const grain = texture(gusts.fluff, vec3(Q.w.mul(9), Q.x.mul(2.2), 0).xy).r.sub(.5), n = normalize(n0.add(vec3(grain.mul(.10), grain.mul(.06), grain.mul(-.08)))), r = reflect(v.negate(), n), metal = smoothstep(.45, .8, Q.y), rough = Q.z, day = light.u.level;
    const high = sky.colour(cameraPosition.add(vec3(r.x, abs(r.y).add(.03), r.z).mul(4000))), low = vec3(.52, .56, .66).mul(day).mul(.72), env = mix(low, high, smoothstep(-.12, .12, r.y)), f = float(1).sub(max(dot(n, v), 0)).pow(4), half = normalize(light.u.sunDir.add(v)), glint = max(dot(n, half), 0).pow(mix(float(240), float(24), rough)).mul(mix(float(9), float(.6), rough)), shade = vec3(.40, .45, .58).mul(day).mul(n.y.mul(.3).add(.7)).add(light.u.sun.mul(sun).mul(max(dot(n, light.u.sunDir), 0)).mul(.32));
    const steel = env.mul(mix(K.mul(1.25), vec3(1), f)).add(light.u.sun.mul(sun).mul(glint).mul(K)), skin = K.mul(shade).add(env.mul(.05)), body = mix(skin, steel, metal).add(light.lamps.around(P, n, float(1)).mul(mix(K, vec3(.5), metal.mul(.5))).mul(.30));
    const front = smoothstep(.10, 0, grow.mul(1.02).sub(Q.x)).mul(step(grow, .995)), run = smoothstep(.10, 0, abs(Q.x.sub(hot.mul(1.3)))).mul(step(.01, hot)).mul(step(hot, .99)); return vec4(body.add(vec3(3, 3.6, 4.6).mul(front.add(run.mul(.8)))), 1); })();
  const o = new THREE.Mesh(e, m); o.frustumCulled = false; o.renderOrder = 6; o.visible = false; scene.add(o);
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), A = new THREE.Vector3(), q = new THREE.Quaternion(), T = new THREE.Vector3(); let k0 = 0, gleam = 9, fresh = true;
  const S = {
    o, tip: [0, 0, 0], mid: [0, 0, 0], hilt: [0, 0, 0], get out() { return k0; },
    /** a light runs along it */
    gleam() { gleam = 0; },
    /** on: in his hand. body, I: his bones; arm: the right arm as the body knows it */
    update(on, dt, body) {
      k0 = Math.max(0, Math.min(1, k0 + (on ? dt / .22 : -dt / .30))); grow.value = k0; o.visible = k0 > .01; if (!o.visible) { fresh = true; return; } gleam += dt; hot.value = gleam < .45 ? gleam / .45 : 0;
      const g = body.arms[1], i = g.c, W = body.W; q.set(W[i * 4], W[i * 4 + 1], W[i * 4 + 2], W[i * 4 + 3]); const d = X.set(...g.d).applyQuaternion(q), back = Y.set(...g.back).applyQuaternion(q), side = Z.crossVectors(d, back); A.set(body.P[i * 3], body.P[i * 3 + 1], body.P[i * 3 + 2]).addScaledVector(d, .082).addScaledVector(back, -.030);
      if (S.flip === undefined) S.flip = -1; T.copy(side).multiplyScalar(S.flip).addScaledVector(d, .34).normalize(); // the way the blade points: out past the thumb, leaning towards the knuckles
      const edge = new THREE.Vector3().copy(d).addScaledVector(T, -d.dot(T)).normalize(), z = T.clone().negate(), y = new THREE.Vector3().crossVectors(z, edge); was.value.copy(now.value); now.value.makeBasis(edge, y, z).scale(new THREE.Vector3(SIZE, SIZE, SIZE)).setPosition(A.x - z.x * GRIP, A.y - z.y * GRIP, A.z - z.z * GRIP); if (fresh) { was.value.copy(now.value); fresh = false; }
      for (const [to, l] of [[S.tip, TIP], [S.mid, TIP * .55], [S.hilt, TIP * .16]]) { T.set(0, 0, l * k0).applyMatrix4(now.value); to[0] = T.x; to[1] = T.y; to[2] = T.z; }
    },
    show(x, y, z) { o.visible = true; grow.value = 1; now.value.makeTranslation(x, y, z); was.value.copy(now.value); fresh = true; }, hide() { o.visible = false; },
  }; return S;
}
