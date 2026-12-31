// Puts the built game where the iPhone app takes it from (ios/www): with the sounds in the one form iPhones read best, and without what only a browser needs.
import { cpSync, rmSync, existsSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
if (!existsSync('dist-ios/index.html')) throw new Error('build first');
rmSync('ios/www', { recursive: true, force: true }); cpSync('dist-ios', 'ios/www', { recursive: true });
for (const f of ['all', 'night', 'day', 'wild']) { rmSync(`ios/www/assets/sound/${f}.bin`); cpSync(`assets/ios/sound/${f}.flac`, `ios/www/assets/sound/${f}.flac`); }
rmSync('ios/www/assets/awake.mp4', { force: true }); rmSync('ios/www/lib', { recursive: true, force: true }); cpSync('public/lib', 'ios/www/lib', { recursive: true });
// pictures the game drew elsewhere, for the builder's walk through the screens only
if (process.env.VALLEY_TOOLS === '1' && existsSync('docs/store/art/posters')) cpSync('docs/store/art/posters', 'ios/www/assets/poster', { recursive: true });
// nothing in the app may name an address on the internet that it would load from
const js = readdirSync('ios/www/assets').filter(f => f.endsWith('.js')).map(f => readFileSync(join('ios/www/assets', f), 'utf8')).join(''), html = readFileSync('ios/www/index.html', 'utf8');
for (const bad of ['fonts.googleapis', 'claude.ai', 'self.claude', 'cdn.']) if ((js + html).includes(bad)) throw new Error('the app would reach for ' + bad);
if (process.env.VALLEY_TOOLS !== '1' && js.includes('OVERLOOK SPEED TEST')) throw new Error('the tests are still in the app');
let n = 0, b = 0; const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f), s = statSync(p); if (s.isDirectory()) walk(p); else { n++; b += s.size; } } }; walk('ios/www'); console.log(`ios/www is ready: ${n} files, ${(b / 1e6).toFixed(1)} MB`);
