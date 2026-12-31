// What he can wear. None of it changes what he can do. dye: the colour the coat's own wool is mixed with; tone: a wool of another colour altogether (r, g, b, how much of it);
// trim: the thread along the hems; shine: what the thread glows with while he casts; sew: how much of the coat is stitched with small lights.
// from: what brings it (a deed in the journal), or 'premium'.
const own = { dye: [.66, .56, .62], tone: [0, 0, 0, 0], trim: [.40, .27, .10], shine: [.35, 1, .62], sew: 0 };
export const ROBES = [
  { id: 'valley', name: 'Valley green', say: 'The coat he set out in', ...own },
  { id: 'raven', name: 'Raven', say: 'Live for ten minutes in one run', from: 'ten', ...own, tone: [.55, .56, .66, .94], trim: [.26, .27, .30], shine: [.55, .62, .85] },
  { id: 'rowan', name: 'Rowan', say: 'Lay a hundred of the dead to rest in one run', from: 'hundred', ...own, tone: [4.6, .62, .42, .94], trim: [.42, .25, .08], shine: [1, .42, .16] },
  { id: 'river', name: 'River', say: 'Live to see the first dawn', from: 'dawn', ...own, tone: [.80, 1.9, 3.1, .92], trim: [.34, .33, .30], shine: [.25, .7, 1] },
  { id: 'ash', name: 'Ash', say: 'Break something grown over with ice', from: 'giant', ...own, tone: [4.3, 4.1, 3.8, .92], trim: [.30, .20, .10], shine: [.9, .75, .5] },
  { id: 'hallow', name: 'Hallow', say: 'Live through a second night', from: 'two', ...own, tone: [8.4, 7.8, 6.6, .95], trim: [.46, .30, .10], shine: [1, .8, .35] },
  { id: 'starfall', name: 'Starfall', say: 'Midnight wool, stitched with small lights', from: 'premium', ...own, tone: [.55, .80, 2.7, .96], trim: [.42, .44, .52], shine: [.45, .62, 1], sew: 1 },
  { id: 'emberweave', name: 'Emberweave', say: 'Black wool with coals in the thread', from: 'premium', ...own, tone: [1.15, .42, .34, .96], trim: [.55, .19, .05], shine: [1, .36, .08], sew: .8 },
  { id: 'verglas', name: 'Verglas', say: 'White wool under a skin of ice', from: 'premium', ...own, tone: [6.4, 7.8, 9.0, .95], trim: [.36, .48, .56], shine: [.35, .85, 1], sew: .7 },
];
/** The colour of his signs, his hands and the ring that goes out from a cast. null: each power has its own. */
export const AURAS = [
  { id: 'own', name: 'Each its own', say: 'Every power in its own colour', tint: null },
  { id: 'gold', name: 'Lamplight', say: 'Use all twelve powers in one run', from: 'all', tint: [2.0, 1.15, .32] },
  { id: 'moon', name: 'Moonlight', say: 'Three minutes of night without a cast', from: 'quiet', tint: [1.05, 1.25, 1.55] },
  { id: 'aurora', name: 'Aurora', say: 'Green that runs over into violet', from: 'premium', tint: [.35, 1.9, .95], to: [1.35, .45, 1.95] },
  { id: 'violet', name: 'Nightshade', say: 'Deep violet', from: 'premium', tint: [1.25, .35, 2.1] },
  { id: 'rose', name: 'First light', say: 'The red before the sun comes up', from: 'premium', tint: [2.2, .55, .75], to: [2.2, 1.2, .35] },
];
export const lookOf = (L, id) => L.find(x => x.id === id) ?? L[0];
/** may he wear it? */
export const has = (x, kept, premium) => !x.from || (x.from === 'premium' ? premium : !!kept.feats[x.from]);
