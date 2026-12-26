// Packs meshes (meshopt) and textures (KTX2) for the phone.
// Run: node tools/pack.mjs [job]   or all at once:  node tools/pack.mjs --list | xargs -P4 -n1 node tools/pack.mjs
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

// one RGBA image from single channels of several pictures
const rgb = (f, n) => sharp(f).resize(n, n).toColourspace('srgb').removeAlpha().raw().toBuffer();
async function image(n, fn, ...files) {
  const src = await Promise.all(files.map(f => rgb(f, n))), d = Buffer.alloc(n * n * 4);
  for (let i = 0; i < n * n; i++) { const o = i * 4, p = fn(...src.map(b => [b[i * 3], b[i * 3 + 1], b[i * 3 + 2]])); d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = p[3]; }
  return sharp(d, { raw: { width: n, height: n, channels: 4 } }).png().toBuffer();
}
const imageDecoder = async b => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
async function ktx(name, png, { srgb = false, uastc = false, q = 200 } = {}) {
  const k = await encodeToKTX2(new Uint8Array(png), { isUASTC: uastc, qualityLevel: q, compressionLevel: 2, enableRDO: uastc, rdoQualityLevel: 1.2, needSupercompression: uastc, generateMipmap: true, isPerceptual: srgb, isSetKTX2SRGBTransferFunc: srgb, isNormalMap: false, isYFlip: false, imageDecoder });
  fs.writeFileSync(`${out}/tex/${name}.ktx2`, k); console.log('tex', name, (k.length / 1024).toFixed(0) + ' KB');
}
const T = (id, m) => `${raw}/textures/${id}/${m}.jpg`, M = (id, m) => `${raw}/models/${id}/textures/${m}.jpg`, file = f => fs.readFileSync(`${work}/${f}`);
const plusRough = (a, r) => [a[0], a[1], a[2], r[1]], plusFirst = (a, h) => [a[0], a[1], a[2], h[0]], normalRoughAo = (n, r) => [n[0], n[1], r[1], r[0]];

const jobs = {};
// ground: tinted colour + height, and direction + roughness + shade
for (const [name, id] of [['snow', 'snow_02'], ['patchy', 'snow_03'], ['trodden', 'snow_01'], ['leaves', 'leaves_forest_ground'], ['pebbles', 'ganges_river_pebbles'], ['rock', 'cliff_side']]) {
  jobs['g_' + name] = async () => {
    const disp = ['jpg', 'png'].map(e => `${raw}/textures/${id}/Displacement.${e}`).find(fs.existsSync);
    await ktx(`g_${name}_a`, await image(1024, plusFirst, `${work}/ground/${name}.png`, disp), { srgb: true, uastc: true });
    await ktx(`g_${name}_n`, await image(1024, normalRoughAo, T(id, 'nor_gl'), T(id, 'arm')), { uastc: true });
  };
}
jobs.land = async () => { await ktx('land_kinds', file('land/kinds.png'), { uastc: true }); await ktx('land_normal', file('land/normal.png'), { uastc: true }); await ktx('land_tracks', file('land/tracks.png'), { uastc: true }); };
jobs.drift = async () => { await ktx('g_drift_n', file('land/drift.png'), { uastc: true }); await ktx('land_ways', file('land/ways.png'), { uastc: true }); };
jobs.colour = async () => { await ktx('land_colour', file('land/colour.png'), { srgb: true, q: 230 }); await ktx('hills', file('land/hills.png'), { srgb: true, q: 230 }); await ktx('hills_wide', file('land/hills_wide.png'), { srgb: true, q: 210 }); };
jobs.leaf = () => ktx('leaf', file('leaves/sheet.png'), { srgb: true, uastc: true });
jobs.lace = () => ktx('lace', file('lace/lace.png'), { srgb: true, uastc: true });
jobs.needles = () => ktx('needles', file('firs/needles.png'), { srgb: true, uastc: true });
jobs.needles_n = async () => ktx('needles_n', await sharp(file('firs/needles_n.png')).removeAlpha().resize(2048, 1024).ensureAlpha().png().toBuffer(), { uastc: true });
for (const t of ['hero', 'oak', 'ash', 'maple', 'fir']) jobs['wood_' + t] = async () => { await ktx(`${t}_a`, file(`models/${t}_wood_ar.png`), { srgb: true, uastc: true }); await ktx(`${t}_n`, file(`models/${t}_wood_n.png`), { uastc: true }); };
for (const [n, id] of [['rockA', 'rock_moss_set_01'], ['rockB', 'rock_moss_set_02']]) jobs[n] = async () => { await ktx(n + '_a', await image(2048, plusRough, M(id, id + '_diff_2k'), M(id, id + '_rough_2k')), { srgb: true, uastc: true }); await ktx(n + '_n', await image(1024, (n, r) => [n[0], n[1], r[1], 255], M(id, id + '_nor_gl_2k'), M(id, id + '_rough_2k')), { uastc: true }); };
for (const [n, id] of [['stump', 'tree_stump_01'], ['stick', 'dry_branches_medium_01'], ['root', 'root_cluster_02']]) jobs[n] = async () => { await ktx(n + '_a', await image(1024, plusRough, M(id, id + '_diff_2k'), M(id, id + '_arm_2k')), { srgb: true, uastc: true }); await ktx(n + '_n', await image(1024, normalRoughAo, M(id, id + '_nor_gl_2k'), M(id, id + '_arm_2k')), { uastc: true }); };
jobs.fern = async () => ktx('fern_a', await image(1024, (a, b) => [a[0], a[1], a[2], b[0]], M('fern_02', 'fern_02_diff_2k'), M('fern_02', 'Alpha')), { srgb: true, uastc: true });
jobs.plants = async () => { for (const [n, f] of [['tussock', M('grass_medium_02', 'dry_diff')], ['tuft', M('grass_medium_01', 'dry_diff')]]) await ktx(n + '_a', await image(1024, a => [a[0], a[1], a[2], 255], f), { srgb: true }); };
for (const n of ['idol']) jobs[n] = async () => { const f = `${work}/relics/${n}_`; await ktx(n + '_a', await image(1024, (a, b) => [a[0], a[1], a[2], 225], f + 'a.png'), { srgb: true, uastc: true }); await ktx(n + '_n', await image(1024, a => [a[0], a[1], 225, 255], f + 'n.png'), { uastc: true }); };
// the animals: plumage and hide on sheets of one size, their relief at half of it
for (let i = 0; i < 10; i++) jobs['beast' + i] = async () => { const f = `${work}/beasts/sheet${i}_`; if (!fs.existsSync(f + 'a.png')) return; await ktx(`beast${i}_a`, await sharp(f + 'a.png').ensureAlpha().png().toBuffer(), { srgb: true, uastc: true }); await ktx(`beast${i}_n`, await sharp(f + 'n.png').removeAlpha().resize(512, 512).ensureAlpha().png().toBuffer(), { uastc: true }); };
// the magus: skin, boots and buckles on one sheet; wool and linen as direction + weave + roughness
jobs.magus = async () => { const px = await Promise.all(['colour', 'rough', 'normal'].map(n => rgb(`${work}/magus/atlas_${n}.png`, 1024))), pair = (a, fn) => { const d = Buffer.alloc(1024 * 1024 * 4); for (let i = 0; i < 1024 * 1024; i++) d.set(fn(i * 3), i * 4); return sharp(d, { raw: { width: 1024, height: 1024, channels: 4 } }).png().toBuffer(); }; await ktx('magus_a', await pair(0, i => [px[0][i], px[0][i + 1], px[0][i + 2], px[1][i]]), { srgb: true, uastc: true }); await ktx('magus_n', await pair(0, i => [px[2][i], px[2][i + 1], px[2][i + 2], 255]), { uastc: true }); };
jobs.wool = async () => { for (const [n, id] of [['wool', 'caban'], ['linen', 'rough_linen'], ['twill', 'poly_wool_herringbone'], ['skin', 'bark_platanus']]) await ktx('cloth_' + n, await image(512, (a, b, c) => [a[0], a[1], c[0] * .3 + c[1] * .59 + c[2] * .11, b[1]], T(id, 'nor_gl'), T(id, 'arm'), T(id, 'Diffuse')), { uastc: true }); };
// the grain of planks and straw, for looking at a house from an arm's length: direction, light and dark round their own middle, depth
for (const [n, id] of [['plank', 'weathered_brown_planks'], ['straw', 'thatch_roof_angled']]) jobs['d_' + n] = async () => { const f = await rgb(T(id, 'Diffuse'), 1024); let s = 0; for (let i = 0; i < 1024 * 1024; i++) s += f[i * 3] * .3 + f[i * 3 + 1] * .59 + f[i * 3 + 2] * .11; s /= 1024 * 1024; await ktx(`d_${n}`, await image(1024, (a, b, c) => [b[0], b[1], Math.min(255, (a[0] * .3 + a[1] * .59 + a[2] * .11) / s * 110), c[0]], T(id, 'Diffuse'), T(id, 'nor_gl'), T(id, 'arm')), { uastc: true }); };
jobs.house = () => ktx('house_a', file('houses/house_a.png'), { srgb: true, q: 230 });
jobs.pictures = async () => { await ktx('pic_a', file('pictures/pic_a.png'), { srgb: true, uastc: true }); await ktx('pic_n', file('pictures/pic_n.png'), { uastc: true }); };
for (const t of ['sunset', 'night']) for (const n of ['ground', 'near']) if (fs.existsSync(`${work}/light/${t}_${n}.png`)) jobs[`light_${t}_${n}`] = () => ktx(`light_${t}_${n}`, file(`light/${t}_${n}.png`), { uastc: true });
const mesh = async list => {
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  for (const n of list) {
    const doc = await io.read(`${work}/${n === 'land' ? 'land/land' : 'models/' + n}.glb`); await doc.transform(dedup(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
    await io.write(`${out}/mesh/${n}.glb`, doc); console.log('mesh', n, (fs.statSync(`${out}/mesh/${n}.glb`).size / 1024).toFixed(0) + ' KB');
  }
};
for (const [n, id] of [['lantern', 'wooden_lantern_01'], ['pit', 'stone_fire_pit']]) jobs[n] = async () => { await ktx(n + '_a', await image(1024, plusRough, M(id, id + '_diff_2k'), M(id, id + '_arm_2k')), { srgb: true, uastc: true }); await ktx(n + '_n', await image(1024, normalRoughAo, M(id, id + '_nor_gl_2k'), M(id, id + '_arm_2k')), { uastc: true }); };
jobs.meshes_a = () => mesh(['hero', 'oak', 'land']); jobs.meshes_b = () => mesh(['ash', 'maple', 'fir', 'fir2', 'bush', 'shrub', 'fern', 'grass', 'litter', 'stones', 'deadwood', 'relics', 'lamps', 'houses']);
for (const n of ['hero', 'oak', 'ash', 'maple', 'deadwood', 'relics', 'lamps', 'fern', 'bush', 'shrub', 'grass', 'litter', 'fir', 'fir2', 'houses', 'stones', 'land']) jobs['mesh_' + n] = () => mesh([n]);
if (only === '--list') console.log(Object.keys(jobs).filter(k => !k.startsWith('mesh_')).join('\n'));
else for (const [k, f] of Object.entries(jobs)) if (!only || only === k) await f();
