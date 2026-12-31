// Everything that stands on the ground: scanned trees, plants, stones and houses in 4 detail levels, and pictures of trees far away.
// Each kind and level is one draw. Lists are rebuilt only when the view has moved enough to matter.
import { len } from '../len.js';
import * as THREE from 'three/webgpu';
import { Fn, int, vec2, vec3, vec4, float, attribute, texture, mix, max, min, positionGeometry, normalGeometry, uv, cameraPosition, normalize, smoothstep, abs, clamp, sin, cos, dot, cross, select, varying, floor, fract, atan, round, sign, dFdx, dFdy, exp2, fwidth, If, frontFacing, positionWorld, step, length, uniform as own } from 'three/tsl';
import { uniform, time, before, moved, trail } from '../shared.js';
import { createBundle } from './bundle.js';

const F = Infinity;
// kind -> [mesh file, name with {p} part and {l} level, texture, sink, level distances, reach in metres, casts a shadow, roomy radius, height]
const tree = (n, t, r, h) => ({ file: n, name: n + '_{p}{l}', tex: t, sink: .25, steps: [7, 30, 60, 80], cast: true, r, h, parts: ['wood', 'leaf'] });
const small = (file, name, tex, steps, o) => ({ file, name, tex, sink: .02, steps, cast: false, r: .8, h: 1, parts: [''], ...o });
const KINDS = {
  hero: { ...tree('hero', 'hero', 10, 15), steps: [10, 34, 90, F] }, oak: tree('oak', 'oak', 8, 11), ash: tree('ash', 'ash', 8, 16), maple: tree('maple', 'maple', 9, 16), fir: { ...tree('fir', 'fir', 5, 18), steps: [10, 32, 60, 70] }, fir2: { ...tree('fir2', 'fir', 4, 12), steps: [9, 29, 56, 66] },
  ...Object.fromEntries(['a', 'b', 'c'].map(v => ['bush_' + v, { file: 'bush', name: `bush_${v}_{p}{l}`, tex: null, sink: .03, steps: [9, 20, 48, 170], cast: true, r: 1.6, h: 2.4, parts: ['wood', 'leaf'] }])),
  ...Object.fromEntries(['a', 'b'].map(v => ['fern_' + v, small('fern', `fern_${v}{l}`, 'fern', [7, 15, 30, 60], { cast: true, thin: .5 })])),
  ...Object.fromEntries([0, 1, 2].map(v => ['litter' + v, small('litter', `litter${v}_{l}`, 'leaf', [13, 22, 34, 52], { sink: 0, flat: true, thin: .25 })])),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(v => ['rockA' + v, small('stones', `rockA${v}_{l}`, 'rockA', [15, 34, 80, 190], { cast: true, sink: .05, r: 2.2, h: 2, stone: true })])),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(v => ['rockB' + v, small('stones', `rockB${v}_{l}`, 'rockB', [15, 34, 80, 190], { cast: true, sink: .05, r: 1.6, h: 1.5, stone: true })])),
  ...Object.fromEntries([0, 1, 2].map(v => ['stick' + v, small('deadwood', `stick${v}_{l}`, 'stick', [7, 16, 32, 60], { cast: true, stone: true })])),
  root0: small('deadwood', 'root0_{l}', 'root', [10, 24, 60, 190], { cast: true, stone: true, sink: .05, r: 2 }), root1: small('deadwood', 'root1_{l}', 'root', [10, 24, 60, 190], { cast: true, stone: true, sink: .05, r: 2 }),
  ...Object.fromEntries([0, 1].map(v => ['shrub' + v, small('shrub', `shrub${v}_{l}`, 'ash', [8, 20, 48, 140], { cast: true, red: true, r: 1.6, h: 2.2 })])),
  idol: small('relics', 'idol_{l}', 'idol', [14, 34, 90, F], { cast: true, stone: true, sink: .3, r: .6, h: 2.8 }),
  post: small('lamps', 'post_{l}', 'stick', [9, 24, 60, 170], { cast: true, stone: true, sink: 0, r: .8, h: 2.6 }), lantern: small('lamps', 'lantern_{l}', 'lantern', [7, 18, 46, 260], { stone: true, bare: 1, sink: 0, r: .5, h: .6, lamp: 1 }), pit: small('lamps', 'pit_{l}', 'pit', [9, 24, 60, 170], { stone: true, sink: 0, r: 1, h: .5 }), burnt: small('lamps', 'burnt_{l}', 'stick', [8, 20, 50, 120], { stone: true, bare: 1, sink: 0, r: .6, h: .5, lamp: 2 }),
  stump: small('deadwood', 'stump0_{l}', 'stump', [10, 24, 60, 190], { cast: true, stone: true, sink: .05, r: 2 }),
  tussock: small('grass', 'tussock{l}', 'tussock', [6, 13, 28, 75], { cast: true, thin: .5, grass: true }), tuft: small('grass', 'tuft{l}', 'tuft', [5, 10, 20, 42], { thin: .5, grass: true }),
};
const LACED = ['hero', 'oak', 'ash', 'maple'], LAYER = ['oak', 'ash', 'maple', 'fir', 'fir2'];

export async function createThings(g, scene, sky, light, ground, gusts, weather) {
  const [dress, place, spots, pictures, picA, picN] = await Promise.all([g.json('assets/scene/dress.json'), g.json('assets/scene/place.json'), g.bin('assets/scene/place.bin'), g.json('assets/scene/pictures.json'), g.tex('pic_a', { srgb: true, repeat: false }), g.tex('pic_n', { repeat: false })]);
  // lanterns on their posts, fires and lit windows are set by hand and join the lists here
  delete place.items.raven;      // the ravens are alive now: src/beasts
  const HANG = [.582, 2.339, .004], extra = [], homes = place.houses.slice(0, 4).map(() => ({ lit: uniform(1) }));      // homes: how brightly each farmhouse's windows shine, 0 to 1
  let S = new Float32Array(spots);
  {
    const put = (kind, rows) => { place.items[kind] = [(S.length + extra.length) / 6, rows.length]; for (const r of rows) extra.push(...r); }, at = ([x, z, turn = 0], i) => [x, ground.height(x, z), z, turn * Math.PI / 180, 1, (i * .37) % 1], P = dress.posts.map(at), F = dress.fires.map(at), L = P.map(([x, y, z, a, s, t]) => [x + HANG[0] * Math.cos(a) + HANG[2] * Math.sin(a), y + HANG[1], z + HANG[2] * Math.cos(a) - HANG[0] * Math.sin(a), a, s, t]);
    put('post', P); put('lantern', L); put('pit', F); put('burnt', F); const all = new Float32Array(S.length + extra.length); all.set(S); all.set(extra, S.length); S = all;
    for (const [x, y, z, , , s] of L) light.lamps.fix({ x, y: y - .36, z, r: 5.6, g: 2.1, b: .56, reach: 18, size: .09, restless: .16, seed: s * 40 });
    for (const [x, y, z] of F) light.lamps.fix({ x, y: y + .62, z, r: 21, g: 7.6, b: 1.7, reach: 30, size: .32, restless: 1, fire: true });
    const WIN = [[-1.9, 1.9, 4.6], [4.7, 1.9, 4.6], [-6.4, 1.6, 4.5], [7.5, 1.4, 4.4]];      // each lit group of windows throws one broad light out over the snow before the house
    dress.windows.forEach((w, i) => { const h = place.houses[i], a = -h.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); for (const k of w) { const [X, Y, Z] = WIN[k].map((v, j) => v * h.scale[j]); (homes[i].lamps ??= []).push(light.lamps.fix({ x: h.at[0] + X * c + Z * s, y: h.y + Y, z: h.at[1] + Z * c - X * s, r: 6.2, g: 2.4, b: .66, reach: 18, size: .5, restless: .05, aim: [s, -.12, c, .75] })); } });
  }
  const files = [...new Set(Object.values(KINDS).map(k => k.file).concat('houses'))], M = Object.fromEntries(await Promise.all(files.map(async f => [f, await g.mesh(f)]))), texOf = {};
  await Promise.all([...new Set(Object.values(KINDS).map(k => k.tex).filter(Boolean).concat('leaf', 'house', 'needles', 'lace'))].map(async t => { const n = !['leaf', 'needles', 'lace', 'house', 'tussock', 'tuft', 'fern'].includes(t); texOf[t] = [await g.tex(['leaf', 'needles', 'lace'].includes(t) ? t : t + '_a', { srgb: true, ...(t === 'needles' ? { aniso: 4 } : {}) }), n || t === 'needles' ? await g.tex(t + '_n') : null]; }));
  const u = { wind: uniform(1), lamps: uniform(1), lace: uniform(.15), bare: uniform(.3), pale: uniform(0), hair: uniform(.42), lod: 1, budget: 600e3, man: uniform(new THREE.Vector4(1e6, 0, 0, .7)) }, stuck = uniform(.62);   // stuck: snow the wind has pressed against the stems

  // --- shared vertex work --------------------------------------------------------------------------
  const iA = attribute('spot', 'vec4'), iB = attribute('look', 'vec4');
  const turn = (v, a) => { const c = cos(a), s = sin(a); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))); };
  // branches between the camera and him thin out, so he is never lost behind a fir
  const veil = p => { const a = cameraPosition, d = u.man.xyz.add(vec3(0, 1.15, 0)).sub(a), t = p.sub(a).dot(d).div(d.dot(d)).clamp(0, 1), r = mix(float(1.5), float(.8), t); return varying(smoothstep(r.add(.7), r, p.sub(a.add(d.mul(t))).length()).mul(step(d.dot(d), 900))); };
  // far away nothing sways: there it would be less than a point of the picture, and only make it crawl. What does sway says how far it has come since the last picture
  const swayed = (p0, k, base) => Fn(() => { const p = p0.toVar(), out = p.toVar(), much = smoothstep(74, 48, p.sub(cameraPosition).length()).mul(k).mul(base).toVar(); If(much.greaterThan(1e-5), () => {
    const lean = (clock, run) => { const t = clock.mul(1.1), W = weather.airAfter(p.xz, run).toVar(), w = sin(p.x.mul(.09).add(p.z.mul(.06)).sub(t)).mul(.22).add(1), f = sin(p.x.mul(1.7).add(p.y.mul(2.1)).add(t.mul(4.1))).mul(.35).add(sin(p.z.mul(2.3).sub(t.mul(3.1))).mul(.25)); return vec3(W.x, W.xy.length().mul(-.10), W.y).mul(w.add(f.mul(W.z.mul(.75).add(.35)))).mul(u.wind).mul(much).mul(1.25); };
    const b = gusts.felt(p).toVar(), shudder = sin(p.x.mul(5.1).add(p.y.mul(7.3)).add(time.mul(31))).mul(.32).add(1), hard = b.mul(shudder).mul(k).mul(base).mul(1.15).toVar(), d = p.xz.sub(u.man.xz), l = d.length().max(.05), low = smoothstep(u.man.w, u.man.w.mul(.25), l).mul(smoothstep(1.3, .5, p.y.sub(u.man.y))).mul(k).mul(base).mul(3.2), by = hard.add(d.div(l).mul(low)).toVar(), rest = p.add(vec3(by.x, by.length().mul(-.38), by.y)).toVar(); out.assign(rest.add(lean(time, weather.u.run))); moved.assign(trail(out, rest.add(lean(before.time, before.run)))); }); return out; })();      // the wind, a blast passing through, and his own knees pushing the grass aside
  const fit = own(new THREE.Vector4()).onObjectUpdate(({ object }) => object.userData.fit);
  // a twig thinner than a pixel is drawn one pixel wide, so it stays a clean line at any distance (c.a: the twig's own radius, 1 = 5 cm)
  const vertex = (bend, bare = 0, stem = false, wilts = false) => { const c = attribute('color', 'vec4'), l0 = positionGeometry.mul(fit.w).add(fit.xyz).mul(iB.x), slim = c.a.mul(.05).mul(iB.x), l = stem ? l0.add(normalGeometry.mul(max(length(turn(l0, iA.w).add(iA.xyz).sub(cameraPosition)).mul(light.u.pixel).mul(u.hair).sub(slim), 0).mul(step(c.a, .5)))) : wilts ? l0.mul(iB.z.mul(-.82).add(1)) : l0, p = turn(l, iA.w).add(iA.xyz); return { pos: bare ? mix(iA.xyz, swayed(p, c.g, bend).toVar(), step(u.bare, fract(c.b.mul(13.7).add(iB.y)))) : bend ? swayed(p, c.g, bend).toVar() : p, nor: turn(normalGeometry, iA.w), c }; };
  const lamps = (pos, base) => { const h = max(pos.y.sub(base), 0), A = light.airAt(pos, h); return { up: varying(A.up), down: varying(A.down), slant: varying(A.slant), sun: varying(light.sunBaked(pos, h)) }; };
  const tint = (c, sat, mul) => mix(vec3(dot(c, vec3(.3, .59, .11))), c, sat).mul(mul);

  // thin things keep their cover when they shrink: harder edge, a little fuller with distance
  const crisp = a => { const w = max(fwidth(a), .02); return a.sub(.42).div(w).add(.5).clamp(0, 1); };

  const grain = await g.stack(['d_plank', 'd_straw'], { aniso: 4 });
  const tex = t => texture(t, uv()).bias(light.u.fine.log2().mul(.8));

  // --- materials: one recipe per surface, used by every level --------------------------------------
  const made = new Map(), snowy = sun => ground.RIME.mul(mix(vec3(.99, 1.06, 1.13), vec3(1.16, 1.11, 1.01), sun));      // snow is cream where the sun is, blue where it is not
  const material = (kind, part, rot = null) => {      // rot: how a piece that has come loose is turned, when it is not only round the upright
    const k = KINDS[kind], lace = part === 'leaf' && LACED.includes(k.tex), key = [part === 'leaf' ? (k.tex === 'fir' ? 'needle' : lace ? 'lace' : 'leaf') : k.tex ?? 'twig', k.file === 'bush', k.flat, k.red, k.lamp, part === 'wood' && k.file.startsWith('fir'), !!rot].join(); if (made.has(key)) return made.get(key);
    const leaf = part === 'leaf' || k.tex === 'leaf', fir = part === 'leaf' && k.tex === 'fir', m = new THREE.MeshBasicNodeMaterial({ fog: false, side: leaf || k.grass || k.thin ? THREE.DoubleSide : THREE.FrontSide });
    const stem = part === 'wood' || k.red, bend = leaf || stem ? (k.file === 'bush' ? .07 : .12) : k.grass ? .10 : k.tex === 'fern' ? .06 : 0, V = rot ? { pos: rot(positionGeometry.mul(fit.w).add(fit.xyz).mul(iB.x)).add(iA.xyz), nor: rot(normalGeometry), c: attribute('color', 'vec4') } : vertex(bend, leaf && !fir && !lace && !k.flat ? .3 : 0, stem, k.grass || k.tex === 'fern' || (leaf && !fir && !lace)), p = varying(V.pos), nv = varying(V.nor), cv = varying(V.c), E = lamps(V.pos, rot ? iA.w : iA.y), tone = varying(iB.y), done = varying(iB.zw), reach = ['wood', 'leaf'].includes(part) && k.file !== 'bush' ? 12 : 2.2; m.positionNode = V.pos;
    // Boughs, frosted twigs and ferns are drawn on cards that are mostly empty. What is there is asked first, with one look, and only that is lit: the empty parts cost next to nothing
    const thinCard = fir || lace || k.tex === 'fern', card = thinCard ? (() => {
      const st = uv().toVar(), dx = dFdx(st).toVar(), dy = dFdy(st).toVar(), q = tex(texOf[fir ? 'needles' : lace ? 'lace' : 'fern'][0]).toVar(), far = lace ? max(dx.mul(vec2(2048, 1024)).length(), dy.mul(vec2(2048, 1024)).length()).max(1) : null, px = dFdx(p).toVar(), py = dFdy(p).toVar(), cover = crisp(lace ? q.a.mul(far.pow(u.lace)).min(1) : q.a).toVar();
      const h = p.y.sub(iA.y.toVarying()).div(reach).max(0).mul(.8), black = smoothstep(h, h.add(.18), done.x.mul(1.02)).mul(step(.001, done.x)).toVar(); if (fir || lace) cover.mulAssign(step(black, fract(cv.b.mul(7.3).add(tone.mul(5))).mul(.85).add(.12)));
      cover.mulAssign(step(veil(V.pos).mul(1.12), fract(cv.b.mul(9.7)).mul(.62).add(q.g.mul(1.7).min(1).mul(.30)).add(.06)));      // whole sprays give way one after another, never a pattern of dots
      return { st, dx, dy, q, px, py, cover, black, look: t => texture(t, st).grad(dx.mul(light.u.fine), dy.mul(light.u.fine)) };
    }) : null;
    const lit = C => {
      const eye = cameraPosition.sub(p), v = normalize(eye); let n = normalize(nv).toVar(), albedo, ao = cv.r, rough = float(.8), thin = null, spec = float(.04), high = float(.5), cover = float(1), lies = cv.b;
      if (lace) { // frosted branch ends: thin lines keep their strength when the picture shrinks
        const q = C.q; cover = C.cover; n.assign(n.mul(select(dot(n, v).lessThan(-.35), float(-1), float(1))));
        const white = dot(q.rgb, vec3(.333)); albedo = mix(vec3(.072, .046, .070), mix(mix(vec3(.190, .142, .205), vec3(.112, .112, .134), u.pale), ground.RIME.mul(1.03), smoothstep(.30, .95, cv.b).mul(smoothstep(.62, .92, cv.r)).mul(ground.u.frost.mul(1.25)).mul(smoothstep(.0, .9, tone).mul(.75).add(.25)).min(1)), smoothstep(.08, .55, white)); albedo = mix(albedo, q.rgb.mul(vec3(1.0, .82, .86)), smoothstep(.05, .22, q.r.sub(q.b))).mul(tone.mul(.16).add(.92)); thin = float(.55); rough = float(.8); ao = cv.r.mul(cv.r).mul(.85).add(.15);
      } else if (leaf) {
        const q = fir ? C.q : null, t = fir ? q.rgb : tex(texOf.leaf[0]).rgb; let snow = null; let hoar = null; if (fir) { cover = C.cover; const s = C.look(texOf.needles[1]).toVar(), q0 = C.px, q1 = C.py, s0 = C.dx, s1 = C.dy, turned = sign(s0.x.mul(s1.y).sub(s1.x.mul(s0.y))), T = normalize(q0.mul(s1.y).sub(q1.mul(s0.y)).mul(turned).add(vec3(1e-9, 0, 1e-9))), B = normalize(q1.mul(s0.x).sub(q0.mul(s1.x)).mul(turned).add(vec3(0, 1e-9, 1e-9))), N = normalize(cross(q0, q1)).toVar(), w = s.xy.mul(2).sub(1); N.assign(N.mul(select(dot(N, v).lessThan(0), float(-1), float(1))));      // boughs were photographed from above and from the side; seen from below, the snow is on the other side of them
          hoar = s.b; const above = step(fract(C.st.y.mul(2)), .6875), below = above.mul(step(N.y, 0)).toVar(); snow = smoothstep(.16, .80, s.b.sub(tone.mul(.08))).mul(below.mul(-.92).add(1)).mul(done.y.oneMinus()).mul(ground.u.frost.min(1)).toVar(); n.assign(normalize(T.mul(w.x).sub(B.mul(w.y)).add(N.mul(max(float(1).sub(dot(w, w)), .04).sqrt())).add(n.mul(mix(float(.9), float(.25), snow))))); } else n.assign(n.mul(select(dot(n, v).lessThan(-.25), float(-1), float(1))));
        albedo = fir ? mix(mix(tint(t, .6, vec3(.72, .88, 1.0)).mul(tone.mul(.3).add(.80)), vec3(.040, .070, .066).mul(dot(t, vec3(.45)).add(.35)), smoothstep(.2, .6, hoar)), snowy(E.sun).mul(dot(t, vec3(.36)).add(.08).min(1.02)), snow) : tint(t, .42, mix(vec3(1.0, .82, .93), vec3(1.12, .95, .99), cv.b)).mul(tone.mul(.3).add(.85)).mul(k.flat ? vec3(.82, .60, .54) : vec3(1)); if (fir) { high = snow; lies = snow; } thin = fir ? mix(float(.25), float(.10), snow) : float(k.flat ? .3 : 1.0); rough = float(.62); ao = fir ? cv.r.mul(.9).add(.1) : cv.r.mul(.8).add(.2);
      } else if (k.grass || k.tex === 'fern') {
        const q = C ? C.q : tex(texOf[k.tex][0]), t = q.rgb; if (C) cover = C.cover; n.assign(n.mul(select(n.y.lessThan(0), float(-1), float(1)))); albedo = k.grass ? tint(t, .7, mix(vec3(.26, .12, .12), vec3(.56, .30, .22), cv.b.mul(.5).add(tone.mul(.5)))) : tint(t, .25, vec3(1.75, .98, .72)); thin = float(k.thin); rough = float(.75); high = cv.g; if (rot) { const l = dot(t, vec3(.4)).add(.03); albedo = mix(albedo, vec3(.42, .88, .16).mul(l).mul(tone.mul(.25).add(.7)), step(1.5, tone)); }      // what he has called up is green
      } else if (k.tex) {
        const [a, b] = texOf[k.tex], t = tex(a), s = tex(b), q0 = dFdx(p), q1 = dFdy(p), s0 = dFdx(uv()), s1 = dFdy(uv()), T = normalize(q0.mul(s1.y).sub(q1.mul(s0.y)).mul(sign(s0.x.mul(s1.y).sub(s1.x.mul(s0.y)))).add(vec3(1e-9, 0, 1e-9))), B = normalize(cross(n, T)), w = s.xy.mul(2).sub(1).mul(k.stone ? 1 : 1.2);
        n.assign(normalize(n.add(T.mul(w.x)).add(B.mul(w.y).mul(-1)))); albedo = k.bare ? t.rgb.mul(vec3(.30, .30, .37)) : k.tex === 'idol' ? tint(t.rgb, .45, vec3(1.0, .95, .98)) : k.stone ? tint(t.rgb, .75, k.tex.startsWith('rock') ? vec3(.86, .69, .60) : vec3(1.12, .96, .88)) : tint(t.rgb, 1.0, k.red ? vec3(1.30, .62, .58) : k.tex === 'hero' ? vec3(2.05, 1.50, 1.28) : k.tex === 'fir' ? vec3(1.1, .80, .82) : vec3(1.02, .60, .70)); rough = t.a.mul(.8).add(.15); if (!k.stone) ao = ao.mul(s.b); high = dot(t.rgb, vec3(1.1)); lies = k.stone ? cv.b : smoothstep(.36, .60, cv.b.add(high.sub(.3).mul(.35))).mul(k.red ? 1 : smoothstep(-.12, .22, nv.y.add(high.sub(.3).mul(.5)))); n.assign(normalize(mix(n, normalize(nv), lies.mul(.72)))); if (k.stone) { const w = p.xz.div(1.3), g = texture(ground.grains, w).depth(int(0)).grad(q0.xz.div(1.3).mul(light.u.fine), q1.xz.div(1.3).mul(light.u.fine)), lump = vec2(sin(p.x.mul(9.1).add(p.y.mul(6.3))).add(sin(p.z.mul(17).sub(p.x.mul(5)))), sin(p.z.mul(8.3).sub(p.y.mul(7.1))).add(sin(p.x.mul(19).add(p.z.mul(4))))).mul(.055), d = g.xy.mul(2).sub(1).mul(1.1).add(lump).mul(lies); n.assign(normalize(n.add(vec3(d.x, 0, d.y.negate())))); }
      } else { const up = smoothstep(.1, 1.0, p.y.sub(iA.y.toVarying()).div(reach)); albedo = mix(vec3(.062, .036, .036), mix(vec3(.150, .060, .044), vec3(.125, .062, .070), tone), up); high = sin(p.x.mul(13).add(sin(p.y.mul(9).add(p.z.mul(7))).mul(1.6))).mul(.5).add(.5); }      // thin rods: dark and plum below, russet at the tips
      // frost: caps on stones, a pale line along the top of every branch, a dusting on leaves and needles
      let f = (fir ? float(0) : k.flat ? smoothstep(.35, 1, fract(cv.b.mul(5.7).add(tone))).mul(.5) : lace ? float(0) : leaf ? smoothstep(.1, 1, fract(cv.b.mul(5.7).add(tone.mul(3)))).mul(.8) : k.tex === 'fern' ? high.mul(.22) : k.grass ? high.mul(.30).add(.05) : k.bare ? float(0) : k.tex === 'stick' ? smoothstep(.15, .6, n.y) : !k.tex ? smoothstep(.52, .95, n.y.add(high.sub(.45).mul(.75))).mul(.95) : k.stone ? max(smoothstep(.55, .95, n.y.add(high.sub(.4).mul(.35))).mul(.80), lies) : max(max(smoothstep(k.tex === 'hero' ? .22 : .34, k.tex === 'hero' ? .56 : .70, mix(nv.y, n.y, k.tex === 'hero' ? .7 : .4).add(high.sub(.3).mul(.25))), stuck.mul(k.tex === 'hero' ? .85 : k.red ? 0 : .30).mul(smoothstep(.62, .80, dot(n, vec3(-.62, .10, -.78)).add(high.sub(.35).mul(1.5))))), lies)).mul(ground.u.frost).mul(E.sun.mul(-.2).add(1)).mul(done.y.oneMinus()); if (rot) f = max(f.min(1), done.y.negate()); albedo = mix(albedo, snowy(E.sun), f); { const h = p.y.sub(iA.y.toVarying()).div(reach).max(0).mul(.8), black = C ? C.black : smoothstep(h, h.add(.18), done.x.mul(1.02)).mul(step(.001, done.x)).toVar(); albedo = mix(albedo, mix(vec3(.012, .011, .011), vec3(.075, .072, .070), smoothstep(.55, .95, high)), black.mul(k.stone && !['stick', 'root', 'stump'].includes(k.tex) ? .75 : 1)); } if (!leaf) ao = mix(ao, float(1), f.mul(.6)); rough = mix(rough, float(.6), f);
      const nl = dot(n, light.u.sunDir), sun = light.sunAt(p, fir ? mix(max(abs(nl), .1), max(nl, 0), lies) : leaf || k.grass || k.thin ? max(abs(nl), .1) : max(nl, 0), E.sun).mul(fir ? smoothstep(.12, .72, cv.r).mul(.8).add(.2) : 1), soft = light.ambient(E, n);
      if (k.lamp) { // glowing glass, or embers
        const lit = float(1).sub(cv.a), fire = k.lamp === 2, beat = sin(time.mul(fire ? 5.1 : 9.7).add(tone.mul(40))).mul(.10).add(sin(time.mul(fire ? 3.3 : 14.3).add(p.x.mul(fire ? 23 : 0)).add(p.z.mul(fire ? 19 : 0))).mul(fire ? .35 : .05)).add(1), body = light.shade({ p, albedo: fire ? albedo.mul(mix(float(1), float(.10), lit)) : mix(albedo, vec3(.10, .07, .05), lit), n, v, sun, soft, rough, spec, ao });
        return vec4(body.add((fire ? vec3(3.6, .72, .10).mul(lit.mul(lit)).mul(smoothstep(.25, .8, fract(sin(p.x.mul(37).add(p.y.mul(29)).add(p.z.mul(41))).mul(1.7)).add(lit.mul(.4)))) : vec3(5.2, 2.75, .95).mul(lit)).mul(beat).mul(u.lamps)), cover);
      }
      return vec4(light.shade({ p, albedo, n, v, sun, soft, rough, spec, thin, ao }), cover);
    };
    const c = Fn(() => { if (!thinCard) return lit(null); const C = card(), all = vec4(0).toVar(); If(C.cover.greaterThan(.5), () => { all.assign(lit(C)); }); return all; })(); m.colorNode = vec4(ground.hazed(V.pos, c.rgb), c.a); if (thinCard) m.alphaTestNode = float(.5);
    else if (part === 'wood' && k.file.startsWith('fir')) m.alphaTestNode = select(veil(V.pos).mul(1.1).greaterThan(texture(texOf.fir[1], uv()).a.mul(1.4).min(.8).add(.1)), float(2), float(0)); m.name = key; made.set(key, m); return m;
  };
  const caster = new THREE.MeshBasicNodeMaterial({ colorWrite: false, side: THREE.DoubleSide }); caster.positionNode = turn(positionGeometry.mul(fit.w).add(fit.xyz).mul(iB.x), iA.w).add(iA.xyz); const cutCaster = (t, k = 1) => { const m = new THREE.MeshBasicNodeMaterial({ colorWrite: false, side: THREE.DoubleSide, alphaTest: .4 }); m.positionNode = caster.positionNode; m.colorNode = vec4(0, 0, 0, texture(texOf[t][0], uv()).a.mul(k)); return m; }, casterNeedle = cutCaster('needles'), casterLace = cutCaster('lace', 2.6), casterFern = cutCaster('fern');

  const out = {};
  // --- lists ---------------------------------------------------------------------------------------
  const lists = [], fits = new Map(), fitOf = o => { if (!fits.has(o)) { const e = o.userData.world.elements; fits.set(o, new THREE.Vector4(e[12], e[13], e[14], e[0])); } return fits.get(o); };
  const slot = cap => { const s = { a: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), b: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), n: 0, meshes: [] }; if (!g.gpu) { s.a.setUsage(THREE.DynamicDrawUsage); s.b.setUsage(THREE.DynamicDrawUsage); } return s; };
  const many = g.gpu ? createBundle(g, scene, 420) : null, shades = g.gpu ? [0, 1, 2].map(i => { const b = createBundle(g, light.shadow.casters, 420); b.group.userData.part = i + 1; return b; }) : null, partOf = kind => /^(hero|oak|ash)/.test(kind) ? 0 : /^(maple|fir$)/.test(kind) ? 1 : 2;
  const attach = (s, src, mat, to, order, part = 0) => { const e = new THREE.InstancedBufferGeometry(); e.setIndex(src.geometry.index); for (const n of ['position', 'normal', 'uv', 'color']) if (src.geometry.attributes[n]) e.setAttribute(n, src.geometry.attributes[n]); e.setAttribute('spot', s.a); e.setAttribute('look', s.b); e.instanceCount = 0; const o = new THREE.Mesh(e, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.visible = false; o.userData.fit = fitOf(src); const b = to === scene ? many : shades?.[part]; if (b) { s.bundle = b; (s.rows ??= []).push(b.add(o)); } else to.add(o); s.meshes.push(o); return o; };
  for (const [kind, k] of Object.entries(KINDS)) {
    const at = place.items[kind]; if (!at) continue; const [from, n] = at, L = { kind, k, from, n, level: [], shade: [] };
    for (let l = 0; l < 4; l++) {
      const s = slot(n), c = k.cast ? slot(n) : null;
      for (const p of k.parts) { const o = M[k.file][k.name.replace('{p}', p).replace('{l}', l)]; if (!o) throw new Error(kind + ' ' + p + l); const q = attach(s, o, material(kind, p), scene, l * 10 + (k.parts.length > 1 ? 1 : 0)); q.name = kind + p + l; if (c) attach(c, o, p === 'leaf' && k.tex === 'fir' ? casterNeedle : p === 'leaf' && LACED.includes(k.tex) ? casterLace : k.tex === 'fern' ? casterFern : caster, light.shadow.casters, 0, partOf(kind)); }
      L.level.push(s); L.shade.push(c);
    }
    lists.push(L);
  }

  // --- pictures of trees further away -----------------------------------------------------------------
  const card = (() => { const e = new THREE.InstancedBufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); e.setIndex([0, 1, 2, 0, 2, 3]); return e; });
  const treesN = LAYER.reduce((s, n) => s + place.items[n][1], 0), grovesN = [0, 1, 2, 3].reduce((s, i) => s + (place.items['grove' + i]?.[1] ?? 0), 0), pics = { a: null, n: 0 };
  { const cap = treesN + grovesN, e = card(), s = slot(cap); e.setAttribute('spot', s.a); e.setAttribute('look', s.b); e.instanceCount = 0;
    // look: half width, height, tile (column + row * 8, groves take two tiles), tone
    // The edge of a crown is a hard line at one fixed value, softened only by the gathering of frames: nothing about it can flicker
    const to = cameraPosition.sub(iA.xyz), flat = normalize(vec3(to.x, 0, to.z)), right = vec3(flat.z, 0, flat.x.negate()), tree = iB.z.lessThan(40), pos = iA.xyz.add(right.mul(positionGeometry.x.mul(iB.x))).add(vec3(0, positionGeometry.y.sub(.036).mul(iB.y), 0)), p = varying(pos);
    const row = floor(iB.z.div(8)), angle = atan(to.z.negate(), to.x).add(Math.PI / 2).sub(iA.w).div(Math.PI / 4), side0 = floor(angle), turned = angle.sub(side0), col = select(tree, side0.mod(8).add(8).mod(8), iB.z.mod(8)), flip = select(tree, float(1), sign(fract(iB.w.mul(7.3)).sub(.5))), wide = select(tree, float(1), float(2)), q = varying(vec2(col.add(positionGeometry.x.mul(flip).mul(.496).add(.5).mul(wide)), row.add(1).sub(positionGeometry.y.mul(.992).add(.004))).div(8)), next = varying(select(tree, select(col.greaterThan(6.5), float(-.875), float(.125)), float(0))), share = varying(select(tree, smoothstep(.25, .75, turned), float(0))), top = varying(positionGeometry.y), r2 = varying(right.mul(flip)), f2 = varying(flat), tone = varying(iB.w), CUT = .42, fade = varying(select(tree, fract(iB.z).mul(1.12).min(1), float(1)));
    const E = lamps(pos, iA.y), haze = varying(sky.amount(pos)), hazeC = varying(sky.colour(pos)), painted = Fn(() => { const a = float(0).toVar(), c = vec3(0).toVar(), other = float(0).toVar();
      const lod = max(length(dFdx(q)), length(dFdy(q))).mul(light.u.fine).mul(picA.image.width).max(1).log2().toVar(), t = texture(picA, q).level(lod).toVar();      // seen from between two of its eight sides, a tree is a little of both
      If(share.greaterThan(.004), () => { const q2 = q.add(vec2(next, 0)), b = texture(picA, q2).level(lod).toVar(), all = mix(t.a, b.a, share), k = share.mul(b.a).div(all.max(.001)).toVar(); other.assign(k); t.assign(vec4(mix(t.rgb, b.rgb, k), all)); }); a.assign(smoothstep(.06, .80, t.a.mul(smoothstep(.995, float(.985).sub(exp2(lod).mul(1.4 * 8).div(picA.image.width).clamp(.01, .3)), top))).mul(fade));      // the smaller the picture, the wider the feet of the row above reach over the top edge
      If(a.greaterThan(CUT), () => { const s = texture(picN, q.add(vec2(select(other.greaterThan(.5), next, float(0)), 0))).level(lod).toVar(), nx = s.r.mul(2).sub(1), ny = s.g.mul(2).sub(1), n = normalize(r2.mul(nx).add(vec3(0, ny, 0)).add(f2.mul(max(float(1).sub(nx.mul(nx)).sub(ny.mul(ny)), .02).sqrt()))), v = f2, thin = s.a, fir = smoothstep(.0, .02, t.g.sub(t.r.mul(1.12)));
      // s.b: how open to the sky. Frost lies there; what is covered sinks into plum shade
      const open = s.b, albedo = mix(mix(t.rgb.mul(mix(vec3(.94, .85, 1.06), vec3(.98, .985, 1.03), smoothstep(.12, .5, t.g))), vec3(.185, .152, .212), smoothstep(.18, .62, t.g).mul(smoothstep(.95, .15, tone)).mul(.80)), mix(tint(t.rgb.mul(vec3(1.2, 1, 1)), .55, vec3(.70, .92, 1.06)), ground.RIME.mul(vec3(.94, .99, 1.04)), smoothstep(.20, .52, t.g).mul(ground.u.frost.min(1))), fir).mul(tone.mul(.30).add(.84)).mul(mix(vec3(.40, .45, .58), vec3(1.0, .97, 1.0), fract(tone.mul(17.3)))), foot = smoothstep(-.05, .62, top).mul(.62).add(.38), nl = dot(n, light.u.sunDir);
      const rm = smoothstep(.34, .80, open.add(fract(tone.mul(5.1).add(q.x.mul(37))).sub(.5).mul(.16))).mul(top.mul(.55).add(.62)).mul(fir.mul(-.44).add(.62)).mul(ground.u.frost).min(1);      // frost: on firs in white pads, on bare crowns as pale tops, as the paintings' far woods have them
      c.assign(mix(light.shade({ albedo: mix(albedo, ground.RIME, rm), n, v, sun: E.sun.mul(smoothstep(.05, .45, open)).mul(foot), soft: light.ambient(E, n), rough: float(.9), thin: thin.mul(fir.mul(-.7).add(.9)), ao: open.mul(.85).add(.12).mul(foot) }), hazeC, haze)); });
      return vec4(c, a);
    })();
    const m = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }); m.positionNode = pos; m.colorNode = painted; m.alphaTestNode = float(CUT); const o = new THREE.Mesh(e, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 50; scene.add(o); s.meshes.push(o); pics.s = s; pics.o = o; }
  /** The tops of the trees nearest to a place (snow is blown off them). */
  const crowns = (n, x = -100, z = 5) => { const T = []; for (const [kind, k] of Object.entries(pictures)) { const at = place.items[kind]; if (!at) continue; for (let i = at[0]; i < at[0] + at[1]; i++) { const j = i * 6, d = len(S[j] - x, S[j + 2] - z), h = k.half * 2 * S[j + 4]; if (d < 80 && h > 4) T.push([d, S[j], S[j + 1] + h * (/^fir/.test(kind) ? .72 : .80), S[j + 2]]); } } T.sort((a, b) => a[0] - b[0]); const o = T.slice(0, n).map(t => t.slice(1)); while (o.length < n) o.push([0, -999, 0]); return o; };
  /** For the river's mirror: every tree near the water as its picture, however close. */
  const mirrorCards = () => {
    const e = card(), s = slot(1400), o = new THREE.Mesh(e, pics.o.material), F2 = new THREE.Vector3(); e.setAttribute('spot', s.a); e.setAttribute('look', s.b); e.instanceCount = 0; o.frustumCulled = false; o.matrixAutoUpdate = false; s.meshes.push(o); let x0 = 1e9, z0 = 0, a0 = 9;
    return { mesh: o, fill(camera) {
      camera.getWorldDirection(F2); const a = Math.atan2(F2.x, F2.z), p = camera.position; if (len(p.x - x0, p.z - z0) < 1.2 && Math.abs(a - a0) < .06) return; x0 = p.x; z0 = p.z; a0 = a; s.n = 0; const dx = Math.sin(a), dz = Math.cos(a), wide = Math.tan(Math.min(1.45, camera.fov * Math.PI / 360 * 1.0) ) * camera.aspect * 1.12;
      for (let isTree = 0; isTree < LAYER.length; isTree++) { const kind = LAYER[isTree], at = place.items[kind]; if (!at) continue; const H = pictures[kind].half; for (let i = at[0]; i < at[0] + at[1] && s.n < 1400; i++) { const j = i * 6, x = S[j] - p.x, z = S[j + 2] - p.z, sc = S[j + 4], along = x * dx + z * dz; if (along < -4 || along > 210 || Math.abs(x * dz - z * dx) > Math.max(along, 0) * wide + 9) continue; const n = s.n++ * 4, A = s.a.array, B = s.b.array, h = H * sc; A[n] = S[j]; A[n + 1] = S[j + 1]; A[n + 2] = S[j + 2]; A[n + 3] = S[j + 3]; B[n] = h; B[n + 1] = h * 2; B[n + 2] = isTree * 8 + .9; B[n + 3] = S[j + 5]; } }
      flush(s);
    } };
  };

  // --- houses --------------------------------------------------------------------------------------
  const houses = [];
  for (const h of place.houses) {
    const a = uniform(new THREE.Vector4(h.at[0], h.y - .08, h.at[1], -h.turn * Math.PI / 180)), sc = uniform(new THREE.Vector3(...h.scale)), group = [];
    for (let l = 0; l < 4; l++) {
      const o = M.houses[h.kind + l], pos = turn(positionGeometry.mul(fit.w).add(fit.xyz).mul(sc), a.w).add(a.xyz), nor = varying(turn(normalGeometry.div(sc), a.w)), p = varying(pos), c = varying(attribute('color', 'vec4')), E = lamps(pos, a.y), m = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }); m.positionNode = pos;
      m.colorNode = Fn(() => {
        const n0 = normalize(nor), n = n0.toVar(), v = normalize(cameraPosition.sub(p)), soot = texture(gusts.fluff, vec2(p.x.add(p.z).mul(.31), p.y.mul(.17))).r.toVar(), fine = texture(gusts.fluff, vec2(p.x.sub(p.z).mul(1.3), p.y.mul(.55))).r.toVar(), done = ground.change.at(p.xz.add(vec2(soot, fine).sub(.42).mul(vec2(3.4, 1.8)))).toVar(), t = tex(texOf.house[0]).rgb, thatch = c.g, wall = float(1).sub(thatch), l = dot(t, vec3(.3, .59, .11)); let al = mix(tint(t, .72, vec3(1.0, .95, .95)), tint(t, .85, vec3(1.08, .92, .80)), thatch).toVar();
        // the scan was taken from across the yard: up close the grain of boards and straw is laid over it, along the wall it belongs to
        const q = varying(positionGeometry.mul(fit.w).add(fit.xyz).mul(sc)), ln = varying(normalGeometry), end = step(abs(ln.z), abs(ln.x)), along = mix(q.x, q.z, end), look = smoothstep(26, 9, length(p.sub(cameraPosition))).toVar(), straw = step(.5, thatch), d = texture(grain, vec2(along, q.y.negate()).div(mix(vec2(2.1), vec2(1.5, 1.05), straw))).depth(int(straw)).toVar(), side = normalize(mix(vec3(1, 0, 0), vec3(0, 0, 1), end)), T = normalize(turn(side, a.w)), g = d.xy.mul(2).sub(1).mul(look).mul(mix(mix(float(.80), float(1.2), end), float(1.3), thatch)), up = q.y;
        n.assign(normalize(n0.add(T.mul(g.x)).add(vec3(0, 1, 0).mul(g.y)))); al.mulAssign(mix(float(1), d.b.mul(2.32), look.mul(mix(mix(float(.85), float(1), end), float(.85), thatch)))); al.mulAssign(mix(mix(vec3(.46, .39, .36), vec3(.66, .57, .50), soot), vec3(.92, .84, .74), thatch)); const deep = mix(float(1), d.a, look); const blown = float(0).toVar(); If(up.lessThan(.8).and(wall.greaterThan(.5)), () => { blown.assign(smoothstep(.03, -.03, up.sub(texture(gusts.fluff, vec2(along.mul(.085).add(a.x), .37)).level(0).r.mul(.62).add(texture(gusts.fluff, vec2(along.mul(.43), .71)).level(0).r.mul(.10)).sub(.02)))); }); const f = max(smoothstep(.16, .42, n0.y.add(l.sub(.3).mul(.25))).mul(.95), blown).mul(smoothstep(.75, .25, done.g)); al = mix(al, ground.RIME, f); al = mix(al, vec3(.014, .012, .012).mul(l.mul(3).add(.5)), smoothstep(.1, .8, done.r).mul(smoothstep(-.1, .5, thatch.add(done.r.mul(.6))))); 
        const nl = max(dot(n, light.u.sunDir), 0), body = light.shade({ p, albedo: al, n, v, sun: light.sunAt(p, nl, E.sun), soft: light.ambient(E, n), rough: float(.9), ao: c.r.mul(deep) });
        const room = positionGeometry.x.mul(fit.w).add(fit.x), here = varying(room), WX = [[-3.3, -.4], [3.3, 6.1], [-8.6, -4.6], [6.4, 8.8]], some = (dress.windows[place.houses.indexOf(h)] ?? []).reduce((s, k) => max(s, step(WX[k][0], here).mul(step(here, WX[k][1])).mul(k > 1 ? .30 : 1)), float(0));
        return body.add(vec3(4.2, .9, .12).mul(done.a.mul(done.a)).mul(smoothstep(.24, .62, fine.mul(.8).add(l.mul(.5)).add(sin(time.mul(1.7).add(soot.mul(19))).mul(.05))))).add(vec3(1.0, .50, .17).mul(u.lamps).mul(some).mul(homes[place.houses.indexOf(h)]?.lit ?? float(1)).mul(wall).mul(smoothstep(.055, .02, l)).mul(smoothstep(.6, 1.0, p.y.sub(a.y))).mul(smoothstep(2.6, 2.2, p.y.sub(a.y))).mul(5.2));                                    // lamps behind the small windows
      })();
      m.colorNode = ground.hazed(pos, m.colorNode); const q = new THREE.Mesh(o.geometry, m); q.userData.fit = fitOf(o); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = 40; q.visible = false; scene.add(q); group.push(q);
      if (l === 2) { const s = new THREE.MeshBasicNodeMaterial({ colorWrite: false, side: THREE.DoubleSide }); s.positionNode = pos; const w = new THREE.Mesh(o.geometry, s); w.userData.fit = fitOf(o); w.frustumCulled = false; w.matrixAutoUpdate = false; light.shadow.casters.add(w); }
    }
    houses.push({ at: new THREE.Vector3(h.at[0], h.y, h.at[1]), group });
  }

  const S0 = S.slice(), burnt = new Float32Array(S.length / 6), bared = new Float32Array(S.length / 6); let changed = false;

  // --- choosing what to draw -------------------------------------------------------------------------
  // the pictures of far trees are drawn nearest first, so that what they hide costs nothing
  const MOST = pics.s.a.count, BINS = 1024, binOf = new Uint16Array(MOST), bins = new Uint32Array(BINS + 1), copyA = new Float32Array(MOST * 4), copyB = new Float32Array(MOST * 4);
  const inOrder = p => { const { s } = pics, n = s.n, a = s.a.array, b = s.b.array; bins.fill(0); for (let i = 0; i < n; i++) { const d = len(a[i * 4] - p.x, a[i * 4 + 2] - p.z); bins[(binOf[i] = Math.min(BINS - 1, Math.log2(d + 8) * 128 - 384 | 0)) + 1]++; } for (let i = 0; i < BINS; i++) bins[i + 1] += bins[i]; copyA.set(a.subarray(0, n * 4)); copyB.set(b.subarray(0, n * 4)); for (let i = 0; i < n; i++) { const to = bins[binOf[i]]++, k = to * 4, j = i * 4; for (let c = 0; c < 4; c++) { a[k + c] = copyA[j + c]; b[k + c] = copyB[j + c]; } } };
  const wait = [[], [], [], []]; let hidden = []; const hide = v => { hidden = v; for (const o of [out.leavesInAir, out.motes, out.smoke, out.mist, out.eyes]) if (o) o.visible = !v.includes('air'); };
  const planes = new THREE.Frustum(), PM = new THREE.Matrix4(), wideCam = new THREE.PerspectiveCamera(), ball = new THREE.Sphere(), lastP = new THREE.Vector3(1e9, 0, 0), lastD = new THREE.Vector3(), D = new THREE.Vector3(); let lastLod = 0, fit1 = 1;      // fit1: how far the detail is drawn in when a view holds more triangles than the chip should be given
  const put = (s, i, sink) => { const j = i * 6, n = s.n++ * 4, a = s.a.array, b = s.b.array; a[n] = S[j]; a[n + 1] = S[j + 1] - sink * S[j + 4]; a[n + 2] = S[j + 2]; a[n + 3] = S[j + 3]; b[n] = S[j + 4]; b[n + 1] = S[j + 5]; b[n + 2] = burnt[i]; b[n + 3] = bared[i]; };
  const flush = s => { if (s.bundle) { for (const i of s.rows) s.bundle.set(i, s.n); s.bundle.fill(s.a, s.n * 4); s.bundle.fill(s.b, s.n * 4); return; } for (const o of s.meshes) { o.visible = s.n > 0; o.geometry.instanceCount = s.n; } if (s.n) for (const t of [s.a, s.b]) { t.clearUpdateRanges(); t.addUpdateRange(0, s.n * 4); t.needsUpdate = true; } };
  function choose(camera, force = false) {
    camera.getWorldDirection(D); const p = camera.position; if (!force && !changed && lastLod === u.lod && p.distanceToSquared(lastP) < .36 && D.dot(lastD) > .9994) { many?.sync(); return false; } changed = false; lastP.copy(p); lastD.copy(D); lastLod = u.lod;
    wideCam.copy(camera, false); wideCam.clearViewOffset(); wideCam.fov = camera.fov + 6; wideCam.updateProjectionMatrix(); wideCam.updateMatrixWorld(true); planes.setFromProjectionMatrix(PM.multiplyMatrices(wideCam.projectionMatrix, wideCam.matrixWorldInverse), wideCam.coordinateSystem);
    const s = pics.s; s.n = 0;
    for (const L of lists) {
      for (const v of L.level) v.n = 0; if (hidden.some(h => L.kind.startsWith(h))) { L.level.forEach(flush); continue; } const { k } = L, d0 = k.steps.map((x, i) => x * u.lod * (i < 2 ? Math.sqrt(fit1) : fit1)), isTree = LAYER.indexOf(L.kind), P = isTree >= 0 ? pictures[L.kind] : null;
      for (let i = L.from; i < L.from + L.n; i++) {
        const j = i * 6, x = S[j], y = S[j + 1], zz = S[j + 2], sc = S[j + 4], d = len(x - p.x, y - p.y, zz - p.z) / (P && sc < 1 ? Math.sqrt(sc) : 1) - (P ? 3 : 0); if (!P && d > d0[3]) continue;
        ball.center.set(x, y + k.h * sc * .5, zz); ball.radius = Math.max(k.r, k.h * .5) * sc * 1.1; if (!planes.intersectsSphere(ball)) continue;
        if (d < d0[3]) { const l = d < d0[0] ? 0 : d < d0[1] ? 1 : d < d0[2] ? 2 : 3; if (k.parts.length > 1) { const w = wait[l]; let q = w.length; while (q && w[q - 1].d > d) q--; w.splice(q, 0, { i, d }); } else put(L.level[l], i, k.sink); }
        // before a tree becomes a picture, the picture has already faded in where it stands
        if (P && d > d0[3] * .9) { const n = s.n++ * 4, a = s.a.array, b = s.b.array, h = P.half * sc; a[n] = x; a[n + 1] = y; a[n + 2] = zz; a[n + 3] = S[j + 3]; b[n] = h; b[n + 1] = h * 2; b[n + 2] = isTree * 8 + .9 * Math.min(1, (d / d0[3] - .9) * 10); b[n + 3] = S[j + 5]; }
      }
      if (k.parts.length > 1) for (let l = 0; l < 4; l++) { for (const w of wait[l]) put(L.level[l], w.i, k.sink); wait[l].length = 0; }      // nearest first: the chip skips the boughs that others already hide
      L.level.forEach(flush);
    }
    for (let v = 0; v < 4; v++) { const [f, c] = place.items['grove' + v] ?? [0, 0]; for (let i = f; i < f + c; i++) { const j = i * 6, sc = S[j + 4]; if ((S[j] - p.x) * D.x + (S[j + 2] - p.z) * D.z < -40) continue; ball.center.set(S[j], S[j + 1] + 10, S[j + 2]); ball.radius = 26 * sc; if (!planes.intersectsSphere(ball)) continue; const n = s.n++ * 4, a = s.a.array, b = s.b.array; a[n] = S[j]; a[n + 1] = S[j + 1] - 2.6; a[n + 2] = S[j + 2]; a[n + 3] = 0; b[n] = 25 * sc; b[n + 1] = 25 * sc; b[n + 2] = (5 + Math.floor(S[j + 5] * 2.999)) * 8 + v * 2; b[n + 3] = S[j + 5]; } }
    if (hidden.includes('pictures')) s.n = 0; inOrder(p); flush(s);
    for (const h of houses) { const d = h.at.distanceTo(p), l = d < 30 * u.lod ? 0 : d < 75 * u.lod ? 1 : d < 210 * u.lod ? 2 : 3; h.group.forEach((o, i) => { o.visible = i === l; }); }
    if (many) { many.sync(); fit1 = Math.min(1, Math.max(.45, fit1 * (1 + .5 * (Math.sqrt(u.budget / Math.max(many.tris, 1)) - 1)))); } return true;
  }
  /** What fire, gravity and the rest do to single things: i is its place in the list. */
  const touch = (i, burn, melt) => { const b = Math.min(1, Math.max(0, burnt[i] + burn)), m = Math.min(1, Math.max(0, bared[i] + melt)); if (b === burnt[i] && m === bared[i]) return; burnt[i] = b; bared[i] = m; changed = true; }, move = (i, x, y, z, turn, scale) => { const j = i * 6; S[j] = x; S[j + 1] = y; S[j + 2] = z; if (turn !== undefined) S[j + 3] = turn; if (scale !== undefined) S[j + 4] = scale; changed = true; }, mend = () => { S.set(S0); burnt.fill(0); bared.fill(0); changed = true; };
  const V3 = new THREE.Vector3();
  const P0 = L => LAYER.includes(L.kind);
  function chooseCasters(p) { // what can throw a shadow into the live area, one level simpler than the picture
    const { cam, half } = light.shadow; for (const L of lists) { if (!L.k.cast) continue; const { k } = L; for (const v of L.shade) v.n = 0;
      for (let i = L.from; i < L.from + L.n; i++) { const j = i * 6, sc = S[j + 4], r = Math.max(k.r, k.h * .5) * sc; V3.set(S[j], S[j + 1] + k.h * sc * .5, S[j + 2]).applyMatrix4(cam.matrixWorldInverse); if (Math.abs(V3.x) > half + r || Math.abs(V3.y) > half + r || V3.z > -90) continue; const d = len(S[j] - p.x, S[j + 2] - p.z), t = k.steps; if (k.h < 1.2 && d > t[2]) continue; put(L.shade[L.kind === 'hero' ? 1 : d < (P0(L) ? 7 : t[0] * .9) ? 1 : d < (P0(L) ? 24 : t[1]) ? 2 : 3], i, k.sink); }
      L.shade.forEach(flush); }
    shades?.forEach(b => b.sync());
  }
  return Object.assign(out, { u, material, dress, many, shades, lists, pics, houses, homes, place, choose, chooseCasters, hide, mirrorCards, crowns, spots: S, texOf, KINDS, burnt, bared, touch, move, mend, homeOf: i => S0.subarray(i * 6, i * 6 + 6) });
}
