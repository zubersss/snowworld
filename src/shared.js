// Values every drawing reads (wind, light, mist, hours) go to the graphics chip once per picture, not once per thing drawn.
import { uniform as one, uniformArray as many, renderGroup } from 'three/tsl';
export const uniform = (...a) => one(...a).setGroup(renderGroup);
/** the world's own clock, in seconds. Everything that sways, flows or flickers by itself reads this, so all of it can stand still */
export const time = uniform(0);
export const uniformArray = (...a) => many(...a).setGroup(renderGroup);
