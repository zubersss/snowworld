// The signs of the powers laid on the ground: where a cast will land, how wide it reaches and how much is gathered, each in the hand of its own power
// (drawn by tools/sigils.py). Five may lie there at once: the one he aims with, and those that stay under something that lasts.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, texture, mix, max, positionGeometry, smoothstep, sin, cos, varying, instanceIndex, length, abs, atan, fwidth, dFdx, dFdy, step } from 'three/tsl';
import { uniform, uniformArray } from '../shared.js';

export const SIGNS = ['wind', 'fire', 'water', 'ice', 'storm', 'mist', 'gravity', 'bloom', 'time', 'space', 'light', 'cut'];
const MANY = 5, tau = Math.PI * 2, step2 = (v, n) => Math.floor(v * n) / n;
/** how each one moves: turn of the outer band, turn of the inner figure, how far its lines waver, in what rhythm. t: seconds, c: gathered, o: the sign itself */
const MOVES = {
  wind: (t, c, o) => [o.a += o.dt * (.5 + 2.6 * c), o.b += o.dt * (1.1 + 5 * c), .010, t * 3], fire: (t, c) => [t * .16, t * (.5 + c * 1.4), .020 + .03 * c, t * 9], water: (t, c) => [Math.sin(t * .7) * .12, -t * .22, .022 + .015 * c, t * 3.4], ice: () => [0, 0, 0, 0],
  storm: (t, c) => [step2(t * 2.1, 6) * 1.7, step2(t * 1.7, 9) * 2.3, .012 + .02 * c, step2(t, 14) * 57], mist: (t) => [t * .10, 0, .030, t * 1.1], gravity: (t, c, o) => [0, o.b += o.dt * (.35 + 2.4 * c), 0, 0], bloom: (t, c) => [Math.sin(t * .8) * .02, Math.sin(t * .5) * .05 + c * .3, .006, t * 1.5],
  time: (t, c) => [0, step2(t, 1) * tau / 60 + smooth(t % 1 / .12) * tau / 60 + c * tau, 0, 0], space: (t, c) => [Math.sin(t * .4) * .10, 0, .05 + .06 * c, t * 1.6], light: (t) => [t * .07, -t * .05, 0, 0], cut: () => [0, 0, 0, 0],
}; const smooth = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };

export async function createSigils({ g, light, ground, film }) {
  const pic = await createImageBitmap(new Blob([await g.bin('assets/tex/sigils.png')], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), tex = new THREE.Texture(pic); Object.assign(tex, { flipY: false, colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, needsUpdate: true });
  const arr = v => uniformArray(Array.from({ length: MANY }, () => new THREE.Vector4(...v)), 'vec4'), A = arr([0, 0, 0, 1]), B = arr([0, 0, 0, 0]), C = arr([0, 0, 0, 0]), D = arr([1, 1, 1, 0]), i = int(instanceIndex), a = A.element(i), b = B.element(i), c = C.element(i), d = D.element(i);
  const AN = 112, RN = 12, OUT = 1.075, P = [], I = []; for (let r = 0; r <= RN; r++) for (let k = 0; k <= AN; k++) { const q = (r / RN) ** .8 * OUT, w = k / AN * tau; P.push(Math.sin(w) * q, Math.cos(w) * q, 0); } for (let r = 0; r < RN; r++) for (let k = 0; k < AN; k++) { const o = r * (AN + 1) + k; I.push(o, o + 1, o + AN + 1, o + 1, o + AN + 2, o + AN + 1); }
  const e = new THREE.InstancedBufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); e.setIndex(I); e.instanceCount = 1;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide }), l = positionGeometry.xy, s = sin(a.y), k = cos(a.y), xz = a.xz.add(vec2(l.y.mul(s).sub(l.x.mul(k)), l.y.mul(k).add(l.x.mul(s))).mul(a.w)), floor = texture(ground.heightTex, ground.mapUV(xz)).level(0).r.max(.06), p = varying(vec3(xz.x, floor.add(.06), xz.y)), q = varying(l), vb = varying(b), vc = varying(c), vd = varying(d), size = varying(a.w);
  m.positionNode = p; m.colorNode = Fn(() => {
    const r = length(q).toVar(), w = atan(q.x, q.y), wave = sin(w.mul(9).add(vc.w)).mul(.6).add(sin(w.mul(23).sub(vc.w.mul(1.7))).mul(.4)).mul(vc.z), sort = vb.z.add(.5).floor(), tile = vec2(sort.mod(4), sort.add(.5).div(4).floor());
    const read = (turn, wob) => { const S = sin(turn), K = cos(turn), v = q.mul(float(1).add(wob)), u = vec2(v.x.mul(K).sub(v.y.mul(S)), v.y.mul(K).add(v.x.mul(S))); return texture(tex, tile.add(vec2(u.x, u.y.negate()).mul(.46).add(.5).clamp(.002, .998)).div(vec2(4, 3))).grad(dFdx(q).mul(vec2(.115, .1533)), dFdy(q).mul(vec2(.115, .1533))); };
    const o = read(vc.x, wave.div(max(r, .3))), n = read(vc.y, wave.mul(.5)), px = fwidth(q.x).add(fwidth(q.y)).div(.034).mul(.25).clamp(.02, .45), ink = v => smoothstep(px.negate(), px, v.sub(.5)), near = v => smoothstep(.06, .5, v).pow(2);
    // what is gathered so far shines, stroke by stroke; the rest is a thin dark drawing in the snow
    const lit = t => smoothstep(0, .05, vb.y.mul(1.06).sub(t)), a0 = ink(o.r), a1 = ink(n.g), g0 = lit(o.b), g1 = lit(n.b), front = max(a0.mul(float(1).sub(abs(vb.y.mul(1.06).sub(o.b)).mul(14)).max(0)), a1.mul(float(1).sub(abs(vb.y.mul(1.06).sub(n.b)).mul(14)).max(0))).mul(step(.02, vb.y)).mul(step(vb.y, .985));
    const line = max(a0, a1.mul(.85)), shine = max(a0.mul(g0), a1.mul(g1)), halo = max(near(o.r), near(n.g)), glow = max(near(o.r).mul(g0), near(n.g).mul(g1)), full = smoothstep(.985, 1, vb.y), level = light.u.level.mul(.75).add(.25), seen = mix(float(.07), float(1), film.inFront(p.add(vec3(0, .10, 0))));
    const deep = vd.rgb.mul(vd.rgb).mul(vec3(.13, .13, .16)).mul(level), bright = vd.rgb.mul(level).mul(mix(float(1.7), float(5.5), shine).add(front.mul(9)).add(full.mul(2.5))), alpha = max(line.mul(mix(float(.62), float(.97), shine)), halo.mul(mix(float(.46), float(.52), glow))).mul(vb.x).mul(seen);
    return vec4(film.film(mix(deep, bright, max(line.mul(mix(float(.70), float(1), shine)), glow.mul(.35)))), alpha);
  })();
  const mesh = new THREE.Mesh(e, m); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; film.overlay.add(mesh);
  const list = []; let T = 0;
  /** A sign that stays: kind, place, size; set k (0 to 1: how plainly it shows) and c (0 to 1: how much of it shines) as it goes on; out() when it is over. */
  const put = (kind, o = {}) => { const s = { kind: SIGNS.indexOf(kind), name: kind, x: 0, z: 0, r: 4, yaw: 0, k: 0, want: 1, c: 0, tint: [1, 1, 1], a: 0, b: 0, dt: 0, quick: 9, ...o }; s.out = (q = 5) => { s.want = 0; s.quick = q; s.gone = true; }; list.push(s); if (list.length > MANY) { const j = list.findIndex((v, i) => i && !v.own); list.splice(j < 0 ? 1 : j, 1); } return s; };
  const aim = put('wind', { want: 0, own: true });
  return {
    mesh, aim, put, list,
    update(dt) {
      T += dt; let n = 0; for (let j = list.length - 1; j >= 0; j--) { const s = list[j]; s.k += (s.want - s.k) * Math.min(1, dt * s.quick); if (s.gone && s.k < .012) { list.splice(j, 1); continue; } }
      for (const s of list) { if (s.k < .012) continue; s.dt = dt; const [x, y, z, w] = MOVES[s.name](T, s.c, s); A.array[n].set(s.x, s.yaw, s.z, s.r); B.array[n].set(s.k, s.c, s.kind, 0); C.array[n].set(x, y, z, w % 1000); D.array[n].set(...s.tint, 0); n++; } e.instanceCount = n; mesh.visible = n > 0;
    },
    clear() { list.length = 0; aim.k = aim.want = 0; list.push(aim); mesh.visible = false; },
  };
}
