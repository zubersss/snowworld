// How loud he is. Everything he does adds to it, wind and running water cover it, and it fades. The dead listen to this far more than they look: a walk is heard at about ten steps, a run at thirty, a blast across the valley.
export function createNoise(weather, ground) {
  const n = { level: 0, last: null, cover: 0, ears: 1,      // ears: how well they hear on the way he has chosen
    /** amount: 1 = a tap of wind; heard within about 40 m times the amount */
    add(amount, x, z) { amount *= n.ears; n.total = (n.total ?? 0) + amount; n.level = Math.min(3, n.level + amount * (1 - n.cover * .6)); n.last = { x, z, reach: 40 * amount * (1 - n.cover * .6), t: 0 }; },
    update(dt, x, z, speed) { n.cover = Math.min(1, .35 * weather.u.strength.value * (.3 + weather.gustAt(x, z)) + .5 * Math.max(0, 1 - Math.max(0, ground.riverDist(x, z)) / 12)); n.level = Math.max(n.level * Math.exp(-dt * .45), speed > 2.6 ? .30 : speed > .4 ? .10 : 0); if (n.last) n.last.t += dt; },
  }; return n;
}
