// What the dead do to him: wounds, being held, thrown down and dragged at, breaking free, dying, and beginning again. Nothing is shown in numbers:
// the picture loses its colour, his heart and breath are heard, he slows. Only what he must know at that moment is written.
import { smooth } from '../magus/quat.js';

export function createFate({ magus, acts, film, sound, buzz, root, powers, gusts, weather }) {
  const { walker, body } = magus, s = walker.s, el = document.createElement('div'), spine = body.I('spine_03'), KEEP = 'magus-longest'; el.id = 'fate'; el.innerHTML = '<p id="tell"></p><div id="fallen" hidden><h2></h2><p></p><small></small></div>'; root.after(el); const tell = el.firstChild, card = el.lastChild;
  const clock = t => { const m = Math.floor(t / 60), k = Math.floor(t % 60); return m ? `${m} minute${m > 1 ? 's' : ''}${k ? ` ${k} second${k > 1 ? 's' : ''}` : ''}` : `${k} second${k === 1 ? '' : 's'}`; }; let best = 0; try { best = +localStorage.getItem(KEEP) || 0; } catch { /* not kept on this phone */ }
  const F = {
    life: 1, cap: 1, over: false, safe: false, holder: null, kind: null, down: false, away: 0, sway: 0, chest: [0, 0, 0], hips: [0, 0, 0], y: 0, time: 0, grace: 0, calm: 9, dread: 0, struggle: 0, flash: 0, told: 0, horde: null, onend: null, ready: false, get busy() { return !!F.holder || acts.busy; }, get best() { return best; },
    /** how fast he can still go, 0..1 */
    get pace() { return (F.life < .45 ? .78 + .22 * F.life / .45 : 1) * (1 - .45 * F.dread); },
    hurt(k, dx, dz, how) {
      if (F.over || F.safe || (F.grace > 0 && !F.holder)) return; F.life -= k * (1 + .12 * ((F.nights ?? 1) - 1)); F.cap = Math.max(.35, F.cap - k * .22); F.calm = 0; F.flash = Math.min(1, F.flash + .35 + k * 2.4); F.push?.(dx, dz, k); buzz(how === 'bite' || how === 'leg' ? 22 : [30, 20, 60]); sound.hurt?.(how, F.life);
      if (F.life <= 0) return die(dx, dz, how); if (!F.holder) F.grace = .45; if (how === 'slam' && !acts.busy && acts.swim < .3) { powers.cancel(); s.yaw = Math.atan2(-dx, -dz); acts.play('stagger', { rate: 1.35, over: .12 }); }
    },
    hold(b) { if (F.busy || F.over || F.safe || F.grace > 0) return false; F.holder = b; F.kind = 'held'; start(); s.yaw = Math.atan2(b.fig.x - s.x, b.fig.z - s.z); acts.play('held', { stay: true, over: .25 }); return true; },
    fell(b, dx, dz) { if (F.holder || F.over || F.safe || F.down || acts.swim > .3) return false; F.holder = b; F.kind = 'down'; F.down = true; start(); s.yaw = Math.atan2(-dx, -dz); F.away = Math.atan2(dx, dz); acts.play('fall_back', { rate: 1.5, over: .14, stay: true, lie: 1 }); F.t = 0; F.grace = 0; F.hurt(.10, dx, dz, 'fall'); return true; },
    snatch(b) { if (F.busy || F.over || F.safe || acts.swim > .3) return false; F.holder = b; F.kind = 'leg'; start(); F.hurt(.05, 0, 0, 'leg'); return true; },
    /** he fights: a sweep of the thumb, or a tap */
    fight(k) { if (!F.holder) return; F.struggle += k / (F.kind === 'down' ? 1500 : 1150); F.sway = Math.min(1, F.sway + k / 260); if ((F.beat = (F.beat ?? 0) + k) > 160) { F.beat = 0; buzz(9); sound.strain?.(); } if (F.struggle >= 1) F.free(true); },
    free(won) {
      const b = F.holder; if (!b) return; F.holder = null; F.struggle = 0; tell.classList.remove('on'); if (won) { F.grace = F.kind === 'down' ? 2.5 : 1.7; const a = Math.atan2(b.fig.x - s.x, b.fig.z - s.z); if (!['thrown', 'reel', 'broken'].includes(b.state)) { F.horde.shove(b, Math.sin(a) * 4.2, Math.cos(a) * 4.2, 1.3, .12); } gusts.cast(s.x, s.z, Math.sin(a), Math.cos(a), .45); sound.blast(1); buzz([20, 20, 40]); }
      if (F.over) return; if (F.kind === 'down') { acts.play('rise_back', { rate: 2.1, over: .3, at: .08 }); F.getting = .9; } else if (F.kind === 'held') { if (won) acts.play('stagger', { rate: 1.7, over: .2 }); else acts.stop(.35); } F.kind = null;
    },
    howl(d) { const k = smooth(20, 5, d); F.dread = Math.max(F.dread, k); F.flash = Math.min(1, F.flash + .3 * k); F.shake?.(.7 * k); powers.cancel(); buzz([40, 30, 40, 30, 80]); },
    /** a line that shows for a few seconds and never again */
    tip(text, key) { if (F.holder || F.over || (F.tips ??= new Set()).has(key)) return; F.tips.add(key); tell.textContent = text; tell.classList.add('on', 'tip'); clearTimeout(F.tipping); F.tipping = setTimeout(() => { if (!F.holder) tell.classList.remove('on'); }, 6500); },
    reset() { Object.assign(F, { life: 1, cap: 1, over: false, holder: null, kind: null, down: false, sway: 0, time: 0, grace: 4, calm: 9, dread: 0, struggle: 0, flash: 0, ready: false, cold: 0 }); card.hidden = true; el.classList.remove('dark'); tell.classList.remove('on'); film.u.hurt.value = film.u.flash.value = 0; },
    update(dt, on) {
      if (on && !F.over) F.time += dt; F.grace = Math.max(0, F.grace - dt); F.calm += dt; F.dread = Math.max(0, F.dread - dt * .45); F.flash *= Math.exp(-dt * 2.2); F.sway *= Math.exp(-dt * 5); F.y = magus.floor(); const P = body.P; F.chest[0] = P[spine * 3]; F.chest[1] = P[spine * 3 + 1]; F.chest[2] = P[spine * 3 + 2]; F.hips[0] = P[0]; F.hips[1] = P[1]; F.hips[2] = P[2];
      if (F.holder) { F.struggle = Math.max(0, F.struggle - dt * .10); F.t += dt; if (F.kind === 'down' && F.t > .8 && acts.name === 'fall_back') acts.play('struggle', { stay: true, lie: 1, over: .3 }); if (F.kind === 'leg') { const f = F.holder.fig; s.vx = s.vz = 0; if (Math.hypot(f.x - s.x, f.z - s.z) > 2.2) F.free(false); } acts.player.rate = F.kind === 'leg' ? acts.player.rate : (acts.name === 'fall_back' ? 1.5 : .9 + F.sway * 1.6); }
      if (F.getting > 0 && !F.holder) { F.getting -= dt; if (F.getting <= 0) F.down = false; }
      // the river in winter takes its share
      if (acts.cold > 14 && !F.over) { F.cold = (F.cold ?? 0) + dt; if (F.cold > 1) { F.cold = 0; F.life -= .022; F.calm = 0; if (F.life <= 0) die(0, 0, 'cold'); } }
      if (!F.over && F.calm > 7 && F.life < F.cap) F.life = Math.min(F.cap, F.life + dt * .016); if (!F.over && F.calm > 30) F.cap = Math.min(1, F.cap + dt * .002);
      const low = smooth(.75, .1, F.life), beat = .5 + .5 * Math.sin(F.time * (4.5 + 3 * low)); film.u.hurt.value += ((F.over ? 1 : low * (.86 + .14 * beat)) - film.u.hurt.value) * Math.min(1, dt * 3); film.u.flash.value = Math.min(1, F.flash + F.dread * .3); sound.heart?.(F.over ? 0 : Math.max(low, F.holder ? .75 : 0, F.fear ?? 0), dt); sound.breath?.(F.over ? 0 : Math.max(low * .9, F.holder ? .9 : 0, s.speed > 3 ? .55 : 0, powers.tired * .8, acts.swim * .6), dt);
      if (F.over) { F.t += dt; if (F.t > 2.4 && !el.classList.contains('dark')) el.classList.add('dark'); if (F.t > 4.2 && card.hidden) { card.hidden = false; const top = F.time >= best; card.children[0].textContent = `You lasted ${clock(F.time)}`; card.children[1].textContent = top && best > 0 ? `Longer than ever before. It was ${clock(best)}.` : best > 0 ? `Your longest is ${clock(best)}.` : ''; if (top) { best = F.time; try { localStorage.setItem(KEEP, String(Math.round(best))); } catch { /* not kept */ } } card.children[2].textContent = 'Touch to begin again'; F.ready = true; } }
    },
  };
  const start = () => { powers.cancel(); F.struggle = 0; F.t = 0; F.beat = 0; if (F.told < 4) { F.told++; tell.textContent = F.kind === 'leg' ? 'It has your leg. Sweep your right thumb to tear free' : F.kind === 'down' ? 'Sweep your right thumb to throw it off' : 'Sweep your right thumb to break free, or strike with the third button'; tell.classList.remove('tip'); tell.classList.add('on'); } };
  function die(dx, dz, how) { if (F.over) return; const was = F.kind; F.over = true; F.t = 0; F.life = 0; tell.classList.remove('on'); powers.cancel(); sound.die?.(); buzz([80, 60, 160]); if (F.holder && F.kind !== 'down') { const b = F.holder; F.holder = null; F.horde.set(b, 'hunt'); } F.kind = was; if (was === 'down') acts.play('lie', { rate: .35, stay: true, lie: 1, over: .8 }); else if (acts.swim > .3) { /* he lets go and sinks */ F.sunk = true; } else { s.yaw = dx || dz ? Math.atan2(-dx, -dz) : s.yaw; acts.play(Math.random() < .5 || how === 'slam' ? 'fall_back' : 'fall_face', { rate: 1.05, stay: true, lie: 1, over: .2 }); F.down = true; } }
  addEventListener('pointerdown', () => { if (F.over && F.ready) { F.ready = false; F.onend?.(); } }); addEventListener('keydown', () => { if (F.over && F.ready) { F.ready = false; F.onend?.(); } });
  F.reset(); F.grace = 0; return F;
}
