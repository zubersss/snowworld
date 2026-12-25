// Packs meshes (meshopt) and textures (KTX2) for the phone. Run: node tools/pack.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { encodeToKTX2 } from 'ktx2-encoder';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, dedup, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const raw = root + '/assets/raw', work = root + '/assets/work', out = root + '/public/assets';
const only = process.argv[2];
fs.mkdirSync(out + '/tex', { recursive: true }); fs.mkdirSync(out + '/mesh', { recursive: true });

// one RGBA image from up to four single channels or an RGB + one channel
const rgb = (f, n) => sharp(f).resize(n, n).removeAlpha().raw().toBuffer();
async function image(n, fn, ...files) {
  const src = await Promise.all(files.map(f => rgb(f, n))); const d = Buffer.alloc(n * n * 4);
  for (let i = 0; i < n * n; i++) { const o = i * 4, s = src.map(b => [b[i * 3], b[i * 3 + 1], b[i * 3 + 2]]); const p = fn(...s); d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = p[3]; }
  return sharp(d, { raw: { width: n, height: n, channels: 4 } }).png().toBuffer();
}
const imageDecoder = async b => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
async function ktx(name, png, { srgb = false, uastc = false, q = 190 } = {}) {
  const k = await encodeToKTX2(new Uint8Array(png), { isUASTC: uastc, qualityLevel: q, compressionLevel: 2, enableRDO: uastc, rdoQualityLevel: 1.5, needSupercompression: uastc, generateMipmap: true, isPerceptual: srgb, isSetKTX2SRGBTransferFunc: srgb, isNormalMap: false, isYFlip: false, imageDecoder });
  fs.writeFileSync(`${out}/tex/${name}.ktx2`, k); console.log('tex', name, (k.length / 1024).toFixed(0) + ' KB');
}
const T = (id, m) => `${raw}/textures/${id}/${m}.jpg`, M = (id, m) => `${raw}/models/${id}/textures/${m}.jpg`;
const albedoRough = (a, r) => [a[0], a[1], a[2], r[1]], normalAoHeight = (n, r, h) => [n[0], n[1], r[0], h[0]];

const jobs = {};
for (const [name, id] of [['leaves', 'leaves_forest_ground'], ['grass', 'withered_grass'], ['pebbles', 'ganges_river_pebbles'], ['cliff', 'cliff_side']]) {
  jobs['ground_' + name] = async () => {
    const disp = ['jpg', 'png'].map(e => `${raw}/textures/${id}/Displacement.${e}`).find(fs.existsSync);
    await ktx(`${name}_a`, await image(2048, albedoRough, T(id, 'Diffuse'), T(id, 'arm')), { srgb: true });
    await ktx(`${name}_n`, await image(1024, normalAoHeight, T(id, 'nor_gl'), T(id, 'arm'), disp), { uastc: true });
  };
}
jobs.boulder = async () => {
  await ktx('boulder_a', await image(1024, albedoRough, M('boulder_01', 'boulder_01_diff_2k'), M('boulder_01', 'boulder_01_arm_2k')), { srgb: true });
  await ktx('boulder_n', await image(1024, (n, r) => [n[0], n[1], r[0], 255], M('boulder_01', 'boulder_01_nor_gl_2k'), M('boulder_01', 'boulder_01_arm_2k')), { uastc: true });
};
jobs.plants = async () => {
  await ktx('bark_a', await image(1024, albedoRough, M('jacaranda_tree', 'jacaranda_tree_trunk_diff_2k'), M('jacaranda_tree', 'jacaranda_tree_trunk_arm_2k')), { srgb: true });
  await ktx('frond_a', await image(1024, (a, m) => [a[0], a[1], a[2], m[0]], M('jacaranda_tree', 'jacaranda_tree_leaves_diff_2k'), M('jacaranda_tree', 'leaves_alpha')), { srgb: true, uastc: true });
  await ktx('blade_a', await image(1024, (a, m) => [a[0], a[1], a[2], m[0]], M('grass_medium_02', 'dry_diff'), M('grass_medium_02', 'Alpha')), { srgb: true, uastc: true });
};
jobs.land = async () => {
  await ktx('land_masks', fs.readFileSync(work + '/land/masks.png'), { uastc: true });
  await ktx('land_normal', fs.readFileSync(work + '/land/normal.png'), { uastc: true });
};
jobs.meshes = async () => {
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  for (const [n, f] of [['land', 'land/land'], ['boulder', 'models/boulder'], ['tree', 'models/tree'], ['grass', 'models/grass']]) {
    const doc = await io.read(`${work}/${f}.glb`); await doc.transform(dedup(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
    await io.write(`${out}/mesh/${n}.glb`, doc); console.log('mesh', n, (fs.statSync(`${out}/mesh/${n}.glb`).size / 1024).toFixed(0) + ' KB');
  }
};
if (only === '--list') console.log(Object.keys(jobs).join('\n'));
else for (const [k, f] of Object.entries(jobs)) if (!only || only === k) await f();
