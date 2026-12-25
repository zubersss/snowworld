// The sky picture (scans from Poly Haven, CC0, graded to the paintings), and the valley haze that takes its colour.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, uniform, texture, atan, asin, max, exp, cameraPosition, normalize, abs, select, positionLocal, positionWorld, clamp, sqrt, dot, smoothstep } from 'three/tsl';

export async function createSky(g, scene, name = 'sunset') {
  const tex = await g.hdr(name); tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false;
  const u = { haze: uniform(.0010), veil: uniform(.05), far: uniform(1.7), fall: uniform(.016), tint: uniform(new THREE.Vector3(.62, .77, .98)), start: uniform(14), gain: uniform(1), sunDir: uniform(new THREE.Vector3(0, 1, 0)), glow: uniform(.5) };
  // rows are packed towards the skyline: v = sqrt(height / 90 degrees)
  const at = Fn(([d]) => { const el = asin(clamp(d.y, 0, 1)).div(Math.PI / 2); return texture(tex, vec2(atan(d.x, d.z.negate()).div(Math.PI * 2), sqrt(el).mul(399 / 400).add(.5 / 400))).level(0).rgb.mul(u.gain); });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
  dome.material.positionNode = positionLocal.mul(16000).add(cameraPosition); dome.material.colorNode = at(normalize(positionWorld.sub(cameraPosition))); dome.frustumCulled = false; dome.renderOrder = 90; scene.add(dome);
  // haze lies in the valley and thins upward; its colour is the sky just above the skyline behind each thing
  const amount = Fn(([p]) => {
    const v = p.sub(cameraPosition), dist = v.length(), dy = v.y.mul(u.fall), base = exp(cameraPosition.y.mul(u.fall).negate()), flat = abs(dy).lessThan(.01), h = select(flat, float(1), float(1).sub(exp(dy.negate())).div(select(flat, float(1), dy)));
    const past = max(dist.sub(u.start), 0); return float(1).sub(exp(past.mul(u.haze).mul(smoothstep(250, 1500, past).mul(u.far).add(1)).mul(base).mul(h).negate()).mul(float(1).sub(u.veil.mul(float(1).sub(exp(past.div(-34)))))));       // a thin veil close by sets the first trees off from the woods behind
  });
  const colour = Fn(([p]) => { const d = normalize(p.sub(cameraPosition)), c = at(normalize(vec3(d.x, .17, d.z))); return c.mul(u.tint).mul(float(1).add(max(dot(d, u.sunDir), 0).pow(5).mul(u.glow))); });
  return { u, at, amount, colour, dome };
}
