// Every longer text the player can read outside the valley, in one place.
export const WAYS = [
  { id: 'road', name: 'The road', say: 'As it is meant to be walked.', hurt: 1, ears: 1 },
  { id: 'gentle', name: 'The gentler road', say: 'Blows take less, and the dead hear worse. A good way to learn the powers.', hurt: .55, ears: .7 },
  { id: 'night', name: 'The long night', say: 'It is dark when you set out. They hear you from farther off, and wounds go deeper.', hurt: 1.2, ears: 1.35, night: true },
];
export const wayOf = id => WAYS.find(w => w.id === id) ?? WAYS[0];
/** what can be done in the valley, and is written down once it was done */
export const FEATS = [
  ['first', 'A door opens', 'Give a house its medicine'], ['round', 'Every window lit', 'Reach all four houses with one case'], ['early', 'Before dark', 'Light the first house before night has fallen'], ['second', 'Another courier’s case', 'Find a second case in the snow'],
  ['third', 'The long carry', 'Light every window three times in one run'], ['nobody', 'No one forgotten', 'Reach the third case with no house gone silent'], ['dawn', 'Pale morning', 'Live to see the first dawn'], ['two', 'Two nights', 'Live through a second night'],
  ['quiet', 'Quiet feet', 'Three minutes of night without a single cast'], ['all', 'Seven hands', 'Use all seven powers in one run'], ['thin', 'By a thread', 'Reach a door when you can hardly stand'], ['loose', 'Not yet', 'Tear yourself loose ten times in one run'],
  ['fell', 'Timber', 'Fell a tree with the blade'], ['many', 'Fifty laid to rest', 'Break fifty of the dead in one run'],
];
export const CREDITS = `
<h2>Magus Valley</h2><p>A game by its maker, made with three.js.</p>
<h3>Movement</h3><p>The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. (Carnegie Mellon University Graphics Lab)</p>
<h3>Land</h3><p>The valley stands on laser scans of the Kickapoo River in Wisconsin and survey data of the hills of New York, U.S. Geological Survey 3D Elevation Program. Public domain.</p>
<h3>Scans and textures</h3><p>Trees, plants, stones, the sword, cloth, ground and skies: Poly Haven. Leaves: ambientCG. The houses, the stone idol and most of the birds: Virtual Museums of Małopolska. The deer: The Hunt Museum. A bunting: disc3d. The bodies under the clothes: MakeHuman. All given to the public domain (CC0).</p>
<h3>Voices</h3><p>Boots, fire and animals: recordings from FSD50K that carry a CC0 licence. Every other sound was made for this game from nothing.</p>
<h3>Letters</h3><p>Alegreya and Alegreya Sans, by Juan Pablo del Peral for Huerta Tipográfica. SIL Open Font License 1.1.</p>
<h3>Software</h3><p>three.js, copyright three.js authors, MIT License. meshoptimizer, copyright Arseny Kapoulkine, MIT License. Basis Universal transcoder, copyright Binomial LLC, Apache License 2.0. zstddec, copyright Don McCurdy, MIT License; Zstandard, copyright Meta Platforms, Inc. and affiliates, BSD License.</p><p><button class="line" data-page="licences">Read the full licences</button></p>`;
export const PRIVACY = `
<h2>Privacy</h2><p>Magus Valley collects nothing about you. It has no accounts, no advertising and no analytics, and it never connects to the internet.</p>
<p>Your settings, your records and the run you are on are kept in a file inside the app, on this iPhone. If you back up your iPhone, that file is part of your backup, which is between you and Apple. Deleting the app deletes the file. You can also clear it yourself under Settings, Start over.</p>
<p>The game asks for no permissions: not for your location, camera, microphone, contacts or photos.</p>`;
