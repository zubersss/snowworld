// The two things that keep the game free: one ad he may watch to stand up again, once in a run, and Magus Valley Premium, bought once.
// The buying and the showing are done by the app round the game (ios/MagusValley/Shop.swift and Ads.swift). Here it is only known what they say, and nothing is ever asked for twice.
import * as phone from './phone.js';

export const shop = {
  /** has he bought Premium? The app asks Apple; the page never decides it by itself */
  premium: !!phone.facts.premium, price: phone.facts.price ?? null, state: 'idle', word: '', sells: !!phone.facts.sells, ads: !!phone.facts.ads, ad: 'none',
  onchange: null,
  buy() { if (shop.premium || shop.state === 'busy') return; set({ state: 'busy', word: '' }); phone.shop('buy'); },
  restore() { if (shop.state === 'busy') return; set({ state: 'busy', word: '' }); phone.shop('restore'); },
  refresh() { if (shop.sells) phone.shop('ask'); },
  /** Gets one ready, if that needs no question first. Never for somebody who has Premium. */
  ready() { if (shop.ads && !shop.premium && shop.ad === 'none') { shop.ad = 'loading'; phone.ad('load'); } },
  /** Shows it. Answers once: 'earned', or why not: 'left', 'none', 'offline', 'failed'. Whatever comes after that is not listened to. */
  watch(token) {
    if (shop.premium || !shop.ads || showing) return Promise.resolve('failed');
    return new Promise(done => { const t = setTimeout(() => end('none'), 25000); const end = v => { if (showing?.token !== token) return; clearTimeout(t); showing = null; shop.ad = 'none'; done(v); }; showing = { token, end, begun: () => clearTimeout(t) }; phone.ad('show', token); });
  },
  /** he does not want to wait any longer */
  forget() { const s = showing; if (s) { phone.ad('stop', s.token); s.end('left'); } }, get waiting() { return !!showing; },
};
let showing = null; const set = o => { Object.assign(shop, o); shop.onchange?.(); };
phone.on('shop', v => { const had = shop.premium; set({ ...(typeof v.premium === 'boolean' ? { premium: v.premium } : {}), ...(v.price ? { price: v.price } : {}), ...(v.state ? { state: v.state } : {}), word: v.word ?? '', ...(typeof v.sells === 'boolean' ? { sells: v.sells } : {}) }); if (!had && shop.premium) shop.ad = 'none'; });
phone.on('ad', v => {
  if (v.token === undefined) { shop.ad = v.state; shop.onchange?.(); return; }      // about getting one ready
  if (v.token !== showing?.token) return; if (v.state === 'begun') showing.begun(); else showing.end(v.state);
});
