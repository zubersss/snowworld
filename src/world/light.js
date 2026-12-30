// The valley's light: one live sun with soft shadows close by, and Blender's baked light everywhere else.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, uv, float, int, texture, texture3D, mix, max, min, abs, dot, clamp, sqrt, smoothstep, normalize, sin, cos, select, exp, If, step, ivec2 } from 'three/tsl';
import { uniform, uniformArray, time } from '../shared.js';
import { createLamps } from './lamps.js';

const TOP = 1.2, HALF = 176, SIZE = 2048;
export async function createLight(g, sky, names = ['sunset', 'night']) {
  const load = name => Promise.all([g.json(`assets/sky/${name}.json`), g.bin(`assets/light/${name}_air.bin`), g.bin(`assets/light/${name}_sun.bin`), g.tex(`light_${name}_ground`, { repeat: false }), g.tex(`light_${name}_near`, { repeat: false })]);
  const [place, ...sets] = await Promise.all([g.json('assets/scene/place.json'), ...names.map(load)]), [info, air, sun3] = sets[0];
  // two times of day are mixed into one set of pictures, so everything that reads them reads one
  const canvas = i => { const m = sets[0][i].image, t = new THREE.RenderTarget(m.width, m.height, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); return t; }, bakedRT = [canvas(3), canvas(4)], [groundMap, nearMap] = bakedRT.map(t => t.texture), hour = uniform(0);
  const mixers = bakedRT.map((t, i) => { const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.fragmentNode = Fn(() => { const a = texture(sets[0][3 + i], uv()).level(0), b = texture(sets[1][3 + i], uv()).level(0); return vec4(mix(a.rgb, b.rgb, hour), select(hour.lessThan(.5), a.a, b.a)); })(); return new THREE.QuadMesh(m); });
  const vol = (buf, from, dims, fmt, type, C) => { const t = new THREE.Data3DTexture(new C(buf, from, dims[0] * dims[1] * dims[2] * (fmt === THREE.RedFormat ? 1 : 4)).slice(), ...dims); t.format = fmt; t.type = type; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const d = new Uint32Array(air, 0, 4), d2 = new Uint32Array(sun3, 0, 4), n = d[0] * d[1] * d[2] * 4;
  const upTex = vol(air, 16, [...d.slice(0, 3)], THREE.RGBAFormat, THREE.HalfFloatType, Uint16Array), downTex = vol(air, 16 + n * 2, [...d.slice(0, 3)], THREE.RGBAFormat, THREE.HalfFloatType, Uint16Array), sunTex = vol(sun3, 16, [...d2.slice(0, 3)], THREE.RedFormat, THREE.UnsignedByteType, Uint8Array);
  const dirs = sets.map(([i]) => { const a = THREE.MathUtils.degToRad(i.az), e = THREE.MathUtils.degToRad(i.el); return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }), dir = dirs[0].clone();
  const near = place.near;                                 // x0, z0, x1, z1 of the finely baked ground
  const u = { sunDir: uniform(dir), sun: uniform(new THREE.Vector3(...info.sun).divideScalar(Math.PI)), flat: uniform(new THREE.Vector3(...info.sky).divideScalar(Math.PI)), ambient: uniform(new THREE.Vector3(.79, .905, 1.09)), shadowMat: uniform(new THREE.Matrix4()), sway: uniform(1), frost: uniform(.8), fine: uniform(1), pixel: uniform(.0014), lift: uniform(0), fill: uniform(0), hollow: uniform(0), level: uniform(1) };

  // --- the sun's shadow picture: only drawn again when the view has moved --------------------------
  const target = new THREE.RenderTarget(SIZE, SIZE, { depthBuffer: true, type: THREE.UnsignedByteType, format: THREE.RedFormat, generateMipmaps: false }); const depth = new THREE.DepthTexture(SIZE, SIZE, THREE.FloatType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter; target.depthTexture = depth;
  // It is drawn beside the one in use, a part in each frame, and takes its place when it is whole: so no single frame has to carry all of it, and turning round never makes the picture stumble
  const PARTS = g.gpu ? 4 : 1, target2 = g.gpu ? target.clone() : target; if (g.gpu) { const d = new THREE.DepthTexture(SIZE, SIZE, THREE.FloatType); target2.depthTexture = d; }
  const casters = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 420); let half = 36; const centre = new THREE.Vector3(1e9, 0, 0), T = new THREE.Vector3();
  const place3 = () => { cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.position.copy(centre).addScaledVector(dir, 220); cam.up.set(0, 1, 0); cam.lookAt(centre); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); };
  const shadow = {
    casters, cam, target, centre, get half() { return half; }, set half(v) { half = v; centre.x = 1e9; }, version: 0, part: 0, get busy() { return shadow.part > 0; },
    /** Moves the shadow area with the view, in steps of whole shadow pixels. True when it must be drawn again. */
    follow(p, forward) {
      T.copy(p).addScaledVector(forward, half * .72); if (shadow.part || T.distanceTo(centre) < half * .22) return false; shadow.jump = T.distanceTo(centre) > half * .9; shadow.part = 1;
      centre.copy(T); place3(); const px = half * 2 / SIZE, v = centre.clone().applyMatrix4(cam.matrixWorldInverse), r = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), t = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); const w = centre.clone(), x = w.dot(r), y = w.dot(t); centre.addScaledVector(r, Math.round(x / px) * px - x).addScaledVector(t, Math.round(y / px) * px - y); place3(); return true;
    },
    step(all = shadow.jump) { if (!shadow.part) return; do { shadow.draw(shadow.part - 1); shadow.part = shadow.part === PARTS ? 0 : shadow.part + 1; } while (all && shadow.part); if (!shadow.part) shadow.show(); },
    draw(k) { const r = g.renderer, was = r.getRenderTarget(), auto = r.autoClear; for (const o of casters.children) { if (o.isBundleGroup) o.visible = o.userData.part === k; } r.autoClear = !k; r.setRenderTarget(target2); if (k) for (const o of casters.children) if (!o.isBundleGroup) { o.userData.was = o.visible; o.visible = false; } r.render(casters, cam); if (k) for (const o of casters.children) if (!o.isBundleGroup) o.visible = o.userData.was; r.autoClear = auto; r.setRenderTarget(was); },
    show() { if (g.gpu) g.renderer.copyTextureToTexture(target2.depthTexture, depth); const z = g.gpu ? [1, 0] : [.5, .5]; u.shadowMat.value.set(.5, 0, 0, .5, 0, -.5, 0, .5, 0, 0, z[0], z[1], 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); shadow.version++; },
  };
  const look = c => texture(depth, c.xy).compare(c.z).r, lamps = createLamps(g.gpu);
  // sun reaching a point near the viewer: three by three points of the shadow picture, read as four and weighed like a tent. The edge is as fine as a twig, always the same, and has no grain
  const live = Fn(([p, nl]) => {
    const c = u.shadowMat.mul(vec4(p.add(u.sunDir.mul(.02)), 1)).xyz.toVar(); c.z.subAssign(float(.00022).add(float(.0009).mul(float(1).sub(nl))));
    c.xy.addAssign(vec2(sin(time.mul(1.3).add(p.x.mul(.9)).add(p.z.mul(.4))), cos(time.mul(1.1).add(p.z.mul(.8)))).mul(.00016).mul(u.sway));          // sun flecks tremble with the leaves
    // On a phone the chip's own smooth look into a shadow picture is not to be had (three.js takes one hard point for it), and every edge came out as a stair of bars. So the points
    // are read as they are and weighed here: three by three of them, sliding over four by four
    const q = c.xy.mul(SIZE).sub(.5).toVar(), b = q.floor().toVar(), f = q.sub(b).toVar(), wx = [f.x.oneMinus(), 1, 1, f.x], wy = [f.y.oneMinus(), 1, 1, f.y], sum = float(0).toVar(), t = texture(depth);
    for (let j = 0; j < 4; j++) { const row = float(0).toVar(); for (let i = 0; i < 4; i++) row.addAssign(step(c.z, t.load(ivec2(b.add(vec2(i - 1, j - 1)))).r).mul(wx[i])); sum.addAssign(row.mul(wy[j])); } return smoothstep(.04, .96, sum.div(9));
  });
  const inside = p => { const c = u.shadowMat.mul(vec4(p, 1)).xy.sub(.5).abs(); return float(1).sub(smoothstep(.43, .49, max(c.x, c.y))); };
  // --- a second, small and fine shadow picture that travels with the magus and is drawn every frame --------
  const OWN = 1024, ownTarget = new THREE.RenderTarget(OWN, OWN, { depthBuffer: true, type: THREE.UnsignedByteType, format: THREE.RedFormat, generateMipmaps: false }), ownDepth = new THREE.DepthTexture(OWN, OWN, THREE.FloatType); ownDepth.compareFunction = THREE.LessEqualCompare; ownDepth.minFilter = ownDepth.magFilter = THREE.LinearFilter; ownTarget.depthTexture = ownDepth;
  const ownCam = new THREE.OrthographicCamera(-1.55, 1.55, 1.55, -1.55, .1, 46), ownU = { mat: uniform(new THREE.Matrix4()), on: uniform(0), balls: uniformArray([0, 1, 2].map(() => new THREE.Vector4(0, -1e4, 0, .1)), 'vec4') };
  const own = {
    casters: new THREE.Scene(), u: ownU,
    draw(at) { ownCam.position.copy(at).addScaledVector(dir, 4); ownCam.up.set(0, 1, 0); ownCam.lookAt(at); ownCam.updateMatrixWorld(true); ownCam.updateProjectionMatrix(); const r = g.renderer, was = r.getRenderTarget(); r.setRenderTarget(ownTarget); r.render(own.casters, ownCam); r.setRenderTarget(was); const z = g.gpu ? [1, 0] : [.5, .5]; ownU.mat.value.set(.5, 0, 0, .5, 0, -.5, 0, .5, 0, 0, z[0], z[1], 0, 0, 0, 1).multiply(ownCam.projectionMatrix).multiply(ownCam.matrixWorldInverse); ownU.on.value = 1; },
  };
  const owned = Fn(([p, nl]) => {
    const s = float(1).toVar(); If(ownU.on.greaterThan(.5), () => {
      const c = ownU.mat.mul(vec4(p, 1)).xyz.toVar(), e = max(abs(c.x.sub(.5)), abs(c.y.sub(.5)));
      If(e.lessThan(.485).and(c.z.greaterThan(.0)).and(c.z.lessThan(1)), () => {
        c.z.subAssign(float(.00022).add(float(.0005).mul(float(1).sub(nl)))); const r = float(1.1).add(c.z.sub(.09).max(0).mul(16)).div(OWN).toVar(); let sum = float(0);      // the shadow softens as it runs out across the snow
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sum = sum.add(texture(ownDepth, c.xy.add(vec2(x, y).mul(r))).compare(c.z).r.mul((x ? 1 : 2) * (y ? 1 : 2))); s.assign(mix(sum.div(16), float(1), smoothstep(.40, .485, e)));
      }); }); return s; });
  // soft shade where he stands: each ball hides part of the sky from the ground beside it
  const contact = Fn(([p, n]) => { const k = float(1).toVar(); for (let i = 0; i < 3; i++) { const b = ownU.balls.element(i), d = b.xyz.sub(p), l2 = max(dot(d, d), b.w.mul(b.w)); k.mulAssign(float(1).sub(max(dot(n, d.div(sqrt(l2))), 0).mul(b.w.mul(b.w).div(l2)).mul(.92))); } return k; });
  // --- what the dead keep from the snow: a small picture seen from above, x = sun, y = the soft dark at their feet (drawn in dead/skins.js) ---
  const WALL = 512, AROUND = 46, wall = new THREE.RenderTarget(WALL, WALL, { type: THREE.UnsignedByteType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }), wallU = { centre: uniform(new THREE.Vector2(1e6, 0)), on: uniform(0) };
  const others = { wall, around: AROUND, u: wallU, at: Fn(([p]) => { const o = vec2(0).toVar(); If(wallU.on.greaterThan(.5), () => { const c = p.xz.sub(wallU.centre).div(AROUND).add(.5).toVar(); If(c.x.greaterThan(0).and(c.y.greaterThan(0)).and(c.x.lessThan(1)).and(c.y.lessThan(1)), () => { const r = .75 / WALL, t = (x, y) => texture(wall.texture, (g.gpu ? c : vec2(c.x, c.y.oneMinus())).add(vec2(x * r, y * r))).level(0).rg; o.assign(t(-1, -1).add(t(1, -1)).add(t(-1, 1)).add(t(1, 1)).mul(.25)); }); }); return o; }) };
  // `far` is the baked answer, used outside the live area
  const sunFrom = Fn(([p, nl, far]) => { const k = inside(p), s = far.toVar(); If(k.greaterThan(.001).and(nl.greaterThan(.001)), () => { s.assign(mix(far, live(p, nl), k)); }); return s; }), sunAt = (p, nl, far) => sunFrom(p, nl, far).mul(owned(p, nl));

  // --- baked light in the air: call in the vertex stage ---------------------------------------------
  const cell = (p, h, f0, f1, f2, layers) => vec3(p.xz.add(HALF).div(HALF * 2), clamp(sqrt(max(h.sub(f0), 0).mul(4 * f2).add(f1 * f1)).sub(f1).div(2 * f2), 0, layers - 1).add(.5).div(layers));
  // light that finds its way between trunks and under boughs: it reaches only where little else does
  const hollow = c => c.add(vec3(.92, .98, 1.14).mul(u.hollow).mul(exp(c.g.mul(-8))));
  const airAt = (p, h) => { const c = cell(p, h, .5, 1.4, .74, d[2]), up = texture3D(upTex, c).level(0), dn = texture3D(downTex, c).level(0); const lift = vec3(.115, .125, .165).mul(u.lift).add(vec3(.86, 1, 1.12).mul(u.fill)); return { up: hollow(up.rgb.mul(u.ambient)).add(lift), down: hollow(dn.rgb.mul(u.ambient)).add(lift.mul(.62)), slant: vec2(up.a, dn.a) }; };
  // the same light read by the game itself, for the eye that gets used to the shade of the woods
  const H16 = v => { const e = (v >> 10) & 31, m = v & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24; }, upD = upTex.image.data, dnD = downTex.image.data, snD = sunTex.image.data;
  const bright = (x, z, h) => { const at = (D, f0, f1, f2) => { const i = Math.min(D[0] - 1, Math.max(0, Math.floor((x + HALF) / (HALF * 2) * D[0]))), j = Math.min(D[1] - 1, Math.max(0, Math.floor((z + HALF) / (HALF * 2) * D[1]))), k = Math.min(D[2] - 1, Math.round((Math.sqrt(Math.max(h - f0, 0) * 4 * f2 + f1 * f1) - f1) / (2 * f2))); return (k * D[1] + j) * D[0] + i; }; const o = at(d, .5, 1.4, .74) * 4, q = at(d2, .3, .95, .36); return (H16(upD[o]) + H16(upD[o + 1]) + H16(upD[o + 2]) + H16(dnD[o]) + H16(dnD[o + 1]) + H16(dnD[o + 2])) / 6 + snD[q] / 255 * (u.sun.value.x + u.sun.value.y + u.sun.value.z) / 3 * .5; };
  /** Bare sunlight on a body standing at a place, 0 to 1. Nothing once the sun has gone, and none under the trees. */
  const made = { day: null }, daylight = (x, z, h = 1) => { const v = heaven(x, z, h); return made.day ? made.day(x, z, v) : v; }, heaven = (x, z, h = 1) => { const f = clock.side ? 0 : 1 - clock.t * 2.6; if (f <= 0) return 0; const g = (D, f0, f1, f2) => { const u1 = (x + HALF) / (HALF * 2) * D[0] - .5, v1 = (z + HALF) / (HALF * 2) * D[1] - .5, i = Math.max(0, Math.min(D[0] - 2, Math.floor(u1))), j = Math.max(0, Math.min(D[1] - 2, Math.floor(v1))), a = Math.max(0, Math.min(1, u1 - i)), b = Math.max(0, Math.min(1, v1 - j)), k = Math.min(D[2] - 1, Math.round((Math.sqrt(Math.max(h - f0, 0) * 4 * f2 + f1 * f1) - f1) / (2 * f2))), o = (k * D[1] + j) * D[0] + i; return ((snD[o] * (1 - a) + snD[o + 1] * a) * (1 - b) + (snD[o + D[0]] * (1 - a) + snD[o + D[0] + 1] * a) * b) / 255; }; return g(d2, .3, .95, .36) * Math.min(1, f * 1.7); };
  // --- the hour: 0 = the first time of day, 1 = the second. The sun sinks to nothing before the moon takes over -----
  const half2 = sets.map(s => new Uint16Array(s[1], 16)), days = sets.map(s => new Uint8Array(s[2], 16)), L3 = i => sets[i][0].sky.reduce((x, y) => x + y) / 3, clock = { t: 0, level: 1, side: 0, job: null };
  const blend = (t, now) => { // the pictures at once, the air a layer at a time over the next frames
    hour.value = t; clock.t = t; const k = i => sets[i][0], side = t < .5 ? 0 : 1, f = side ? Math.min(1, (t - .5) * 2.6) : Math.max(0, 1 - t * 2.6), e = f * f * (3 - 2 * f), S = k(side).sun; u.sun.value.set(...S).multiplyScalar(e / Math.PI); u.flat.value.set(...k(0).sky.map((x, i) => (x + (k(1).sky[i] - x) * t) / Math.PI)); clock.level = 1 + (L3(1) / L3(0) - 1) * t; u.level.value = clock.level;
    if (side !== clock.side) { clock.side = side; dir.copy(dirs[side]); snD.set(days[side]); sunTex.needsUpdate = true; centre.x = 1e9; }
    const r = g.renderer, was = r.getRenderTarget(); bakedRT.forEach((x, i) => { r.setRenderTarget(x); mixers[i].render(r); }); r.setRenderTarget(was); clock.job = { t, i: 0 }; if (now) while (clock.job) step3();
  };
  const step3 = () => { const J = clock.job; if (!J) return; const row = d[0] * d[1] * 4, all = d[2] * 2; if (J.t === 0 || J.t === 1) { const s = half2[J.t]; upD.set(s.subarray(0, n)); dnD.set(s.subarray(n, n * 2)); J.i = all; } else { const k = J.i++, D = k < d[2] ? upD : dnD, o = (k % d[2]) * row, s = k * row, A = half2[0], B = half2[1], t = J.t, F = THREE.DataUtils.fromHalfFloat, H = THREE.DataUtils.toHalfFloat; for (let i = 0; i < row; i++) { const a = F(A[s + i]); D[o + i] = H(a + (F(B[s + i]) - a) * t); } } if (J.i >= all) { upTex.needsUpdate = downTex.needsUpdate = true; clock.job = null; } };
  const sunBaked = (p, h) => texture3D(sunTex, cell(p, h, .3, .95, .36, d2[2])).level(0).r;
  const ambient = (A, n) => mix(A.down, A.up, n.y.mul(.5).add(.5)).mul(max(float(1).add(dot(A.slant, n.xz).mul(.9)), .1));
  // baked light on the ground: rgb soft light, a = sun
  const ground = (xz, fine) => { const c = fine ? xz.sub(vec2(near[0], near[1])).div(vec2(near[2] - near[0], near[3] - near[1])) : xz.add(HALF + .5).div(353), t = texture(fine ? nearMap : groundMap, c); return vec4(hollow(t.rgb.mul(t.rgb).mul(TOP).mul(u.ambient)).add(vec3(.86, 1, 1.12).mul(u.fill)), t.a); };

  // --- one material response for everything: soft light + sun + a sheen for rough or wet things ------
  /** p: where it is (then lamps and fires reach it too); albedo, normal, view (towards the eye), sun 0..1, soft light; thin = light that comes through (leaves). */
  const shade = ({ p = null, albedo, n, v, sun, soft, rough = float(.8), spec = float(.04), thin = null, ao = float(1), gloss = null }) => {
    const L = u.sunDir, nl = dot(n, L), h = normalize(L.add(v)), nh = max(dot(n, h), 0), a2 = rough.mul(rough).max(.03), k = nh.mul(nh).mul(a2.mul(a2).sub(1)).add(1), D = a2.mul(a2).div(k.mul(k)), f = spec.add(float(1).sub(spec).mul(float(1).sub(max(dot(v, h), 0)).pow(5)));
    let direct = albedo.mul(max(nl, 0)).add(D.mul(f).mul(gloss ?? float(1)).mul(.25).mul(max(nl, 0)).div(max(dot(n, v), .25)));
    if (thin) { const through = max(dot(v.negate(), L), 0).pow(4).mul(1.6).add(.55); direct = direct.add(albedo.mul(thin).mul(max(nl.negate(), 0).mul(.75).add(.18)).mul(through)); }
    const rim = float(1).sub(max(dot(n, v), 0)).pow(4).mul(float(1).sub(rough)).mul(.5).add(spec); // sky seen in the surface at a low angle
    const day = direct.mul(u.sun).mul(sun).add(soft.mul(albedo.add(rim)).mul(ao)); return p ? day.add(lamps.on({ p, n, v, albedo, rough, spec, thin, ao })) : day;
  };
  return { made, u, lamps, dir, info, near, clock, blend, step: step3, shadow, own, others, contact, look, sunAt, sunFrom, sunBaked, bright, daylight, airAt, ambient, ground, shade };
}
