// What has been done to the land, and stays done: burnt, melted, frozen, dug. One picture of the whole valley that every surface looks up,
// and the same numbers by the metre for the things that think (fire, the dead, his feet).
import { len } from '../len.js';
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, attribute, positionGeometry, varying, texture, smoothstep, length, sin, max, uv } from 'three/tsl';
import { uniform } from '../shared.js';

export const SIDE = 352, PIXELS = 1024; const HALF = SIDE / 2, CAP = 160;
export function createChange(g) {
  const rt = new THREE.RenderTarget(PIXELS, PIXELS, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1), u = { any: uniform(0) };
  // r burnt, g melted, b frozen, a still glowing. More of each is added, less of each is taken away: two blends, one shape.
  const sheet = away => {
    const e = new THREE.InstancedBufferGeometry(), A = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); e.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); e.setIndex([0, 1, 2, 0, 2, 3]); e.setAttribute('spot', A); e.setAttribute('much', B); e.instanceCount = 0;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: away ? THREE.ReverseSubtractEquation : THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), a = attribute('spot', 'vec4'), b = varying(attribute('much', 'vec4')), q = varying(positionGeometry.xy), s = varying(a);
    m.positionNode = vec3(a.xy.add(positionGeometry.xy.mul(a.z)), 0);
    m.colorNode = Fn(() => { const w = q.mul(s.z.mul(SIDE)).add(s.xy.mul(SIDE)), n = sin(w.x.mul(1.9).add(sin(w.y.mul(1.3)).mul(1.7))).mul(sin(w.y.mul(2.3).add(sin(w.x.mul(.9)).mul(2.1)))).mul(.10).add(sin(w.x.mul(6.1).add(w.y.mul(3.7))).mul(sin(w.y.mul(5.3).sub(w.x.mul(2.9)))).mul(.06)); return b.mul(smoothstep(1, s.w, length(q).add(n.mul(smoothstep(0, .3, s.w.oneMinus()))))); })();
    const o = new THREE.Mesh(e, m); o.frustumCulled = false; scene.add(o); return { e, A, B, o, n: 0 };
  }, more = sheet(false), less = sheet(true); let wipe = true, slow = 0, hot = 0, hx0 = 0, hx1 = 0, hz0 = 0, hz1 = 0;
  const char = new Float32Array(SIDE * SIDE), thaw = new Float32Array(SIDE * SIDE), ice = new Float32Array(SIDE * SIDE), at = (x, z) => { const i = Math.floor(x + HALF), j = Math.floor(z + HALF); return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i; }, read = (M, x, z) => { const k = at(x, z); return k < 0 ? 0 : M[k]; }, clip = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const put = (s, x, z, r, core, c, t, i, h) => { if (s.n >= CAP) return; const n = s.n++ * 4; s.A.array.set([(x + HALF) / SIDE, (z + HALF) / SIDE, r / SIDE, core], n); s.B.array.set([c, t, i, h], n); };
  // --- pits: the ground itself is lower there ---------------------------------------------------------------------------------
  const pits = []; let ground = null, base = null, solids = null, LEVEL = 0; const N = 353, deep = new Uint16Array(N * N), dug = new Float32Array(N * N), kept = new Float32Array(N * N), raw = new Float32Array(N * N), firm = new Float32Array(N * N).fill(-1), pitTex = new THREE.DataTexture(deep, N, N, THREE.RedFormat, THREE.HalfFloatType); pitTex.minFilter = pitTex.magFilter = THREE.LinearFilter; pitTex.needsUpdate = true; let level = 0;
  const shape = (q, X, Z, v) => { const d = len(X - q.x, Z - q.z) / q.r; if (d >= 1.6) return v; const bowl = d < 1 ? (1 - d * d) ** 1.25 : 0, lip = Math.exp(-(((d - 1.10) / .20) ** 2)) * .11; return Math.max(v, 0) > bowl * q.depth ? v : bowl > .02 ? bowl * q.depth : Math.max(-.35, v - lip * q.depth); };
  /** Roots and walls hold the ground, and nothing is dug down to the river: how much of a pit there can be at grid point n. */
  const holds = (n, X, Z) => { if (firm[n] >= 0) return firm[n]; let k = 1; for (const o of solids?.near(X, Z) ?? []) if (!/^(rock|shard|growth)/.test(o.kind ?? '') && o.top - base[n] > 3) k = Math.min(k, Math.max(0, Math.min(1, (len(X - o.x, Z - o.z) - (o.bole ?? o.r) - .5) / 1.6))); for (const b of solids?.boxes ?? []) { const u = X - b.x, v = Z - b.z, e = Math.max(Math.abs(u * b.c + v * b.s) - b.w, Math.abs(v * b.c - u * b.s) - b.d); k = Math.min(k, Math.max(0, Math.min(1, (e - .4) / 1.6))); } return firm[n] = k; };
  /** works the ground out anew round a place, from all the pits there are */
  const carve = (x, z, r) => {
      const H = ground.H, R = Math.ceil(r * 1.6) + 1, ci = Math.round(x + HALF), cj = Math.round(z + HALF);
      for (let j = Math.max(0, cj - R); j <= Math.min(N - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(N - 1, ci + R); i++) { const X = i - HALF, Z = j - HALF; const n = j * N + i; let v = kept[n]; for (const q of pits) v = shape(q, X, Z, v); v *= holds(n, X, Z); const most = base[n] > LEVEL ? Math.max(0, base[n] - LEVEL - .16) : 1.1; if (v > most * .7) v = most * (1 - .3 * Math.exp(-(v / Math.max(most, .01) - .7) / .3)); raw[n] = v; }
      // soft shoulders: no step in it is steeper than earth will stand
      const T = ground.heightTex.image.data; for (let j = Math.max(1, cj - R); j <= Math.min(N - 2, cj + R); j++) for (let i = Math.max(1, ci - R); i <= Math.min(N - 2, ci + R); i++) { const n = j * N + i, v = (raw[n] * 4 + (raw[n - 1] + raw[n + 1] + raw[n - N] + raw[n + N]) * 2 + raw[n - N - 1] + raw[n - N + 1] + raw[n + N - 1] + raw[n + N + 1]) / 16; if (v === dug[n]) continue; dug[n] = v; H[n] = base[n] - v; deep[n] = THREE.DataUtils.toHalfFloat(v); T[n * 2] = THREE.DataUtils.toHalfFloat(H[n]); }
      pitTex.needsUpdate = true; ground.heightTex.needsUpdate = true;
  };
  const S = {
    u, texture: rt.texture, pits, cells: { char, thaw, ice }, side: SIDE, index: at, pitTex,
    /** for the shaders: burnt, melted, frozen, glowing at this place */
    at: xz => { const q = xz.add(HALF).div(SIDE); return texture(rt.texture, vec2(q.x, q.y.oneMinus())).level(0); }, pit: xz => texture(pitTex, xz.add(HALF + .5).div(N)).level(0).r,
    burnt: (x, z) => read(char, x, z), melted: (x, z) => read(thaw, x, z), frozen: (x, z) => read(ice, x, z),
    of(gr) { ground = gr; base = gr.H.slice(); }, on(s, l) { solids = s; LEVEL = l; },
    /** A round patch, soft from `core` of its radius outwards. Every amount may be negative. */
    stamp(x, z, r, { burn = 0, melt = 0, freeze = 0, glow = 0, core = .35 }) {
      if (burn > 0 || melt > 0 || freeze > 0 || glow > 0) put(more, x, z, r, core, Math.max(0, burn), Math.max(0, melt), Math.max(0, freeze), Math.max(0, glow)); if (burn < 0 || melt < 0 || freeze < 0 || glow < 0) put(less, x, z, r, core, Math.max(0, -burn), Math.max(0, -melt), Math.max(0, -freeze), Math.max(0, -glow)); u.any.value = 1;
      if (glow > 0) { if (hot <= 0) { hx0 = hz0 = 1e9; hx1 = hz1 = -1e9; } hot = 14; hx0 = Math.min(hx0, x - r); hx1 = Math.max(hx1, x + r); hz0 = Math.min(hz0, z - r); hz1 = Math.max(hz1, z + r); }
      if (!burn && !melt && !freeze) return; const i0 = Math.max(0, Math.floor(x - r + HALF)), i1 = Math.min(SIDE - 1, Math.floor(x + r + HALF)), j0 = Math.max(0, Math.floor(z - r + HALF)), j1 = Math.min(SIDE - 1, Math.floor(z + r + HALF));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = len(i + .5 - HALF - x, j + .5 - HALF - z) / Math.max(r, .6), k = d < core ? 1 : d > 1 ? 0 : 1 - (d - core) / (1 - core); if (k <= 0) continue; const n = j * SIDE + i; if (burn) char[n] = clip(char[n] + burn * k); if (melt) thaw[n] = clip(thaw[n] + melt * k); if (freeze) ice[n] = clip(ice[n] + freeze * k); }
    },
    /** Lowers the ground: a bowl with a raised lip. k 0..1 may be called again and again as it grows (same id). */
    dig(id, x, z, r, depth) {
      let p = pits.find(q => q.id === id); if (!p) { pits.push(p = { id, x, z, r: 0, depth: 0 }); if (pits.length > 12) { const q = pits.shift(), w = Math.ceil(q.r * 1.6) + 1, a = Math.round(q.x + HALF), b = Math.round(q.z + HALF); for (let j = Math.max(0, b - w); j <= Math.min(N - 1, b + w); j++) for (let i = Math.max(0, a - w); i <= Math.min(N - 1, a + w); i++) kept[j * N + i] = shape(q, i - HALF, j - HALF, kept[j * N + i]); } } p.r = r; p.depth = depth; ground.refine(x, z, r * 1.75); carve(x, z, r); level = 1; S.ondig?.(p);
    },
    /** All of it undone in a round place: burns, thaw, ice and holes. */
    mend(x, z, r) {
      S.stamp(x, z, r, { burn: -1, melt: -1, freeze: -1, glow: -1, core: .8 }); let wide = 0; for (let i = pits.length - 1; i >= 0; i--) { const p = pits[i]; if (len(p.x - x, p.z - z) < r) { pits.splice(i, 1); wide = Math.max(wide, p.r + 1); } }
      const w = Math.ceil(r); for (let j = Math.max(0, Math.round(z + HALF) - w); j <= Math.min(N - 1, Math.round(z + HALF) + w); j++) for (let i = Math.max(0, Math.round(x + HALF) - w); i <= Math.min(N - 1, Math.round(x + HALF) + w); i++) { const n = j * N + i; if (kept[n] && len(i - HALF - x, j - HALF - z) < r) { kept[n] = 0; wide = Math.max(wide, 2); } }
      if (wide) { carve(x, z, r + wide); S.onmend?.(x, z, r + wide); }
    },
    depth: (x, z) => { const i = Math.round(x + HALF), j = Math.round(z + HALF); return i < 0 || j < 0 || i >= N || j >= N ? 0 : dug[j * N + i]; }, get dug() { return level; },
    clear() { wipe = true; char.fill(0); thaw.fill(0); ice.fill(0); more.n = less.n = 0; hot = 0; if (pits.length) { pits.length = 0; dug.fill(0); kept.fill(0); raw.fill(0); deep.fill(0); ground.refine.clear(); ground.H.set(base); const T = ground.heightTex.image.data; for (let n = 0; n < N * N; n++) T[n * 2] = THREE.DataUtils.toHalfFloat(base[n]); pitTex.needsUpdate = ground.heightTex.needsUpdate = true; } level = 0; },
    /** embers cool, and in time the falling snow covers everything again */
    update(dt) {
      if (hot > 0) { hot -= dt; S.cool = (S.cool ?? 0) + dt * .11; if (S.cool > 2 / 255) { const k = Math.floor(S.cool * 255) / 255, r = Math.max(hx1 - hx0, hz1 - hz0) / 2 * 1.5 + 2; S.cool -= k; put(less, (hx0 + hx1) / 2, (hz0 + hz1) / 2, r, .96, 0, 0, 0, k); } }
      slow += dt; if (slow > 4.5 && u.any.value) { slow = 0; put(less, 0, 0, HALF * 1.5, .99, 1 / 255, 1 / 255, 0, 0); for (let n = 0; n < char.length; n++) { if (char[n] > 0) char[n] = Math.max(0, char[n] - 1 / 255); if (thaw[n] > 0) thaw[n] = Math.max(0, thaw[n] - 1 / 255); } }
    },
    draw() {
      if (!wipe && !more.n && !less.n) return; const R = g.renderer, was = R.getRenderTarget(), auto = R.autoClear, al = R.getClearAlpha(), c = R.getClearColor(new THREE.Color()); R.setClearColor(0, 0); R.autoClear = wipe; wipe = false; for (const s of [more, less]) { s.e.instanceCount = s.n; s.o.visible = s.n > 0; if (s.n) s.A.needsUpdate = s.B.needsUpdate = true; s.n = 0; } R.setRenderTarget(rt); R.render(scene, cam); R.setRenderTarget(was); R.autoClear = auto; R.setClearColor(c, al);
    },
  }; return S;
}
