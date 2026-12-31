// For the builder only: walks through every screen by itself, so that a pretended iPhone can be photographed on each. ?tour
export const at = { name: null, n: 0 };
export async function tour({ d, seconds = 9 }) {
  const wait = s => new Promise(r => setTimeout(r, s * 1000)), press = q => document.querySelector(q)?.dispatchEvent(new MouseEvent('click', { bubbles: true })) ?? null, stop = async (name, act, s = seconds) => { act?.(); await wait(1.5); at.name = name; at.n++; await wait(s); };
  await stop('home'); await stop('ways', () => press('[data-do=ways]')); press('[data-do=home]'); await stop('coat', () => press('[data-do=coat]')); press('[data-do=home3]');
  await stop('records', () => press('[data-do=records]')); for (const t of ['deeds', 'settings', 'premium', 'privacy', 'credits']) await stop(t, () => press(`[data-tab=${t}]`)); press('[data-do=close]');
  await stop('play', () => d.go('road')); d.play.fate.safe = true; await stop('fight', () => { d.play.horde.ring(d.play.magusAt.x, d.play.magusAt.z, d.play.cam.a, [6, 7, 8, 9, 10, 11]); d.play.powers.pick('storm'); });
  await stop('halt', () => d.halt()); d.unhalt(); await wait(1); const F = d.play.fate; F.safe = false; F.grace = 0; F.from = d.play.horde.list[0] ?? null; F.hurt(9, 1, 0, 'slam'); await wait(5); await stop('end'); at.name = 'over';
}
