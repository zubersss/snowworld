// Scanned dusk sky (Poly Haven, CC0), the live sun and the valley haze.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, uniform, texture, atan, asin, mix, max, exp, positionWorld, cameraPosition, normalize, fog, dot, abs, select, normalWorldGeometry, smoothstep, cos, sin, clamp } from 'three/tsl';

const HDRI_SUN = 37.3;                       // where the glow sits in the scan, degrees
export async function createSky(g, scene) {
  const [sky, light] = await Promise.all([g.hdr('sky'), g.hdr('light')]);
  sky.wrapS = THREE.RepeatWrapping; sky.minFilter = sky.magFilter = THREE.LinearFilter; sky.generateMipmaps = false;
  light.mapping = THREE.EquirectangularReflectionMapping;

  const u = { sunDir: uniform(new THREE.Vector3(0, .3, -1)), turn: uniform(0), haze: uniform(.0013), hazeFall: uniform(.022), hazeTint: uniform(new THREE.Color(.78, .92, 1.16)), gain: uniform(.4), glow: uniform(1), core: uniform(.55), warm: uniform(.1), low: uniform(new THREE.Vector3(.96, .92, 1.04)), high: uniform(new THREE.Vector3(.5, .68, 1.0)), near: uniform(new THREE.Vector3(1.24, 1.04, .7)) };

  const sample = Fn(([d]) => {
    const c = cos(u.turn), s = sin(u.turn), x = d.x.mul(c).sub(d.z.mul(s)), z = d.x.mul(s).add(d.z.mul(c));
    const row = float(.5).sub(asin(clamp(d.y, -1, 1)).div(Math.PI)).mul(512 / 272);
    return texture(sky, vec2(atan(z, x).div(Math.PI * 2).add(.5), float(1).sub(clamp(row, .002, .995)))).level(0).rgb;
  });
  // the painted sky: the scan, warmed to peach round the glow and cooled to lavender away from it
  const skyColor = Fn(([d]) => {
    const s = sample(vec3(d.x, max(d.y, .012), d.z)), t = max(dot(d, u.sunDir), 0), warm = t.pow(5), core = t.pow(90);
    const high = smoothstep(.1, .75, d.y), tint = mix(mix(u.low, u.high, high), u.near, warm);
    return s.mul(tint).mul(u.gain).add(vec3(1.0, .8, .55).mul(core.mul(u.core)).add(vec3(1, .68, .4).mul(warm.mul(u.warm))).mul(u.glow));
  });

  const sun = new THREE.DirectionalLight(new THREE.Color(1, .79, .52), 6.8);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -75; sc.right = sc.top = 75; sc.near = 1; sc.far = 420;
  sun.shadow.bias = -.0006; sun.shadow.normalBias = .25; sun.shadow.radius = 3.5;
  scene.add(sun, sun.target);

  const api = {
    u, sun, skyColor,
    /** az: degrees clockwise from north, el: degrees up. Turns the scan so its glow follows the sun. */
    setSun(az, el) {
      const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
      u.sunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
      const now = Math.atan2(u.sunDir.value.z, u.sunDir.value.x), scan = THREE.MathUtils.degToRad(HDRI_SUN);
      u.turn.value = scan - now; scene.environmentRotation.set(0, scan - now, 0);
    },
    follow(p) { // keeps the shadow area on whole shadow pixels so edges do not crawl
      const size = (sc.right - sc.left) / sun.shadow.mapSize.x, q = p.clone().divideScalar(size).round().multiplyScalar(size);
      sun.target.position.copy(q); sun.position.copy(q).addScaledVector(u.sunDir.value, 210); sun.target.updateMatrixWorld();
    },
  };

  scene.backgroundNode = skyColor(normalWorldGeometry);
  scene.environment = light; scene.environmentIntensity = .75;

  const amount = Fn(() => {
    const v = positionWorld.sub(cameraPosition), dist = v.length(), b = u.hazeFall, dy = v.y.mul(b), base = exp(cameraPosition.y.mul(b).negate());
    const h = select(abs(dy).lessThan(.01), float(1), float(1).sub(exp(dy.negate())).div(select(abs(dy).lessThan(.01), float(1), dy)));
    return float(1).sub(exp(dist.mul(u.haze).mul(base).mul(h).negate())).mul(smoothstep(0, 14, dist));
  });
  const hazeColor = Fn(() => { const d = normalize(positionWorld.sub(cameraPosition)); return skyColor(normalize(vec3(d.x, max(d.y, .045), d.z))).mul(u.hazeTint); });
  scene.fogNode = fog(hazeColor(), amount());
  return api;
}
