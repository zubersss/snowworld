import { FileLoader } from 'three/webgpu';
// For the builder only: what works in this web view, one small question each. The answers go out with the report.
export const answers = {};
const ask = async (name, f, s = 6) => { answers[name] = 'waiting'; try { answers[name] = String(await Promise.race([f(), new Promise((_, no) => setTimeout(() => no(new Error('no answer')), s * 1000))])).slice(0, 300); } catch (e) { answers[name] = 'NO: ' + String(e?.message ?? e).slice(0, 200); } };
const inWorker = code => new Promise((ok, no) => { const w = new Worker(URL.createObjectURL(new Blob([code]))); w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = e => no(new Error('worker error: ' + e.message)); });
const WASM = 'new Uint8Array([0,97,115,109,1,0,0,0])';
const LIB = p => new URL('lib/basis_transcoder.' + p, document.baseURI).href;
const real = () => new Promise(async (ok, no) => {
  const code = await (await fetch(LIB('js'))).text(), wasm = await (await fetch(LIB('wasm'))).arrayBuffer(), said = [];
  const w = new Worker(URL.createObjectURL(new Blob([code + `;self.addEventListener('unhandledrejection',e=>postMessage('rejected '+(e.reason&&e.reason.message||e.reason)));onmessage=e=>{postMessage('has '+e.data.byteLength);try{const M={wasmBinary:e.data,onRuntimeInitialized(){try{M.initializeBasis();postMessage('ready')}catch(x){postMessage('init '+x.message)}},onAbort(m){postMessage('abort '+m)}};BASIS(M);postMessage('called')}catch(x){postMessage('threw '+x.message)}}`])));
  w.onmessage = e => { said.push(e.data); if (/ready|abort|rejected|threw|init/.test(e.data)) { ok(said.join(', ')); w.terminate(); } }; w.onerror = e => no(new Error(said.join() + ' error ' + e.message + ' ' + e.lineno)); w.postMessage(wasm, [wasm]); setTimeout(() => no(new Error('only ' + said.join())), 9000);
});
export function probe() {
  ask('unpacker', real, 10); ask('stream', async () => { const r = (await fetch(LIB('js'))).body.getReader(); let n = 0; for (;;) { const { done, value } = await r.read(); if (done) return n; n += value.length; } });
  ask('three loader', () => new FileLoader().loadAsync(LIB('js')).then(t => t.length));
  const Real = self.Worker; self.Worker = class extends Real { constructor(...a) { super(...a); this.addEventListener('error', e => { answers['worker ' + (++n)] = 'error: ' + e.message; }); } }; let n = 0;
  ask('worker', () => inWorker('postMessage("yes")')); ask('worker wasm', () => inWorker(`WebAssembly.instantiate(${WASM}).then(()=>postMessage("yes"),e=>postMessage("no: "+e.message))`)); ask('page wasm', () => WebAssembly.instantiate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).then(() => 'yes'));
  ask('gpu', async () => { const a = await navigator.gpu.requestAdapter(); return `${a.info?.vendor} ${a.info?.architecture} | ${[...a.features].join(' ')} | tex ${a.limits.maxTextureDimension2D} buf ${a.limits.maxBufferSize}`; });
}
