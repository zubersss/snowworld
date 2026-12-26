// Values every drawing reads (wind, light, mist, hours) go to the graphics chip once per picture, not once per thing drawn.
import { Matrix4, Vector4 } from 'three/webgpu';
import { uniform as one, uniformArray as many, renderGroup, varyingProperty, vec2, vec4, vec3, max, screenCoordinate, cameraPosition, smoothstep, select, dot, length, float } from 'three/tsl';
export const uniform = (...a) => one(...a).setGroup(renderGroup);
/** the world's own clock, in seconds. Everything that sways, flows or flickers by itself reads this, so all of it can stand still */
export const time = uniform(0);
export const uniformArray = (...a) => many(...a).setGroup(renderGroup);

// --- what has moved since the last picture ----------------------------------------------------------
// Every picture remembers the one before it. Whatever moves by itself says how far it has come on the screen, and its place in the last picture is looked up exactly there:
// so a branch in the wind and a walking man stay as sharp as the ground they stand on. What never says anything stands still.
/** how the last picture was taken: from where, and at what time */
export const before = { view: uniform(new Matrix4()), time: uniform(0), run: uniform(0) };      // run: how far the gusts had come
export const moved = varyingProperty('vec2', 'moved');
/** now and was: where a point is, and where it was a picture ago */
export const trail = (now, was) => { const a = before.view.mul(vec4(now, 1)).toVar(), b = before.view.mul(vec4(was, 1)).toVar(); return a.xy.div(max(a.w, .05)).sub(b.xy.div(max(b.w, .05))).mul(vec2(.5, -.5)); };

/** Sixteen different values, one for each point of every 4 x 4 block, always the same ones: a march that starts at another place in each point of a block,
    and is then averaged over whole blocks, is as smooth as one with sixteen times the steps, and nothing in it ever flickers. */
export const sixteenth = () => { const p = screenCoordinate.xy.floor(), a = p.mod(2), b = p.div(2).floor().mod(2), m = q => q.x.mul(2).add(q.y.mul(3)).mod(4); return m(a).mul(4).add(m(b)).add(.5).div(16); };
/** a value from 0 to 1 for each small cell of space, always the same one: for things that thin out bit by bit */
export const speck = (p, size) => p.div(size).floor().dot(vec3(12.9898, 78.233, 37.719)).sin().mul(43758.5453).fract();

/** Where the magus stands. A cloud is a flat card, and one that stands through him would cut him in two: so whatever hangs beside him is drawn wholly behind him or wholly before him
    (moved along the line of sight, and grown by as much, which looks the same), and is gone in the moment it goes from one to the other. pos: a corner of the card, c: its middle, s: its half width. */
export const man = uniform(new Vector4(0, -1e3, 0, 0));
export const beside = (pos, c, s) => {
  const d = c.sub(cameraPosition), far = d.length(), v = d.div(far), m = man.xyz.sub(cameraPosition), deep = dot(m, v), near = smoothstep(s.mul(1.3).add(1.4), s.mul(1.3).add(.5), length(m.sub(v.mul(deep)))), e = far.sub(deep).add(1.1);
  return { pos: cameraPosition.add(pos.sub(cameraPosition).mul(max(select(e.greaterThan(0), float(2.25).sub(e), float(0)), 0).mul(near).div(far).add(1))), k: smoothstep(0, .4, e.abs()).oneMinus().mul(near).oneMinus() };
};
