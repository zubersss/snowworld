// After `vite build`: writes a base64 text copy of every binary asset, used only where the host refuses the original.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
let n = 0; for (const f of readdirSync('dist/assets', { recursive: true })) if (/\.(glb|bin|ktx2)$/.test(f)) { writeFileSync(`dist/assets/${f}.json`, JSON.stringify({ base64: readFileSync(`dist/assets/${f}`).toString('base64') })); n++; }
console.log(n + ' text copies');
