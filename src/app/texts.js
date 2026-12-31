// Every longer text the player can read outside the valley, in one place.
// hard: how fast and how many they come; hurt: how much a blow takes; ears: how well they hear
export const WAYS = [
  { id: 'road', name: 'The road', say: 'Dusk, then the first night. As it is meant to be survived.', hurt: 1, ears: 1, hard: 1 },
  { id: 'gentle', name: 'The gentler road', say: 'Fewer of them, duller ears, lighter blows. A good way to learn the powers.', hurt: .55, ears: .7, hard: .7 },
  { id: 'night', name: 'The long night', say: 'It is dark when you set out. They hear you from farther off, and wounds go deeper.', hurt: 1.2, ears: 1.35, hard: 1.25, night: true },
  { id: 'white', name: 'The white storm', say: 'Snow so thick that you see them late. It covers your noise, and theirs.', hurt: 1, ears: .8, hard: 1.15, storm: true },
];
export const wayOf = id => WAYS.find(w => w.id === id) ?? WAYS[0];
/** what can be done in the valley, and is written down once it was done */
export const FEATS = [
  ['ten', 'Ten minutes', 'Live for ten minutes in one run'], ['dawn', 'Pale morning', 'Live to see the first dawn'], ['two', 'Two nights', 'Live through a second night'], ['hour', 'The long hour', 'Live for an hour in one run'],
  ['many', 'Fifty laid to rest', 'Break fifty of the dead in one run'], ['hundred', 'A hundred', 'Break a hundred of the dead in one run'], ['dozen', 'All at once', 'Break ten of them within two seconds'], ['giant', 'Under the ice', 'Break one that is grown over with ice'],
  ['tide', 'The tide', 'Outlast a night when all of them come'], ['thrown', 'Skittles', 'Knock five of them down with one that you threw'], ['shatter', 'Glass', 'Break five that stand frozen in one run'], ['bolted', 'Wet ground', 'Strike one with lightning while it is soaked'],
  ['all', 'Twelve hands', 'Use all twelve powers in one run'], ['quiet', 'Quiet feet', 'Three minutes of night without a single cast'], ['loose', 'Not yet', 'Tear yourself loose ten times in one run'], ['fell', 'Timber', 'Fell a tree with the blade'],
  ['first', 'A door opens', 'Give a house its medicine'], ['round', 'Every window lit', 'Reach all four houses with one case'], ['third', 'The long carry', 'Light every window three times in one run'], ['thin', 'By a thread', 'Reach a door when you can hardly stand'],
];
/** how he fell, in a few words */
export const causeOf = c => {
  if (!c) return 'Unknown'; const { how, kind, trait } = c; if (how === 'cold') return 'The cold of the river'; if (how === 'fire') return 'Your own fire';
  const who = trait === 'ice' ? 'one grown over with ice' : trait === 'low' ? 'a crawler in the snow' : trait === 'shy' ? 'one that moved when you looked away' : ['a walker', 'a husk', 'a wraith', 'a runner'][kind] ?? 'one of the dead';
  return ({ crush: 'Crushed by ', slam: 'Struck down by ', bite: 'Held and bitten by ', maul: 'Pinned to the ground by ', fall: 'Thrown down by ', leg: 'Dragged down by ' }[how] ?? 'Clawed down by ') + who;
};
export const CREDITS = `
<h2>Magus Valley</h2><p>A game by its maker, made with three.js.</p>
<h3>Movement</h3><p>The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. (Carnegie Mellon University Graphics Lab)</p>
<h3>Land</h3><p>The valley stands on laser scans of the Kickapoo River in Wisconsin and survey data of the hills of New York, U.S. Geological Survey 3D Elevation Program. Public domain.</p>
<h3>Scans and textures</h3><p>Trees, plants, stones, the sword, cloth, ground and skies: Poly Haven. Leaves: ambientCG. The houses, the stone idol and most of the birds: Virtual Museums of Małopolska. The deer: The Hunt Museum. A bunting: disc3d. The bodies under the clothes: MakeHuman. All given to the public domain (CC0).</p>
<h3>Voices</h3><p>Boots, fire and animals: recordings from FSD50K that carry a CC0 licence. Every other sound was made for this game from nothing.</p>
<h3>Letters</h3><p>Alegreya and Alegreya Sans, by Juan Pablo del Peral for Huerta Tipográfica. SIL Open Font License 1.1.</p>
<h3>Software</h3><p>three.js, copyright three.js authors, MIT License. meshoptimizer, copyright Arseny Kapoulkine, MIT License. Basis Universal transcoder, copyright Binomial LLC, Apache License 2.0. zstddec, copyright Don McCurdy, MIT License; Zstandard, copyright Meta Platforms, Inc. and affiliates, BSD License.</p><p><button class="line" data-page="licences">Read the full licences</button></p>`;
// The privacy text is the same one that stands on the support site (docs/store/privacy.md). What it says has to stay true of the app: change both together.
export const PRIVACY = `
<h2>Privacy and support</h2><p>Magus Valley has no accounts and no analytics, and the whole game works without the internet. Your settings, records and runs are kept in one file inside the app on this iPhone. Deleting the app deletes it.</p>
<h3>The ad</h3><p>There is one kind of ad in this game, and it is only ever shown when you choose to watch it to stand up again after a fall. Nothing is asked of the ad service before that. It is Google AdMob, and to show the ad it uses this device\u2019s network address and some technical details about the device and the ad. Magus Valley does not ask to track you, and the ads are not chosen by what you do in other apps. Where the law asks for it, you are asked for your choice first, and you can change it here.</p><p><button class="line" data-do="consent">Choices about ads</button></p>
<h3>Premium</h3><p>Purchases are handled by Apple. The game learns only whether Magus Valley Premium belongs to this Apple Account. With Premium the ad service is never used.</p>
<h3>Help</h3><p>Questions, or something that does not work: the support page has answers and a way to write to us.</p><p><button class="line" data-do="support">Open the support page</button> <button class="line" data-do="policy">Read the full privacy policy</button></p>`;
