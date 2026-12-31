// For the builder only: walks through every screen by itself, so that a pretended iPhone can be photographed on each. ?tour
export const at = { name: null, n: 0 };
/** posters: pictures the game drew on another machine, put behind the menus here, because the build machine's pretended chip cannot draw the valley itself */
export async function tour({ d, seconds = 15, posters = false }) {
  const wait = s => new Promise(r => setTimeout(r, s * 1000)), press = q => document.querySelector(q)?.dispatchEvent(new MouseEvent('click', { bubbles: true })) ?? null, poster = n => { const c = document.getElementById('view'); c.style.opacity = n ? 0 : 1; document.body.style.background = !n ? '' : n[0] === '#' ? n : `#0c0a0e url(assets/poster/${n}.jpg) center/cover`; }, stop = async (name, act, s = seconds) => { act?.(); await wait(1.5); at.name = name; at.n++; await wait(s); };
  /** the same screen over black and over white: from the two it is worked out what the screen itself draws, for the store's pictures */
  const cut = async (name, n) => { if (!posters) return; for (const [k, c] of [['b', '#000'], ['w', '#fff']]) { poster(c); await stop(`ui-${name}-${k}`, null, 15); } poster(n); };
  const show = n => posters && poster(n); show('home');
  await stop('ways', () => press('[data-do=ways]')); press('[data-do=home]'); show('coat'); await stop('coat', () => press('[data-do=coat]')); await cut('coat', 'coat'); press('[data-do=home3]'); show('home');
  await stop('records', () => press('[data-do=records]')); for (const t of ['deeds', 'settings', 'premium', 'privacy', 'credits']) await stop(t, () => press(`[data-tab=${t}]`)); press('[data-do=close]'); await stop('home'); await cut('home', 'home');
  show('play'); await stop('play', () => d.go('road')); d.play.fate.safe = true; for (const k of ['walk', 'look', 'cast', 'send', 'pick', 'noise', 'door']) d.kept.learnt[k] = 1; d.lessons.clear(); d.hud.say('', .1);
  for (const [n, id] of [['storm', 'storm'], ['fire', 'fire'], ['light', 'light'], ['water', 'water']]) { show(n); await stop(n, () => { d.hours.set(1); d.play.powers.pick(id); }); await cut(n, n); }
  await stop('wheel', () => d.play.powers.pad.setOpen(true)); await cut('wheel', 'water'); d.play.powers.pad.setOpen(false); await stop('halt', () => d.halt()); d.unhalt(); await wait(1); const F = d.play.fate; F.safe = false; F.grace = 0; F.shield = 0; F.from = d.play.horde.list[0] ?? null; F.hurt(9, 1, 0, 'slam'); await wait(6); await stop('end'); await cut('end', 'play'); at.name = 'over';
}
/** ?fall : sets out and falls, and leaves the rest to whoever holds the phone */
export async function fall({ d }) { const wait = s => new Promise(r => setTimeout(r, s * 1000)); d.go('road'); await wait(4); const F = d.play.fate; F.grace = 0; F.hurt(9, 1, 0, 'slam'); }
