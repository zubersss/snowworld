// The camera's film: scene -> light shafts -> bloom -> filmic curve -> painting grade.
import * as THREE from 'three/webgpu';
import { pass, uniform, vec2, vec3, vec4, float, mix, smoothstep, dot, screenUV, screenCoordinate, interleavedGradientNoise, renderOutput, max, clamp, Fn } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { godrays } from 'three/addons/tsl/display/GodraysNode.js';

export function createPost(g, scene, camera, sky) {
  const pipe = new THREE.RenderPipeline(g.renderer); pipe.outputColorTransform = false;
  const u = { exposure: uniform(.74), shafts: uniform(.025), bloom: uniform(.22), contrast: uniform(1.95), sat: uniform(.78), shadow: uniform(new THREE.Vector3(.09, .07, .13)), light: uniform(new THREE.Vector3(.925, .912, .878)), mid: uniform(new THREE.Vector3(-.045, -.012, .05)), vignette: uniform(.2), sharpen: uniform(.35) };
  let scenePass, rays, glow, scale = 1, opt = {};
  const dispose = () => { for (const x of [scenePass, rays, glow]) x?.dispose?.(); scenePass = rays = glow = null; };
  const build = o => {
    dispose(); opt = { msaa: 4, shafts: 24, bloom: true, ...o };
    scenePass = pass(scene, camera, { samples: opt.msaa }); scenePass.setResolutionScale(scale);
    const tex = scenePass.getTextureNode('output'), depth = scenePass.getTextureNode('depth');
    let c = tex.rgb;
    if (scale < .97) { const px = vec2(1).div(vec2(tex.size())), n = tex.sample(screenUV.add(vec2(0, px.y))).rgb.add(tex.sample(screenUV.sub(vec2(0, px.y))).rgb).add(tex.sample(screenUV.add(vec2(px.x, 0))).rgb).add(tex.sample(screenUV.sub(vec2(px.x, 0))).rgb).mul(.25); c = max(c.add(clamp(c.sub(n), -.25, .25).mul(u.sharpen)), 0); }
    if (opt.shafts) {
      rays = godrays(depth, camera, sky.sun); rays.resolutionScale = .5 * scale; rays.raymarchSteps.value = opt.shafts; rays.density.value = .9; rays.maxDensity.value = .7; rays.distanceAttenuation.value = 1.2;
      c = c.add(rays.getTextureNode().r.mul(u.shafts).mul(vec3(1.0, .72, .5)).mul(.32));
    }
    if (opt.bloom) { glow = bloom(tex, 1, .75, .9); glow.setResolutionScale(.5 * scale); c = c.add(glow.rgb.mul(u.bloom)); }
    const out = Fn(() => {
      const film = renderOutput(vec4(c.mul(u.exposure), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb.toVar();
      const l = dot(film, vec3(.3, .59, .11));
      film.assign(mix(vec3(l), film, u.sat)); film.assign(clamp(film, .0001, .9999)); const a = film.pow(u.contrast), b = vec3(1).sub(film).pow(u.contrast); film.assign(a.div(a.add(b))); // smooth S-curve: no hard edge in the sky
      { const g1 = dot(film, vec3(.3, .59, .11)), half = g1.mul(float(1).sub(g1)).mul(4); film.assign(mix(u.shadow, u.light, film).add(u.mid.mul(half))); } // measured from the paintings: darks end in plum, half tones in lavender, lights in soft cream
      const q = screenUV.sub(.5); film.mulAssign(float(1).sub(dot(q, q).mul(u.vignette)));
      return vec4(film.add(interleavedGradientNoise(screenCoordinate.xy).sub(.5).div(255)), 1);
    });
    pipe.outputNode = out(); pipe.needsUpdate = true;
  };
  build();
  return { pipe, u, build, get options() { return opt; }, get scale() { return scale; }, setScale(s) { const was = scale < .97; scale = s; if (was !== (s < .97)) return build(opt); scenePass.setResolutionScale(s); if (rays) rays.resolutionScale = .5 * s; glow?.setResolutionScale(.5 * s); }, render: () => pipe.render() };
}
