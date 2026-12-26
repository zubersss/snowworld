// Hundreds of things drawn as one recorded order. three.js works out once how each of them is drawn; from then on the order is written afresh from those notes
// whenever the number of copies of anything changes, and played back as it is while nothing does.
// The counts stand in the order itself. The chip is never told to read them from a table (an "indirect" draw): on the Adreno 740, the chip of the Galaxy S23,
// many of those in one picture are known to stop the driver.
import * as THREE from 'three/webgpu';

const kept = new WeakMap(), counts = new WeakMap();
/** Takes down what three.js records, one note per draw with everything that is set for it. The number of copies three.js gives is the thing's own number in the list. */
function recorder(device, how) {
  const notes = [], groups = [], buffers = []; let pipeline = null, index = null, last = null, seen = -1;
  return {
    setPipeline(p) { pipeline = p; }, setBindGroup(i, ...a) { groups[i] = a; }, setVertexBuffer(i, ...a) { buffers[i] = a; }, setIndexBuffer(...a) { index = a; },
    drawIndexed(n, which, first = 0, base = 0) { notes.push({ pipeline, groups: [...groups], buffers: [...buffers], index, n, which: which - 1, first, base }); },
    finish() { return this; },
    /** The order as it stands with these counts. */
    play(table) {
      if (last && seen === table.version) return last; const e = device.createRenderBundleEncoder(how); let P = null, I = null; const G = [], V = [];
      for (const d of notes) { const n = table.n[d.which]; if (!n) continue; if (d.pipeline !== P) e.setPipeline(P = d.pipeline);
        for (let i = 0; i < d.groups.length; i++) { const x = d.groups[i]; if (x && G[i] !== x && G[i]?.[0] !== x[0]) { e.setBindGroup(i, ...x); G[i] = x; } }
        for (let i = 0; i < d.buffers.length; i++) { const x = d.buffers[i]; if (x && V[i] !== x && !(V[i]?.[0] === x[0] && V[i][1] === x[1])) { e.setVertexBuffer(i, ...x); V[i] = x; } }
        if (d.index !== I) { if (I?.[0] !== d.index[0]) e.setIndexBuffer(...d.index); I = d.index; } e.drawIndexed(d.n, n, d.first, d.base); }
      seen = table.version; return last = e.finish();
    },
  };
}
const listen = R => {
  if (R._bundles.seen) return; const B = R.backend, get = R._bundles.get.bind(R._bundles), begin = B.beginBundle.bind(B), add = B.addBundle.bind(B); R._bundles.seen = true;
  R._bundles.get = (grp, ...a) => { const b = get(grp, ...a); kept.set(grp, b); counts.set(b, grp.userData.table); return b; };
  B.beginBundle = ctx => { const D = B.device; D.createRenderBundleEncoder = h => recorder(D, { label: h.label, colorFormats: [...h.colorFormats], depthStencilFormat: h.depthStencilFormat, sampleCount: h.sampleCount }); try { begin(ctx); } finally { delete D.createRenderBundleEncoder; } };
  B.addBundle = (ctx, b) => { add(ctx, b); const L = B.get(ctx).renderBundles; L[L.length - 1] = L[L.length - 1].play(counts.get(b)); };
};
/** Shared values are refreshed once per material, not once per thing. */
const trim = (B, group) => { const b = kept.get(group), d = b && B.get(b); if (d?.renderObjects?.length && d.bundleGPU && !d.trimmed) { const seen = new Set(); d.renderObjects = d.renderObjects.filter(o => !seen.has(o.material) && seen.add(o.material)); d.trimmed = true; } };
/** The same things drawn a second time by another camera (the river's mirror), as many of each. */
export function createEcho(g, parent, first) { const R = g.renderer, group = new THREE.BundleGroup(); group.userData.table = first.table; parent.add(group); listen(R); return { group, trim: () => trim(R.backend, group) }; }
export function createBundle(g, parent, cap) {
  const R = g.renderer, B = R.backend, group = new THREE.BundleGroup(), table = group.userData.table = { n: new Uint32Array(cap), version: 0 }, each = new Uint32Array(cap), meshes = [], stale = new Map(); parent.add(group); group.matrixAutoUpdate = false; let dirty = false;
  listen(R);
  // A turn changes only some lists. Compare the actual float bits against
  // what this GPU buffer received, including when a list shrinks and regrows.
  const sent = new WeakMap();
  const send = (attr, n) => {
    const buffer = B.get(attr).buffer;
    if (!buffer) return; // Three creates the first buffer from the array.
    let copy = sent.get(attr);
    if (!copy || copy.buffer !== buffer || copy.source !== attr.array) {
      const source = attr.array, bits = new Uint32Array(source.buffer, source.byteOffset, source.length);
      sent.set(attr, copy = { buffer, source, bits, last: new Uint32Array(source.length), used: 0 });
    }
    const { bits, last, used } = copy;
    let start = 0;
    while (start < n && start < used && bits[start] === last[start]) start++;
    if (start === n) return;
    B.device.queue.writeBuffer(buffer, start * 4, bits.buffer, bits.byteOffset + start * 4, (n - start) * 4);
    last.set(bits.subarray(start, n), start);
    copy.used = Math.max(used, n);
  };
  return {
    group, meshes, table, tris: 0, draws: 0,
    /** mesh: its geometry holds the shape and the buffers with one entry per copy */
    add(mesh) { const i = meshes.length; if (i >= cap) throw new Error('bundle is full'); const e = mesh.geometry; each[i] = e.index.count / 3; e.instanceCount = i + 1; mesh.visible = true; group.add(mesh); meshes.push(mesh); return i; },
    set(i, n) { if (table.n[i] !== n) { table.n[i] = n; dirty = true; } },
    fill(attr, n) { if (n) stale.set(attr, n); },
    /** Sends the new numbers to the chip; call before the picture is drawn. */
    sync() {
      for (const [a, n] of stale) send(a, n); stale.clear(); if (dirty) { dirty = false; table.version++; this.tris = 0; this.draws = 0; for (let i = 0; i < meshes.length; i++) { const n = table.n[i]; if (n) { this.draws++; this.tris += n * each[i]; } } }
      trim(B, group);
    },
    /** Record the order afresh (when shaders changed). */
    renew() { const b = kept.get(group), d = b && B.get(b); if (d) { d.renderObjects = []; d.trimmed = false; } group.needsUpdate = true; },
  };
}
