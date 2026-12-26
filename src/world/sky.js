// The sky picture (scans from Poly Haven, CC0, graded to the paintings), and the valley haze that takes its colour.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, uv, mix, float, texture, atan, asin, acos, cross, max, exp, cameraPosition, normalize, abs, select, positionLocal, positionWorld, clamp, sqrt, dot, smoothstep } from 'three/tsl';
import { uniform } from '../shared.js';

export async function createSky(g, scene, names = ['sunset', 'night']) {
  const skies = await Promise.all(names.map(n => g.hdr(n))), size = skies[0].image, rt = new THREE.RenderTarget(size.width, size.height, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping }), tex = rt.texture;
  // the colour of the air low over the land, as one slow turn round the horizon: mist has no streaks in it
  const low = skies.map(t => { const { data: d, width: w, height: h } = t.image, c = [0, 1, 2].map(() => [0, 0, 0]), f = THREE.DataUtils.fromHalfFloat; let n = 0; for (let j = Math.floor(h * .16); j < h * .46; j += 4) for (let i = 0; i < w; i += 8) { const o = (j * w + i) * 4, a = i / w * Math.PI * 2, X = Math.sin(a), Z = -Math.cos(a); n++; for (let k = 0; k < 3; k++) { const v = Math.min(f(d[o + k]), .5); c[0][k] += v; c[1][k] += v * X * 2; c[2][k] += v * Z * 2; } } return c.map(v => v.map(x => x / n)); });
  const T = uniform(0), LOW = low[0].map(v => uniform(new THREE.Vector3(...v))), mixer = new THREE.NodeMaterial(); mixer.depthTest = mixer.depthWrite = false; mixer.fragmentNode = Fn(() => mix(texture(skies[0], uv()).level(0), texture(skies[1], uv()).level(0), T))(); const quad = new THREE.QuadMesh(mixer);
  const u = { haze: uniform(.0010), veil: uniform(.05), far: uniform(3.2), fall: uniform(.016), tint: uniform(new THREE.Vector3(.62, .77, .98)), start: uniform(14), gain: uniform(1), sunDir: uniform(new THREE.Vector3(0, 1, 0)), glow: uniform(.5), calm: uniform(0), moon: uniform(0), moonDir: uniform(new THREE.Vector3(Math.sin(1.12) * Math.cos(.36), Math.sin(.36), -Math.cos(1.12) * Math.cos(.36))) }, MOON = .0165;
  // rows are packed towards the skyline: v = sqrt(height / 90 degrees)
  const at = Fn(([d]) => { const el = asin(clamp(d.y, 0, 1)).div(Math.PI / 2); return texture(tex, vec2(atan(d.x, d.z.negate()).div(Math.PI * 2), sqrt(el).mul(399 / 400).add(.5 / 400))).level(0).rgb.mul(u.gain); });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
  dome.material.positionNode = positionLocal.mul(16000).add(cameraPosition); dome.material.colorNode = Fn(() => {
    // the moon stands a little lower than its light falls, so it hangs in the branches; thin cloud wears a ring round it
    const d = normalize(positionWorld.sub(cameraPosition)), m = u.moonDir, c = at(d).mul(mix(vec3(1), vec3(.56, .80, 1.0), u.moon)).toVar(), a = acos(clamp(dot(d, m), -1, 1)).toVar(), side = normalize(cross(m, vec3(0, 1, 0))), q = vec2(dot(d, side), dot(d, cross(side, m))).div(MOON), blot = (x, y, r, k) => exp(q.sub(vec2(x, y)).dot(q.sub(vec2(x, y))).div(-r * r)).mul(k), face = float(1).sub(blot(-.35, .3, .34, .34)).sub(blot(.15, .42, .28, .28)).sub(blot(.38, .05, .24, .26)).sub(blot(-.1, -.12, .30, .16)).sub(blot(.1, -.62, .16, .12));
    const cloud = at(normalize(d.add(vec3(0, .02, 0)))).g, disc = smoothstep(MOON * 1.03, MOON * .95, a), halo = exp(a.div(-.030)).mul(.95).add(exp(a.div(-.11)).mul(.34)).add(exp(a.div(-.40)).mul(.10)); return c.add(vec3(.90, .93, .86).mul(halo).mul(cloud.mul(1.5).add(.45).min(1.4)).add(vec3(3.4, 3.2, 2.6).mul(disc).mul(face)).mul(u.moon));
  })(); dome.frustumCulled = false; dome.renderOrder = 90; scene.add(dome);
  const soft = d => LOW[0].add(LOW[1].mul(d.x)).add(LOW[2].mul(d.z));
  // haze lies in the valley and thins upward; its colour is the sky just above the skyline behind each thing
  const amount = Fn(([p]) => {
    const v = p.sub(cameraPosition), dist = v.length(), dy = v.y.mul(u.fall), base = exp(cameraPosition.y.mul(u.fall).negate()), flat = abs(dy).lessThan(.01), h = select(flat, float(1), float(1).sub(exp(dy.negate())).div(select(flat, float(1), dy)));
    const past = max(dist.sub(u.start), 0); return float(1).sub(exp(past.mul(u.haze).mul(smoothstep(250, 1500, past).mul(u.far).add(1)).mul(base).mul(h).negate()).mul(float(1).sub(u.veil.mul(float(1).sub(exp(past.div(-34)))))));       // a thin veil close by sets the first trees off from the woods behind
  });
  const colour = Fn(([p]) => { const d = normalize(p.sub(cameraPosition)), c = mix(at(normalize(vec3(d.x, .10, d.z))), soft(d), u.calm); return c.mul(u.tint).mul(mix(vec3(1), vec3(.80, .92, 1.12), smoothstep(150, 1400, p.sub(cameraPosition).length()).mul(u.calm.oneMinus()))).mul(float(1).add(max(dot(d, u.sunDir), 0).pow(5).mul(u.glow))); });
  /** 0 = the first sky, 1 = the second. */
  const blend = t => { T.value = t; u.moon.value = Math.max(0, t * 2 - 1) ** 2; LOW.forEach((v, i) => v.value.set(...low[0][i].map((x, k) => x + (low[1][i][k] - x) * t))); const r = g.renderer, was = r.getRenderTarget(); r.setRenderTarget(rt); quad.render(r); r.setRenderTarget(was); };
  return { u, at, amount, colour, soft, blend, dome };
}
