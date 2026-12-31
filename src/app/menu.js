// Everything that is read and pressed outside the valley itself: the opening, the choice of a way, the pause, the end of a run, and the book with the journal, the settings and the credits.
import { kept, save, soon, forget } from './store.js';
import { WAYS, wayOf, FEATS, CREDITS, PRIVACY } from './texts.js';
import * as phone from './phone.js';

export const clock = t => { const m = Math.floor(t / 60), s = Math.floor(t % 60), h = Math.floor(m / 60), n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`; return h ? `${n(h, 'hour')} ${n(m % 60, 'minute')}` : m ? `${n(m, 'minute')}${s ? ` ${n(s, 'second')}` : ''}` : n(s, 'second'); };
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], count = (n, one, many = one + 's') => `${WORDS[n] ?? n} ${n === 1 ? one : many}`;
/** on: go(way), resume(run), unpause(), leave(), changed(what) */
export function createMenu({ root, on, tick }) {
  const el = document.createElement('div'); el.id = 'menu'; el.innerHTML = '<div id="home" class="side" hidden></div><div id="halt" class="side" hidden></div><div id="end" hidden></div><div id="book" hidden><nav></nav><div class="page"></div></div>'; root.append(el);
  const $ = q => el.querySelector(q), home = $('#home'), halt = $('#halt'), end = $('#end'), book = $('#book'), nav = book.firstChild, page = book.lastChild, items = L => `<div class="items">${L.map(([id, text, note]) => `<button data-do="${id}"><b>${text}</b>${note ? `<span>${note}</span>` : ''}</button>`).join('')}</div>`;
  let shown = null, back = null, tab = 'journal', sure = 0, facts = {};
  const show = what => { shown = what; home.hidden = what !== 'home' && what !== 'ways'; halt.hidden = what !== 'halt'; end.hidden = what !== 'end'; book.hidden = what !== 'book'; el.className = what ?? ''; document.body.classList.toggle('reading', !!what); };
  const M = {
    get shown() { return shown; },
    /** progress while the valley is made ready, 0 to 1 */
    loading(v, say) { if (shown !== 'load') { show('load'); home.hidden = false; home.innerHTML = '<h1>Magus Valley</h1><p class="lead"></p><div class="thread"><i></i></div>'; } home.querySelector('.thread i').style.transform = `scaleX(${v.toFixed(3)})`; if (say) home.querySelector('.lead').textContent = say; },
    home() {
      const run = kept.run; home.innerHTML = `<h1>Magus Valley</h1><p class="lead">${run ? 'Your run is where you left it.' : 'Carry the medicine down to the last lit windows. Noise draws the dead.'}</p>${items([...(run ? [['resume', 'Go on', `${clock(run.time)}, ${wayOf(run.way).name.toLowerCase()}`]] : []), ['ways', run ? 'Set out anew' : 'Set out'], ['journal', 'Journal'], ['settings', 'Settings']])}`; show('home');
    },
    ways() { home.innerHTML = `<h2>Which way?</h2>${kept.run ? '<p class="lead">The run you left will be given up.</p>' : ''}<div class="items ways">${WAYS.map(w => { const b = kept.best[w.id]; return `<button data-way="${w.id}"><b>${w.name}</b><span>${w.say}${b ? ` Longest: ${clock(b.time)}.` : ''}</span></button>`; }).join('')}</div><button class="line" data-do="home">Back</button>`; show('ways'); },
    /** f: { time, doses, round, homes: [[name, state]], night } */
    halt(f) { facts = f; halt.innerHTML = `<h2>The valley waits</h2>${items([['unpause', 'Go on'], ['settings', 'Settings'], ['leave', 'Leave the valley', 'Your run is kept.']])}<dl class="facts"><dt>So far</dt><dd>${clock(f.time)}</dd><dt>Doses given</dt><dd>${f.doses}</dd><dt>Night</dt><dd>${f.night}</dd>${f.homes.map(([n, s]) => `<dt>${n[0].toUpperCase() + n.slice(1)}</dt><dd>${{ waits: 'waiting', well: 'lit', silent: 'silent' }[s]}</dd>`).join('')}</dl>`; show('halt'); },
    /** f: { time, doses, lost, dead, night, way, before, feats } */
    end(f) { const more = f.before && f.time > f.before.time; end.innerHTML = `<div><h2>You lasted ${clock(f.time)}</h2><p>${more ? `Longer than ever before on ${f.way.name.toLowerCase().replace(/^the /, 'the ')}. It was ${clock(f.before.time)}.` : f.before ? `Your longest is ${clock(f.before.time)}.` : ''}</p><p class="tally">${[f.doses ? count(f.doses, 'door') + ' opened' : 'No door opened', f.lost ? count(f.lost, 'house') + ' gone silent' : '', f.dead ? count(f.dead, 'of the dead', 'of the dead') + ' laid to rest' : ''].filter(Boolean).join(' · ')}</p>${f.feats.length ? `<p class="new">Written in your journal: ${f.feats.map(id => FEATS.find(x => x[0] === id)[1]).join(', ')}</p>` : ''}<div class="row"><button class="main" data-do="again">Set out again</button><button data-do="home2">Back to the overlook</button></div></div>`; show('end'); },
    hide() { show(null); }, book(t) { back ??= shown; tab = t; draw(); show('book'); }, get home_() { return home; },
  };
  const TABS = [['journal', 'Journal'], ['settings', 'Settings'], ['credits', 'Credits'], ['privacy', 'Privacy']];
  const choice = (key, name, say, L) => `<div class="set"><div><b>${name}</b><span>${say}</span></div><div class="pick" role="radiogroup" aria-label="${name}">${L.map(([v, t]) => `<button role="radio" data-set="${key}" data-value="${v}" aria-checked="${String(kept.set[key]) === String(v)}">${t}</button>`).join('')}</div></div>`;
  const slide = (key, name, say, a, b, s) => `<label class="set"><div><b>${name}</b>${say ? `<span>${say}</span>` : ''}</div><input type="range" data-slide="${key}" min="${a}" max="${b}" step="${s}" value="${kept.set[key]}"></label>`;
  const PAGES = {
    journal: () => { const n = FEATS.filter(f => kept.feats[f[0]]).length; return `<h2>Journal</h2>${kept.runs ? `<p>${count(kept.runs, 'run')} so far, and ${count(kept.given, 'door').toLowerCase()} opened.</p>` : '<p>Nothing is written here yet.</p>'}<table>${WAYS.map(w => { const b = kept.best[w.id]; return `<tr><th>${w.name}</th><td>${b ? clock(b.time) : 'not walked yet'}</td><td>${b ? count(b.doses, 'door') : ''}</td></tr>`; }).join('')}</table><h3>${n} of ${FEATS.length} deeds</h3><ul class="deeds">${FEATS.map(([id, name, how]) => `<li class="${kept.feats[id] ? 'done' : ''}"><b>${name}</b><span>${how}</span></li>`).join('')}</ul>`; },
    settings: () => `<h2>Settings</h2>
      ${choice('picture', 'Picture', 'Smooth moves at 60 pictures a second. Fine draws the most detail at a steady 30. By itself chooses for your iPhone.', [['auto', 'By itself'], ['smooth', 'Smooth'], ['fine', 'Fine']])}
      ${slide('bright', 'Brightness', '', .8, 1.35, .05)}${slide('sound', 'Sound', '', 0, 1, .05)}${choice('feel', 'Haptics', 'Casts, blows and your own heart, felt in the hand.', [['true', 'On'], ['false', 'Off']])}
      ${slide('turn', 'Look speed', '', .4, 2, .1)}${choice('flip', 'Look up and down', '', [['false', 'As it is'], ['true', 'Turned round']])}${choice('left', 'Powers under', '', [['false', 'Right thumb'], ['true', 'Left thumb']])}
      ${slide('buttons', 'Button size', '', .85, 1.25, .05)}${choice('shake', 'Camera shake', '', [['1', 'Full'], ['0.4', 'Little'], ['0', 'None']])}
      ${choice('way', 'Show the way', 'The name and distance of the door that waits.', [['always', 'Always'], ['still', 'Standing still'], ['never', 'Never']])}${choice('rate', 'Pictures a second', 'A small number in the corner.', [['false', 'Hidden'], ['true', 'Shown']])}
      ${self.valleyTest ? '<div class="set"><div><b>Speed test</b><span>About eight minutes. It measures this iPhone.</span></div><button data-do="test">Start</button></div>' : ''}
      <div class="set"><div><b>Start over</b><span>Forgets your records, your journal and the run you are on.</span></div><button data-do="forget">${sure ? 'Tap again to forget' : 'Forget'}</button></div>${phone.facts.version ? `<p class="small">Magus Valley ${phone.facts.version} (${phone.facts.build})</p>` : ''}`,
    credits: () => CREDITS, privacy: () => PRIVACY, licences: () => '<h2>Licences</h2><pre>One moment.</pre>',
  };
  const draw = () => { nav.innerHTML = `${TABS.map(([id, t]) => `<button data-tab="${id}" aria-current="${id === tab}">${t}</button>`).join('')}<button class="close" data-do="close">Close</button>`; page.innerHTML = PAGES[tab](); page.scrollTop = 0; page.dataset.tab = tab; if (tab === 'licences') fetch('licences.txt').then(r => r.text()).then(t => { const p = page.querySelector('pre'); if (p) p.textContent = t; }); };
  const act = { resume: () => on.resume(kept.run), ways: () => M.ways(), home: () => M.home(), home2: () => on.leave(true), journal: () => M.book('journal'), settings: () => M.book('settings'), unpause: () => on.unpause(), leave: () => on.leave(false), again: () => on.go(null), test: () => on.test?.(),
    close() { sure = 0; const b = back; back = null; save(); if (b === 'halt') M.halt(facts); else M.home(); }, forget() { if (!sure) { sure = 1; page.querySelector('[data-do=forget]').textContent = 'Tap again to forget'; return; } sure = 0; forget(); back = back === 'halt' ? 'halt' : 'home'; on.changed('all'); M.book('journal'); } };
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tick?.(); const d = b.dataset; if (d.do) act[d.do]?.(); else if (d.way) on.go(d.way); else if (d.tab || d.page) { sure = 0; tab = d.tab ?? d.page; draw(); } else if (d.set) { const v = d.value; kept.set[d.set] = v === 'true' ? true : v === 'false' ? false : v !== '' && !Number.isNaN(+v) ? +v : v; for (const o of b.parentNode.children) o.setAttribute('aria-checked', o === b); soon(); on.changed(d.set); } });
  el.addEventListener('input', e => { const k = e.target.dataset.slide; if (k) { kept.set[k] = +e.target.value; soon(); on.changed(k); } });
  return M;
}
