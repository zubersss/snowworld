// Downloads every CC0 / public-domain source listed in assets.json into assets/raw.
// Files already there are skipped, so it is safe to run again.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const list = JSON.parse(fs.readFileSync(new URL('./assets.json', import.meta.url)));
const raw = path.resolve(new URL('../assets/raw', import.meta.url).pathname);
const jobs = [];
const add = (url, to) => { if (!fs.existsSync(to)) jobs.push([url, to]); };
const files = async id => JSON.parse((await run('curl', ['-sfLA', 'snowworld-assets/1.0', `https://api.polyhaven.com/files/${id}`], { maxBuffer: 1e8 })).stdout);

for (const [id, res] of Object.entries(list.textures)) {
  const f = await files(id);
  for (const map of ['Diffuse', 'nor_gl', 'arm', 'Displacement']) {
    const e = f[map]?.[res]; if (!e) { console.warn('missing', id, map); continue; }
    add((e.jpg || e.png).url, `${raw}/textures/${id}/${map}.${e.jpg ? 'jpg' : 'png'}`);
  }
}
for (const [id, res] of Object.entries(list.hdris)) add((await files(id)).hdri[res].hdr.url, `${raw}/hdris/${id}.hdr`);
for (const [id, res] of Object.entries(list.models)) {
  const g = (await files(id)).gltf[res].gltf;
  add(g.url, `${raw}/models/${id}/${id}.gltf`);
  for (const [rel, e] of Object.entries(g.include)) add(e.url, `${raw}/models/${id}/${rel}`);
}
for (const [id, maps] of Object.entries(list.extraMaps ?? {})) {
  const f = await files(id);
  for (const map of maps) { const e = f[map]['2k']; add((e.jpg || e.png).url, `${raw}/models/${id}/textures/${map}.${e.jpg ? 'jpg' : 'png'}`); }
}
for (const t of list.land.tiles) add(`https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/${t}`, `${raw}/land/${path.basename(t)}`);

for (const s of list.scans.items) add(`https://huggingface.co/datasets/allenai/objaverse/resolve/main/${s.path}`, `${raw}/${s.to}.glb`);
for (const id of list.leaves?.sets ?? []) add(`https://ambientcg.com/get?file=LeafSet${id}_1K-JPG.zip`, `${raw}/leaves/LeafSet${id}.zip`);

// the magus: base bodies and hair (CC0), and Carnegie Mellon's motion capture
for (const [to, url] of Object.entries(list.human?.zips ?? {})) if (!fs.existsSync(`${raw}/${to.slice(0, -4)}`)) add(url, `${raw}/${to}`);
for (const f of list.sound?.files ?? []) add(list.sound.base + f, `${raw}/sound/${path.basename(f)}`);
for (const f of list.motion?.files ?? []) add(list.motion.base + f, `${raw}/mocap/${path.basename(f)}`);

let n = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let j; (j = jobs.shift());) {
    fs.mkdirSync(path.dirname(j[1]), { recursive: true });
    await run('curl', ['-sfLA', 'snowworld-assets/1.0', '--retry', '3', j[0], '-o', j[1] + '.part']);
    fs.renameSync(j[1] + '.part', j[1]); n++;
    if (j[1].endsWith('.zip')) await run('unzip', ['-qo', j[1], '-d', j[1].slice(0, -4)]);
  }
}));
console.log(`fetched ${n} files into ${raw}`);

// the farmhouse and granary builders read the scans' own pictures as files
for (const s of list.scans.items.filter(s => s.to.startsWith('houses/'))) {
  const dir = `${raw}/${s.to}`; if (fs.existsSync(dir)) continue; fs.mkdirSync(dir, { recursive: true });
  const b = fs.readFileSync(dir + '.glb'), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  g.images.forEach((im, i) => { const v = g.bufferViews[im.bufferView], o = v.byteOffset ?? 0; fs.writeFileSync(`${dir}/${i}.${im.mimeType.split('/')[1]}`, bin.subarray(o, o + v.byteLength)); });
}
