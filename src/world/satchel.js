// The case of medicine: a small wooden box with leather straps and brass corners, set down in the snow by a courier who did not come back for it. A little light stands beside it.
import * as THREE from 'three/webgpu';
import { Fn, vec3, vec4, float, attribute, texture, max, normalize, dot, varying, mix, smoothstep, positionGeometry, normalGeometry, sin, cos } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uniform } from '../shared.js';

const WOOD = [.155, .088, .052], HIDE = [.060, .036, .028], BRASS = [.62, .43, .17], GLASS = [.35, .62, .52];
const piece = (w, h, d, r, x, y, z, c, turn = 0) => { const g = new RoundedBoxGeometry(w, h, d, 2, r); if (turn) g.rotateX(turn); g.translate(x, y, z); g.setAttribute('col', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => c[i % 3]), 3)); g.deleteAttribute('uv'); return g; };
export function createSatchel({ scene, light, ground, gusts }) {
  const W = .46, H = .24, D = .28, parts = [piece(W, H, D, .018, 0, H / 2, 0, WOOD), piece(W + .012, .075, D + .012, .020, 0, H + .034, 0, WOOD.map(v => v * 1.15))];
  for (const x of [-.13, .13]) parts.push(piece(.042, H + .082, D + .026, .008, x, (H + .08) / 2, 0, HIDE), piece(.050, .044, .014, .005, x, H - .012, D / 2 + .018, BRASS));
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [.022, H - .022]) parts.push(piece(.052, .042, .052, .009, x * (W / 2 - .020), y, z * (D / 2 - .020), BRASS));
  parts.push(piece(.17, .020, .022, .008, 0, H + .088, 0, HIDE)); for (const [x, t] of [[-.075, 1.35], [.02, 1.2]]) parts.push(piece(.030, .115, .030, .012, x * 1.6 + .02, .035, D / 2 + .10 + x * .3, GLASS, t));
  const e = mergeGeometries(parts), at = uniform(new THREE.Vector4(0, -50, 0, 0)), col = attribute('col', 'vec3'), c = cos(at.w), s = sin(at.w), turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))), p = turn(positionGeometry).add(at.xyz), P = varying(p), N = varying(turn(normalGeometry)), K = varying(col), sun = varying(light.sunBaked(p, float(1)));
  const m = new THREE.MeshBasicNodeMaterial({ fog: false }); m.positionNode = p;
  m.colorNode = Fn(() => {
    const n = normalize(N), grain = texture(gusts.fluff, vec3(P.x.add(P.z).mul(3.1), P.y.mul(14), 0).xy).r, day = light.u.level, snow = smoothstep(.55, .85, n.y.add(grain.sub(.5).mul(.6))).mul(smoothstep(.16, .26, P.y.sub(at.y))), al = mix(K.mul(grain.mul(.7).add(.65)), vec3(.80, .84, .92), snow.mul(.85));
    const shade = vec3(.40, .45, .58).mul(day).mul(n.y.mul(.3).add(.7)).add(light.u.sun.mul(sun).mul(max(dot(n, light.u.sunDir), 0)).mul(.32));
    return vec4(al.mul(shade).add(light.lamps.around(P, n, float(1)).mul(al).mul(.9)), 1);
  })(); m.colorNode = ground.hazed(p, m.colorNode);
  const o = new THREE.Mesh(e, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 6; o.visible = false; scene.add(o); let lamp = null;
  return {
    get out() { return o.visible; }, x: 0, z: 0,
    put(x, z, yaw = 0) { const y = ground.height(x, z) - .02; this.x = x; this.z = z; at.value.set(x, y, z, yaw); o.visible = true; lamp ??= light.lamps.lit({ x, y, z, r: 5.2, g: 2.7, b: 1.0, reach: 13, size: .06, restless: .3, seed: 7 }); Object.assign(lamp, { x: x + .5, y: y + .55, z: z + .2 }); },
    away() { o.visible = false; lamp?.out(); lamp = null; at.value.y = -50; },
    /** shown once behind the loading screen */
    show(x, z) { this.put(x, z); },
  };
}
