// Hundreds of things drawn as one recorded order. The graphics chip reads from a small table how many of each to draw, so the processor only fills in numbers;
// the order itself is written once and played back every frame.
import * as THREE from 'three/webgpu';

const kept = new WeakMap();
const listen = R => { if (R._bundles.seen) return; const get = R._bundles.get.bind(R._bundles); R._bundles.seen = true; R._bundles.get = (grp, ...a) => { const b = get(grp, ...a); kept.set(grp, b); return b; }; };
/** Shared values are refreshed once per material, not once per thing. */
const trim = (B, group) => { const b = kept.get(group), d = b && B.get(b); if (d?.renderObjects?.length && d.bundleGPU && !d.trimmed) { const seen = new Set(); d.renderObjects = d.renderObjects.filter(o => !seen.has(o.material) && seen.add(o.material)); d.trimmed = true; } };
/** The same things drawn a second time by another camera (the river's mirror): they read the same table of numbers. */
export function createEcho(g, parent) { const R = g.renderer, group = new THREE.BundleGroup(); parent.add(group); listen(R); return { group, trim: () => trim(R.backend, group) }; }
export function createBundle(g, parent, cap) {
  const R = g.renderer, B = R.backend, group = new THREE.BundleGroup(), table = new THREE.IndirectStorageBufferAttribute(new Uint32Array(cap * 5), 5), meshes = [], stale = new Set(); parent.add(group); group.matrixAutoUpdate = false; let dirty = false;
  listen(R);
  const send = (attr, n) => { const b = B.get(attr).buffer; if (b) B.device.queue.writeBuffer(b, 0, attr.array.buffer, attr.array.byteOffset, n * attr.array.BYTES_PER_ELEMENT); };      // before the first picture there is no buffer yet: it is made from the same numbers
  return {
    group, meshes, tris: 0, draws: 0,
    /** mesh: its geometry holds the shape and the buffers with one entry per copy */
    add(mesh) { const i = meshes.length; if (i >= cap) throw new Error('bundle is full'); const e = mesh.geometry; table.array[i * 5] = e.index.count; e.setIndirect(table, i * 20); e.instanceCount = 1; mesh.visible = true; group.add(mesh); meshes.push(mesh); return i; },
    set(i, n) { const o = i * 5 + 1; if (table.array[o] !== n) { table.array[o] = n; dirty = true; } },
    fill(attr, n) { if (n) stale.add([attr, n]); },
    /** Sends the new numbers to the chip; call before the picture is drawn. */
    sync() {
      for (const [a, n] of stale) send(a, n); stale.clear(); if (dirty) { send(table, table.array.length); dirty = false; this.tris = 0; this.draws = 0; for (let i = 0; i < meshes.length; i++) { const n = table.array[i * 5 + 1]; if (n) { this.draws++; this.tris += n * table.array[i * 5] / 3; } } }
      trim(B, group);
    },
    /** Record the order afresh (when shaders changed). */
    renew() { const b = kept.get(group), d = b && B.get(b); if (d) { d.renderObjects = []; d.trimmed = false; } group.needsUpdate = true; },
  };
}
