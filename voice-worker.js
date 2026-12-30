// Speaks Mandarin with the "Xiao Ya" voice (Piper voices; studio recordings by Data Baker, non-commercial use), on this device.
importScripts('ort.wasm.min.js');
const dir = new URL('./', location.href).href; ort.env.wasm.wasmPaths = dir; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1; ort.env.logLevel = 'error';
const RATE = 22050, HOP = 256, ID = Object.fromEntries('_ ^ $ Ø b p m f d t n l g k h j q x zh ch sh r z c s y w a o e ai ei ao ou an en ang eng ong i ia ie iao iu ian in iang ing iong u ua uo uai ui uan un uang ueng v ve van vn er ue 1 2 3 4 5 。 ？ ！ ，'.split(' ').map((x, i) => [x, i]));
const BYTES = { a: 16633042, b: 3799557 }, got = { a: 0, b: 0 }; let going, want = 0, chain = Promise.resolve();
async function grab(url, k, before = 0) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('missing'); const rd = r.body.getReader(), parts = []; let n = 0;
  for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; got[k] = Math.min(before + n, BYTES[k]); postMessage({ load: (got.a + got.b) / (BYTES.a + BYTES.b) }) }
  const b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.length } return b;
}
// the voice is stored in pieces, because GitHub limits the size of an upload
const join = async urls => { const all = []; let done = 0; for (const u of urls) { const x = await grab(u, 'a', done); all.push(x); done += x.length } const b = new Uint8Array(done); let o = 0; for (const x of all) { b.set(x, o); o += x.length } return b };
const ready = () => going ||= (async () => {
  let [model, wasm] = await Promise.all([join([1, 2, 3, 4].map(i => `voice-${i}.onnx`)), grab('ort-wasm.gz', 'b')]);
  if (wasm[0] === 31 && wasm[1] === 139) wasm = new Uint8Array(await new Response(new Blob([wasm]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  
  ort.env.wasm.wasmBinary = wasm; const s = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', extra: { session: { disable_quant_qdq: '1' } } }); postMessage({ load: 1, ready: true }); return s;
})().catch(e => { going = null; throw e });
// A word said by itself sounds clipped, so the voice says "这个词是，" first and that part is cut away
const LEAD = ['zh', 'e', '4', '_', 'g', 'e', '5', '_', 'c', 'i', '2', '_', 'sh', 'i', '4', '_', '，', '_'];
const smooth = (y, a, b, w) => { const o = new Float32Array(Math.max(0, b - a)); let s = 0; for (let i = a - w; i < b + w; i++) { s += Math.abs(y[i] || 0); if (i - 2 * w >= a - w) s -= Math.abs(y[i - 2 * w] || 0); const k = i - w - a; if (k >= 0 && k < o.length) o[k] = s } return o };
const quiet = (y, a, b, w) => { const s = smooth(y, a, b, w); let m = 0; for (let i = 1; i < s.length; i++) if (s[i] < s[m]) m = i; return a + m };
async function speak({ ids, ends, end }, only, pace, gap) {
  const s = await ready(), lead = only && ids.length <= 16 ? LEAD : [], seq = ['^', ...lead, ...ids, ID[end] === undefined ? '，' : end, '_', '$'].map(x => ID[x]);
  const o = await s.run({ input: new ort.Tensor('int64', BigInt64Array.from(seq.map(BigInt)), [1, seq.length]), input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(seq.length)]), [1]), scales: new ort.Tensor('float32', Float32Array.from([.4, pace, .4]), [3]) });
  const y = o.output.data, d = o['/Ceil_output_0'].data, c = []; let t = 0; for (const x of d) c.push(t += x * HOP);
  let from = 0; if (lead.length) from = quiet(y, c[lead.length - 2], c[lead.length], 150);
  let mx = 0; for (let i = from; i < y.length; i++) mx = Math.max(mx, Math.abs(y[i])); const th = Math.max(mx * .02, .004); let a = from, b = y.length - 1; while (a < b && Math.abs(y[a]) <= th) a++; while (b > a && Math.abs(y[b]) <= th) b--; a = Math.max(from, a - 2600); b = Math.min(y.length, b + 2200);
  // slow mode: a short pause after each word, placed at the quietest moment between the two
  const cuts = []; if (gap) for (const e of ends.slice(0, -1)) { const q = c[lead.length + e], lo = Math.max((cuts.at(-1) || a) + 200, q - 900), hi = Math.min(b, q + 900); if (hi > lo) cuts.push(quiet(y, lo, hi, 110)) }
  const g = Math.round(gap * RATE), out = new Float32Array(b - a + g * cuts.length), k = .89 / (mx || 1); let at = 0, p = a;
  for (const q of [...cuts, b]) { const n = q - p; for (let i = 0; i < n; i++) out[at + i] = y[p + i] * k * Math.min(1, (i + 1) / 120, (n - i) / 180); at += n + g; p = q }
  return out;
}
onmessage = ({ data }) => {
  if (data.stop) { want = 0; return } if (data.warm) { ready().catch(() => { }); return }
  want = data.id; chain = chain.then(async () => {
    try { for (let i = 0; i < data.phrases.length; i++) { await new Promise(r => setTimeout(r)); if (want !== data.id) return; const pcm = await speak(data.phrases[i], data.phrases.length === 1, data.pace, data.gap); if (want === data.id) postMessage({ id: data.id, pcm, last: i === data.phrases.length - 1 }, [pcm.buffer]) } }
    catch (e) { postMessage({ id: data.id, err: String(e?.message || e) }) }
  });
};
