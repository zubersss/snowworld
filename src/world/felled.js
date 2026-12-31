// Trees his long cut has gone through: the crown leans, falls the way the cut ran, throws up the snow where it lands and lies there; the stump stays.
// Both are the tree itself, drawn by hand as two copies: of the one everything under the cut is drawn together in the middle of it, of the other everything above.
import * as THREE from 'three/webgpu';
import { attribute, vec3, vec4, normalGeometry, positionGeometry, cross, select, float } from 'three/tsl';
import { uniform } from '../shared.js';
import { len } from '../len.js';

const MOST = 6, TREES = /^(oak|ash|maple|fir2?)$/, HIGH = { oak: 11, ash: 16, maple: 16, fir: 18, fir2: 12 }, CUT = .95, R = Math.random, range = (a, b) => a + R() * (b - a);
export function createFelled({ things, ground, solids, scene, skins, flames, loose, change, gravityFx, sound, noise, shake, buzz, LEVEL }) {
  const spots = things.spots, H = (x, z) => Math.max(LEVEL, ground.height(x, z)), down = [], racks = new Map(), lists = things.lists.filter(L => TREES.test(L.kind));
  const spin = attribute('spin', 'vec4'), cut = attribute('cut', 'vec4'), turn = v => v.add(cross(spin.xyz, cross(spin.xyz, v).add(v.mul(spin.w))).mul(2));
  const rot = v => { if (v === normalGeometry) return turn(v); const gone = v.y.sub(cut.x).mul(cut.y).lessThan(0), mid = vec3(cut.z, cut.x, cut.w); return turn(select(gone, vec3(0), v.sub(mid))).add(mid); };
  const fit = uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => object.userData.fit), at = attribute('spot', 'vec4'); let cast = null;
  const rack = L => {
    if (racks.has(L.kind)) return racks.get(L.kind); const srcs = L.level[1].meshes, A = ['spot', 'look', 'spin', 'cut'].map(n => [n, new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2 * 4), 4)]), shows = [], casts = []; cast ??= skins.flatOf(rot(positionGeometry.mul(fit.w).add(fit.xyz).mul(attribute('look', 'vec4').x)).add(at.xyz), at.w);
    srcs.forEach((src, i) => { const e = new THREE.InstancedBufferGeometry(); e.setIndex(src.geometry.index); for (const n of ['position', 'normal', 'uv', 'color']) if (src.geometry.attributes[n]) e.setAttribute(n, src.geometry.attributes[n]); for (const [n, a] of A) e.setAttribute(n, a); e.instanceCount = 0;
      const make = (mat, to, order) => { const o = new THREE.Mesh(e, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.visible = false; o.userData.fit = src.userData.fit; to.add(o); return o; }; shows.push(make(things.material(L.kind, L.k.parts[i], rot), scene, 11 + i)); if (!i) casts.push(make(cast, skins.dark, 0)); });
    const o = { L, A: A.map(a => a[1]), all: [...shows, ...casts], n: 0 }; racks.set(L.kind, o); return o;
  };
  /** where the middle of the trunk is at a height, by the points of its own shape */
  const middles = new Map(), middle = (L, h) => { const k = L.kind; if (middles.has(k)) return middles.get(k); const m = L.level[1].meshes[0], f = m.userData.fit, P = m.geometry.attributes.position; let x = 0, z = 0, n = 0; for (const r of [2.2, .9]) { const cx = n ? x / n : 0, cz = n ? z / n : 0; x = z = n = 0; for (let i = 0; i < P.count; i++) { const X = P.getX(i) * f.w + f.x, Y = P.getY(i) * f.w + f.y, Z = P.getZ(i) * f.w + f.z; if (Math.abs(Y - h) < .7 && len(X - cx, Z - cz) < r) { x += X; z += Z; n++; } } if (!n) break; } const v = n ? [x / n, z / n] : [0, 0]; middles.set(k, v); return v; };
  const draw = () => {
    for (const o of racks.values()) o.n = 0;
    for (const q of down) { const o = rack(q.L), [S, B, Q, C] = o.A, put = (sp, side, sink) => { const j = o.n++ * 4, c = Math.cos(q.at[3]), n = Math.sin(q.at[3]); S.array.set([q.at[0] + q.mx * c + q.mz * n - q.mx, q.at[1] - q.L.k.sink * q.at[4] - sink, q.at[2] + q.mz * c - q.mx * n - q.mz, q.floor], j); B.array.set([q.at[4], q.at[5], 0, 0], j); Q.array.set(sp, j); C.array.set([q.h, side, q.mx, q.mz], j); }; put(q.q, 1, q.sunk); put(q.yaw, -1, q.sunk * .4); }
    skins.trunks = down.length; for (const o of racks.values()) for (const m of o.all) { m.geometry.instanceCount = o.n; m.visible = o.n > 0; } for (const o of racks.values()) if (o.n) for (const a of o.A) a.needsUpdate = true;
  };
  const back = q => { things.move(q.i, ...q.at.slice(0, 5)); solids.plant(q.solid, q.at, q.at); };
  const S = {
    get list() { return down; }, crowd: null, count: 0,
    /** a cut comes by at x, z, so wide, running along dx, dz: does a tree stand in it? */
    find(x, z, wide, dx, dz) { let best = null, d0 = 1.7; for (const L of lists) for (let i = L.from; i < L.from + L.n; i++) { const j = i * 6, X = spots[j] - x, Z = spots[j + 2] - z; if (Math.abs(X) > 5 || Math.abs(Z) > 5 || spots[j + 1] < -100) continue; const s = Math.abs(X * dx + Z * dz), o = Math.abs(X * dz - Z * dx); if (s < d0 && o < wide * .75) { d0 = s; best = [L, i]; } } return best; },
    fell([L, i], dx, dz) {
      const j = i * 6, p = spots.subarray(j, j + 6), q0 = [...p], s = q0[4], a = q0[3], h = (CUT + L.k.sink * s), [mx, mz] = middle(L, h / s), k = Math.atan2(dx, dz) + range(-.22, .22), tall = HIGH[L.kind] * s;
      const q = { L, i, at: q0, floor: H(q0[0], q0[2]), h, mx: mx * s, mz: mz * s, dx: Math.sin(k), dz: Math.cos(k), tall, yaw: [0, Math.sin(a / 2), 0, Math.cos(a / 2)], q: [0, 0, 0, 1], a: .04, w: .17, t: 0, lies: false, sunk: 0, solid: solids.pull(i) };
      const X = q0[0] + q.dx * tall * .55, Z = q0[2] + q.dz * tall * .55; q.most = Math.max(1.15, Math.min(1.95, Math.PI / 2 + Math.atan2(q.floor + CUT - H(X, Z), tall * .55) - (L.kind.startsWith('fir') ? .10 : .20))); things.move(i, q0[0], -900, q0[2], a, s); down.push(q); if (down.length > MOST) down.find(o => !o.going).going = true;
      S.count++; flames.cloud(1, q0[0], q0[2], .7, 6, 2.2, .8, 1.1, .8); loose.chunks('snow', q0[0], q0[2], .8, 4, 2.4, 1.4, .10); sound.clack('wood', 1.6, 2, 0); sound.grind(.6); noise.add(.5, q0[0], q0[2]); shake(.15); return q;
    },
    /** trees that fell in a round place stand up again */
    mend(x, z, r) { for (let i = down.length - 1; i >= 0; i--) if (len(down[i].at[0] - x, down[i].at[2] - z) < r) { back(down[i]); down.splice(i, 1); } draw(); },
    update(dt) {
      if (!down.length) { if (S.was) { S.was = false; draw(); } return; } S.was = true;
      for (let i = down.length - 1; i >= 0; i--) { const q = down[i]; q.t += dt; if (q.going && (q.sunk += dt * .8) > 2.6) { down.splice(i, 1); continue; }
        if (!q.lies) { q.w += 17 / q.tall * Math.sin(q.a) * dt * (1 - .25 * q.a); q.a += q.w * dt; const y = q.floor + CUT, n = q.tall; if (R() < dt * 26 * Math.min(1, q.w)) { const d = n * range(.3, .95); flames.puff(1, q.at[0] + q.dx * Math.sin(q.a) * d, y + Math.cos(q.a) * d, q.at[2] + q.dz * Math.sin(q.a) * d, -q.dx, .4, -q.dz, .8, 1.4, .7); }
          if (q.a >= q.most) { q.a = q.most; const hard = q.w; q.w *= -.16; if (hard < .28 || ++q.hits > 2) { q.lies = true; q.w = 0; } q.hits ??= 0; if (hard > .5) { const p = Math.min(1.2, n / 16); for (let d = n * .15; d < n * .95; d += n * .11) { const X = q.at[0] + q.dx * d, Z = q.at[2] + q.dz * d, r = n * (.05 + .10 * (1 - d / n)); flames.cloud(1, X, Z, r, 5, 3.4, 1.3, 1.9, .95); change.stamp(X, Z, r, { melt: .35, core: .4 }); loose.wake(X, Z, r * 1.2, .7, 5); } loose.chunks('snow', q.at[0] + q.dx * n * .5, q.at[2] + q.dz * n * .5, n * .2, 7, 3.4, 2, .12); gravityFx.wave(q.at[0] + q.dx * n * .5, H(q.at[0] + q.dx * n * .5, q.at[2] + q.dz * n * .5), q.at[2] + q.dz * n * .5, n * .6, .6, true); sound.slam(1.2 * p); sound.clack('wood', 1.8, 3, 0); noise.add(1.4 * p, q.at[0] + q.dx * n * .5, q.at[2] + q.dz * n * .5); shake(.55 * p); buzz([60, 30, 90]);
              for (const b of S.crowd?.list ?? []) { if (['broken', 'buried', 'wet'].includes(b.state)) continue; const X = b.fig.x - q.at[0], Z = b.fig.z - q.at[2], s = X * q.dx + Z * q.dz, o = X * q.dz - Z * q.dx; if (s > .5 && s < n * .95 && Math.abs(o) < 1.1 + n * .05) S.crowd.shove(b, q.dz * Math.sign(o || 1) * 2.2 + q.dx, -q.dx * Math.sign(o || 1) * 2.2 + q.dz, .7, .55 * p, 1); } } } }
        // the turn over the edge of the stump, after its own turn round the upright
        const e = q.a / 2, u = Math.sin(e), ax = q.dz * u, az = -q.dx * u, aw = Math.cos(e), [, by, , bw] = q.yaw; q.q = [ax * bw - az * by, aw * by, az * bw + ax * by, aw * bw]; }
      draw();
    },
    clear() { for (const q of down) back(q); down.length = 0; draw(); },
    /** one of each, so that their first showing costs nothing later */
    show() { for (const L of lists) { const o = rack(L), [A, B, Q, C] = o.A; A.array.set([spots[L.from * 6], H(spots[L.from * 6], spots[L.from * 6 + 2]) - 60, spots[L.from * 6 + 2], 0]); B.array.set([1, .5, 0, 0]); Q.array.set([0, 0, 0, 1]); C.array.set([1, 1, 0, 0]); for (const a of o.A) a.needsUpdate = true; for (const m of o.all) { m.geometry.instanceCount = 1; m.visible = true; } } }, hide: draw,
  };
  return S;
}
