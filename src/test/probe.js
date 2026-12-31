// For the builder only: what works in this web view, one small question each. The answers go out with the report.
export const answers = {};
const ask = async (name, f, s = 6) => { answers[name] = 'waiting'; try { answers[name] = String(await Promise.race([f(), new Promise((_, no) => setTimeout(() => no(new Error('no answer')), s * 1000))])).slice(0, 300); } catch (e) { answers[name] = 'NO: ' + String(e?.message ?? e).slice(0, 200); } };
const inWorker = code => new Promise((ok, no) => { const w = new Worker(URL.createObjectURL(new Blob([code]))); w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = e => no(new Error('worker error: ' + e.message)); });
const WASM = 'new Uint8Array([0,97,115,109,1,0,0,0])';
export function probe() {
  const Real = self.Worker; self.Worker = class extends Real { constructor(...a) { super(...a); this.addEventListener('error', e => { answers['worker ' + (++n)] = 'error: ' + e.message; }); } }; let n = 0;
  ask('worker', () => inWorker('postMessage("yes")')); ask('worker wasm', () => inWorker(`WebAssembly.instantiate(${WASM}).then(()=>postMessage("yes"),e=>postMessage("no: "+e.message))`)); ask('page wasm', () => WebAssembly.instantiate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).then(() => 'yes'));
  ask('gpu', async () => { const a = await navigator.gpu.requestAdapter(); return `${a.info?.vendor} ${a.info?.architecture} | ${[...a.features].join(' ')} | tex ${a.limits.maxTextureDimension2D} buf ${a.limits.maxBufferSize}`; });
}
