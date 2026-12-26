// Live water around him, 51 m square, worked out on the graphics chip: every cell holds a depth and hands water to its lower neighbours.
// Waves in the river, his wading, a burst, a flood running downhill and the puddles it leaves are all this one thing.
import { len } from '../len.js';
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec4, float, ivec2, texture, max, min, uv, floor, smoothstep, length, clamp, select, exp, If, mix, abs, step } from 'three/tsl';
import { uniform, uniformArray } from '../shared.js';

export const CELLS = 256, SPREAD = 51.2; const N = CELLS, DX = SPREAD / N, SOURCES = 8;
export function createFlood(g, ground, LEVEL) {
  const rt = () => new THREE.RenderTarget(N, N, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }), A = [rt(), rt()], B = [rt(), rt()];
  // state: how high the water stands above the dry ground or above the river's level, how wet the snow is, foam, speed. flux: what flows out west, east, north, south, as depth a second
  const u = { corner: uniform(new THREE.Vector2(-1e4, -1e4)), shift: uniform(new THREE.Vector2()), dt: uniform(1 / 30), fresh: uniform(1), on: uniform(0), at: uniformArray(Array.from({ length: SOURCES }, () => new THREE.Vector4(0, 0, 1, 0)), 'vec4'), push: uniformArray(Array.from({ length: SOURCES }, () => new THREE.Vector4()), 'vec4'), n: uniform(0) };
  const state = texture(A[0].texture), flux = texture(B[0].texture), out = texture(A[0].texture), pass = node => { const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.fragmentNode = node; return new THREE.QuadMesh(m); };
  const cell = () => floor(uv().mul(N)), world = c => u.corner.add(c.add(.5).mul(DX)), bed = c => { const p = world(c); return texture(ground.heightTex, ground.mapUV(p)).level(0).r.toVar(); }, rest = b => max(float(LEVEL).sub(b), 0), inside = c => c.x.greaterThanEqual(0).and(c.y.greaterThanEqual(0)).and(c.x.lessThan(N)).and(c.y.lessThan(N));
  const read = (t, c, b) => { const q = c.add(u.shift).toVar(); return select(inside(q).and(inside(c)).and(u.fresh.lessThan(.5)), t.load(ivec2(clamp(q, vec2(0), vec2(N - 1)))), b); };
  const near = (i, p) => { const s = u.at.element(i); return smoothstep(s.z, s.z.mul(.35), length(p.sub(s.xy))); };
  const flowPass = pass(Fn(() => {
    const c = cell(), p = world(c).toVar(), b = bed(c), a = read(state, c, vec4(0)).toVar(), dp = a.x.add(rest(b)).max(0).toVar(), old = read(flux, c, vec4(0)), side = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => { const q = c.add(vec2(x, y)).toVar(), bb = bed(q); return max(b, LEVEL).add(a.x).sub(max(bb, LEVEL).add(read(state, q, vec4(0)).x)); });
    const deep = clamp(dp, .05, .6), k = u.dt.mul(9.8).mul(deep).div(DX * DX), damp = mix(float(.90), float(.994), smoothstep(0, .25, dp)), f = max(old.mul(damp).add(vec4(...side).mul(k)), 0).toVar();
    for (let i = 0; i < SOURCES; i++) If(u.n.greaterThan(i), () => { const v = u.push.element(i), w = near(i, p).mul(dp.min(1)).mul(u.dt); f.addAssign(vec4(max(v.x.negate(), 0), max(v.x, 0), max(v.y.negate(), 0), max(v.y, 0)).mul(w)); });
    return f.mul(min(float(1), dp.div(max(f.x.add(f.y).add(f.z).add(f.w).mul(u.dt), 1e-5))));
  })());
  const depthPass = pass(Fn(() => {
    const c = cell(), p = world(c).toVar(), b = bed(c), r = rest(b).toVar(), a = read(state, c, vec4(0)).toVar(), get = (x, y) => { const q = c.add(vec2(x, y)); return select(inside(q), flux.load(ivec2(clamp(q, vec2(0), vec2(N - 1)))), vec4(0)); }, f = get(0, 0).toVar(), w = get(-1, 0).y, e = get(1, 0).x, n = get(0, -1).w, s = get(0, 1).z;
    const h = a.x.add(u.dt.mul(w.add(e).add(n).add(s).sub(f.x.add(f.y).add(f.z).add(f.w)))).toVar(), foam = a.z.mul(float(1).sub(u.dt.mul(.55))).toVar();
    for (let i = 0; i < SOURCES; i++) If(u.n.greaterThan(i), () => { const k = near(i, p), v = u.at.element(i).w; h.addAssign(k.mul(v).mul(u.dt)); foam.addAssign(k.mul(abs(v)).mul(u.dt).mul(.8).min(.4)); });
    const v = vec2(w.sub(f.x).add(f.y).sub(e), n.sub(f.z).add(f.w).sub(s)).mul(.5 * DX).div(max(h.add(r), .04)).toVar(), sp = length(v).min(6), river = smoothstep(.0, .04, r); h.assign(max(h.sub(u.dt.mul(.010).mul(float(1).sub(river)).mul(smoothstep(.5, .0, sp).mul(.8).add(.2))), r.negate())); h.mulAssign(float(1).sub(river.mul(u.dt).mul(.22)));
    { const nb = (x, y) => { const q = c.add(vec2(x, y)); return read(state, q, vec4(0)).x.mul(step(.05, rest(bed(q)))); }; h.addAssign(nb(-1, 0).add(nb(1, 0)).add(nb(0, -1)).add(nb(0, 1)).sub(a.x.mul(4)).mul(.045).mul(smoothstep(.15, .3, r))); }      // the smallest waves die first. Both cells of a pair push at once, so it is steady while 16 x 9.8 depth dt2/dx2 + 16 x this stays under 4: here 1.9     // snow drinks what stands on it; the river finds its level again
    const rim = max(abs(c.x.sub(N / 2)), abs(c.y.sub(N / 2))).div(N / 2), d = h.add(r), wetNow = smoothstep(.004, .03, d); h.mulAssign(float(1).sub(river.mul(smoothstep(.90, .985, rim))));
    foam.assign(min(foam.add(smoothstep(1.0, 3.2, sp).mul(smoothstep(.03, .22, d)).mul(u.dt).mul(3)), 1).mul(smoothstep(.002, .02, d))); return vec4(h, max(a.y.sub(u.dt.div(80)).clamp(0, 1), wetNow), foam, sp);
  })());
  const list = []; let n = 0, busy = 0, cx = 1e9, cz = 1e9, carry = 0;
  const flood = {
    u, out, state: out, get awake() { return busy > 0; }, cells: N, spread: SPREAD, uvOf: p => p.sub(u.corner).div(SPREAD),
    /** Water added (or taken, negative) at a place, metres of depth a second, and a shove. Asked for again every frame it should last. */
    add(x, z, r, rate, px = 0, pz = 0) { if (list.length < SOURCES) list.push([x, z, r, rate, px, pz]); busy = Math.max(busy, 40); },
    stir(x, z, r, px, pz) { if (list.length < SOURCES) list.push([x, z, r, 0, px, pz]); busy = Math.max(busy, 5); },
    /** Keeps the square on him; runs only while something moves the water. */
    update(dt, x, z) {
      busy = Math.max(0, busy - dt); u.on.value = busy > 0 ? Math.min(1, busy) : 0; if (!busy) { list.length = 0; cx = 1e9; return; }
      const S = DX * 8, r = g.renderer, was = r.getRenderTarget(); let sx = 0, sz = 0; if (len(x - cx, z - cz) > 6) { const a = Math.round(x / S) * S, b = Math.round(z / S) * S; if (Math.abs(a - cx) > SPREAD * .8 || Math.abs(b - cz) > SPREAD * .8) u.fresh.value = 1; else { sx = Math.round((a - cx) / DX); sz = Math.round((b - cz) / DX); } cx = a; cz = b; u.corner.value.set(cx - SPREAD / 2, cz - SPREAD / 2); }
      u.n.value = list.length; list.forEach((s, i) => { u.at.array[i].set(s[0], s[1], s[2], s[3]); u.push.array[i].set(s[4], s[5], 0, 0); }); list.length = 0; carry = Math.min(carry + dt, 1 / 15); let steps = 0;
      while (carry >= 1 / 62 && steps < 3) { const h = Math.min(carry, 1 / 45);      // longer steps than this break up into a chequerboard over deep water
        carry -= h; steps++; u.dt.value = h; u.shift.value.set(sx, sz); state.value = A[n].texture; flux.value = B[n].texture; r.setRenderTarget(B[1 - n]); flowPass.render(r); flux.value = B[1 - n].texture; r.setRenderTarget(A[1 - n]); depthPass.render(r); n = 1 - n; sx = sz = 0; u.fresh.value = 0; }
      if (sx || sz) { u.fresh.value = 0; carry = 0; const h = 1 / 240; u.dt.value = h; u.shift.value.set(sx, sz); state.value = A[n].texture; flux.value = B[n].texture; r.setRenderTarget(B[1 - n]); flowPass.render(r); flux.value = B[1 - n].texture; r.setRenderTarget(A[1 - n]); depthPass.render(r); n = 1 - n; }
      out.value = A[n].texture; r.setRenderTarget(was);
    },
    clear() { busy = 0; cx = 1e9; u.on.value = 0; list.length = 0; },
  };
  return flood;
}
