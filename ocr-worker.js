// Reads Chinese pages with PP-OCRv6 (PaddlePaddle, Apache 2.0), running in the browser.
importScripts('ort.wasm.min.js');
const dir = new URL('./', location.href).href, S = {}; let chars, engine;
ort.env.wasm.wasmPaths = dir; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency > 2 ? navigator.hardwareConcurrency - 1 : 2) : 1; ort.env.logLevel = 'error';
const SIZE = { find: 9.93e6, read: 21.24e6 }, got = {};
const tell = () => { const t = Object.values(SIZE).reduce((a, b) => a + b), n = Object.entries(got).reduce((a, [k, v]) => a + Math.min(v, SIZE[k]), 0); postMessage({ load: Math.min(1, n / t) }) };
const net = k => S[k] ||= (async () => {
  const parts = []; let n = 0;
  // the larger model is stored in pieces, because GitHub limits the size of an upload
  for (const f of k === 'read' ? [1, 2, 3, 4].map(i => `ocr-read-${i}.onnx`) : ['ocr-find.onnx']) {
  const r = await fetch(f); if (!r.ok) throw new Error('missing'); const rd = r.body.getReader();
  for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; got[k] = n; tell() }
  }
  const b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.length }
  ort.env.wasm.wasmBinary = await (engine ||= fetch('ort-wasm.gz').then(async r => { if (!r.ok) throw new Error('missing'); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); return h[0] === 31 && h[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b }).catch(e => { engine = null; throw e }));
  return ort.InferenceSession.create(b, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
})().catch(e => { delete S[k]; throw e });
const ready = () => Promise.all([net('find'), net('read'), chars ||= fetch('ocr-chars.json').then(r => { if (!r.ok) throw new Error('missing'); return r.json() }).catch(e => { chars = null; throw e })]);
const canvas = (w, h) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [c, g] };
const pixels = (g, W, H) => { const d = g.getImageData(0, 0, W, H).data, n = W * H, x = new Float32Array(3 * n); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = d[i * 4 + 2 - c] / 127.5 - 1; return x };

// Finds the lines. Each is {cx, cy, w, h, a}: a box turned by the angle a.
async function find(bmp) {
  const s = await net('find'), m = Math.max(bmp.width, bmp.height), lo = Math.min(bmp.width, bmp.height), k = Math.min(m > 1472 ? 1472 / m : 1, 4) * (lo < 640 && m < 1000 ? Math.min(2, 640 / lo) : 1), W = Math.max(32, Math.round(bmp.width * k / 32) * 32), H = Math.max(32, Math.round(bmp.height * k / 32) * 32), [, g] = canvas(W, H);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(bmp, 0, 0, W, H);
  const P = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', pixels(g, W, H), [1, 3, H, W]) }))[s.outputNames[0]].data, seen = new Uint8Array(W * H), out = [], st = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (seen[i] || P[i] <= .3) continue; let n = 0, sum = 0, cnt = 0; st[n++] = i; seen[i] = 1; const L = {}, R = {};
    while (n) { const q = st[--n], x = q % W, y = q / W | 0; sum += P[q]; cnt++; if (!(L[y] <= x)) L[y] = x; if (!(R[y] >= x)) R[y] = x; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, j = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && !seen[j] && P[j] > .3) { seen[j] = 1; st[n++] = j } } }
    if (cnt < 12 || sum / cnt < .5) continue;
    const pts = []; for (const y in L) pts.push([L[y], +y], [R[y] + 1, +y], [L[y], +y + 1], [R[y] + 1, +y + 1]); const b = tight(pts); if (Math.min(b.w, b.h) < 3) continue;
    // the model marks the core of each line, so grow the box back to the whole of it
    const d = b.w * b.h * 1.6 / (2 * (b.w + b.h)); out.push({ cx: b.cx * bmp.width / W, cy: b.cy * bmp.height / H, w: (b.w + 2 * d) * bmp.width / W, h: (b.h + 2 * d) * bmp.height / H, a: b.a });
  }
  return out;
}
// The smallest turned box around some points, with its angle kept between -45 and 45 degrees
function tight(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = q => { const h = []; for (const x of q) { while (h.length > 1 && cr(h.at(-2), h.at(-1), x) <= 0) h.pop(); h.push(x) } h.pop(); return h };
  const hull = [...half(p), ...half([...p].reverse())]; let best = null;
  for (let i = 0; i < hull.length; i++) {
    const u = hull[i], v = hull[(i + 1) % hull.length]; let a = Math.atan2(v[1] - u[1], v[0] - u[0]); a -= Math.round(a / (Math.PI / 2)) * Math.PI / 2; const c = Math.cos(a), s = Math.sin(a); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of hull) { const X = x * c + y * s, Y = y * c - x * s; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y }
    const w = x1 - x0, h = y1 - y0; if (!best || w * h < best.z) { const X = (x0 + x1) / 2, Y = (y0 + y1) / 2; best = { z: w * h, w, h, a, cx: X * c - Y * s, cy: X * s + Y * c } }
  }
  return best;
}
// Reads one line, cut straight out of the page
async function readLine(bmp, b) {
  const up = b.v, len = up ? b.h : b.w, th = up ? b.w : b.h, H = 48;
  const [c, q] = canvas(Math.max(1, Math.ceil(len)), Math.max(1, Math.ceil(th))); q.fillStyle = '#fff'; q.fillRect(0, 0, c.width, c.height); q.translate(len / 2, th / 2); if (up) q.rotate(-Math.PI / 2); q.rotate(-b.a); q.translate(-b.cx, -b.cy); q.drawImage(bmp, 0, 0);
  const full = Math.max(16, Math.ceil(H * len / th)), n = Math.ceil(full / 1500), cs = await chars; let t = '', conf = 0, k = 0;
  for (let part = 0; part < n; part++) {
    const w = full / n, W = Math.max(320, Math.ceil(w)), [, g] = canvas(W, H); g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); g.drawImage(c, part * c.width / n, 0, c.width / n, c.height, 0, 0, w, H);
    const s = await net('read'), o = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', pixels(g, W, H), [1, 3, H, W]) }))[s.outputNames[0]], V = o.dims[2]; let prev = 0;
    for (let i = 0; i < o.dims[1]; i++) { let a = 0, mx = -1; const at = i * V; for (let j = 0; j < V; j++) if (o.data[at + j] > mx) { mx = o.data[at + j]; a = j } if (a && a !== prev) { t += a > cs.length ? ' ' : cs[a - 1]; conf += mx; k++ } prev = a }
  }
  return { t, c: k ? conf / k : 0 };
}
// Chinese print uses full-width marks; the reader often returns narrow ones
const HAN = /\p{Script=Han}/u;
const neat = t => t.replace(/([\p{Script=Han}”」』）》])\s*([,.!?:;])(?!\d)/gu, (_, a, b) => a + { ',': '，', '.': '。', '!': '！', '?': '？', ':': '：', ';': '；' }[b]).replace(/([^\x00-\x7f]) +(?=[^\x00-\x7f])/g, '$1').replace(/\((?=[^)]*\p{Script=Han})([^)]*)\)/gu, '（$1）').replace(/\.{3,}|…+|⋯+|·{3,}/g, '……').trim();

// Reading order: cut the page at its widest gaps. Vertical text goes right to left, horizontal text top to bottom.
function order(L) {
  const vert = l => l.v, most = a => a.filter(vert).length * 2 > a.length;
  const gaps = (a, lo, hi) => { const s = [...a].sort((p, q) => p[lo] - q[lo]), cut = []; let end = s[0][hi], g = [s[0]]; const out = [g]; for (const l of s.slice(1)) { if (l[lo] >= end) { cut.push(l[lo] - end); out.push(g = []) } g.push(l); end = Math.max(end, l[hi]) } return { out, max: Math.max(0, ...cut), cut } };
  const thick = a => { const t = a.map(l => Math.min(l.x1 - l.x0, l.y1 - l.y0)).sort((p, q) => p - q); return t[t.length >> 1] };
  const go = a => {
    if (a.length < 2) return a; const v = most(a), th = thick(a), slim = a.map(l => { const w = l.x1 - l.x0, h = l.y1 - l.y0, m = Math.min(w, h) * .12; return { l, x0: l.x0 + m, x1: l.x1 - m, y0: l.y0 + m, y1: l.y1 - m } });
    const X = gaps(slim, 'x0', 'x1'), Y = gaps(slim, 'y0', 'y1'), wrap = (g, rev) => (rev ? [...g.out].reverse() : g.out).flatMap(p => go(p.map(s => s.l)));
    // across the lines first (columns, page halves), then along them
    const side = v ? Y : X, along = v ? X : Y;
    if (side.out.length > 1 && side.max > th * .7 && side.out.every(p => p.length > 1 || a.length < 4)) return wrap(split2(side), false);
    const wide = along.out.length > 1 && split2(along); if (wide) return wrap(wide, v);
    if (side.out.length > 1) return wrap(split2(side), false);
    return [...a].sort((p, q) => v ? q.x1 - p.x1 : p.y0 - q.y0);
  };
  // only the widest gap is cut each time
  const split2 = g => { const i = g.cut.indexOf(g.max) + 1; return { out: [g.out.slice(0, i).flat(), g.out.slice(i).flat()] } };
  return go(L);
}
function paragraphs(L, blocks) {
  const P = []; let prev = null; const v = l => l.v, s = l => v(l) ? l.y0 : l.x0, e = l => v(l) ? l.y1 : l.x1, th = l => { const t = v(l) ? l.x1 - l.x0 : l.y1 - l.y0; return l.t.length > 5 ? Math.min(t, (e(l) - s(l)) / l.t.length * 1.15) : t };
  // lines on a curved page have tall boxes, so size is judged by character spacing; very short lines are given the benefit of the doubt
  const alike = (a, b) => a.t.length < 5 || b.t.length < 5 || Math.abs(th(a) - th(b)) < Math.max(th(a), th(b)) * .3;
  const near = (l, i) => [L[i - 2], L[i - 1], L[i + 1], L[i + 2]].filter(k => k && k.cls !== 16 && v(k) === v(l) && Math.min(e(k), e(l)) - Math.max(s(k), s(l)) > 0 && alike(k, l) && Math.abs((v(l) ? k.x0 + k.x1 - l.x0 - l.x1 : k.y0 + k.y1 - l.y0 - l.y1) / 2) < th(l) * 5);
  L.forEach((l, i) => {
    if (l.cls === 16) { if (prev?.cls === 16 && v(prev) === v(l) && alike(prev, l)) P[P.length - 1] += l.t; else P.push('# ' + l.t); prev = l; return }
    const nb = near(l, i), size = th(l) * .85, top = Math.min(s(l), ...nb.map(s)), end = Math.max(e(l), ...nb.map(e)), ind = s(l) > top + size * .55 && s(l) < top + size * 2.9, talk = /^[「『“（(【〈《●○■□◆·•①-⑳]/.test(l.t);
    const same = prev && prev.cls === l.cls && v(prev) === v(l) && alike(prev, l);
    const done = /[。」』”！？!?…：:]$/.test(prev?.t || ''), long = prev && e(prev) - s(prev) > th(prev) * 7;
    if (same && !ind && (done ? prev.full && !talk : prev.full || long)) P[P.length - 1] += (/[A-Za-z0-9]$/.test(prev.t) && /^[A-Za-z0-9]/.test(l.t) ? ' ' : '') + l.t; else P.push((ind ? '　　' : '') + l.t);
    l.full = nb.length > 0 && e(l) > end - size * 1.9; prev = l;
  });
  return P;
}

onmessage = async ({ data: { id, blob, only } }) => {
  try {
    await ready(); const bmp = await createImageBitmap(blob); postMessage({ id, p: .05 }); const t0 = performance.now(); let L = await find(bmp); const t1 = performance.now();
    // which way the text runs; short boxes follow the rest of the page
    const sure = L.filter(l => Math.max(l.w, l.h) > Math.min(l.w, l.h) * 1.9), V = sure.filter(l => l.h > l.w).reduce((a, l) => a + l.h, 0) > sure.filter(l => l.w >= l.h).reduce((a, l) => a + l.w, 0); for (const l of L) l.v = sure.includes(l) ? l.h > l.w : V;
    if (only === 'v' || only === 'h') { const k = L.filter(l => l.v === (only === 'v')); if (k.length) L = k }
    // straighten the page before working out the reading order
    const as = L.filter(l => sure.includes(l)).map(l => l.a).sort((a, b) => a - b), A = as[as.length >> 1] || 0, c = Math.cos(A), s = Math.sin(A);
    for (const l of L) { const x = l.cx * c + l.cy * s, y = l.cy * c - l.cx * s; Object.assign(l, { x0: x - l.w / 2, x1: x + l.w / 2, y0: y - l.h / 2, y1: y + l.h / 2, cls: 1 }); if (!sure.includes(l)) l.a = A }
    for (let i = 0; i < L.length; i++) { const r = await readLine(bmp, L[i]); L[i].t = neat(r.t); if (L[i].v) L[i].t = L[i].t.replace(/([道說说問问曰])……(?=\p{Script=Han})/gu, '$1：「'); L[i].c = r.c; postMessage({ id, p: .1 + .9 * (i + 1) / L.length }) }
    L = L.filter(l => l.t && l.c > .5); const th = l => l.v ? l.x1 - l.x0 : l.y1 - l.y0, chinese = L.filter(l => HAN.test(l.t)), body = (chinese.length ? chinese : L).slice().sort((a, b) => th(a) - th(b)), med = body.length ? th(body[body.length >> 1]) : 0;
    // pinyin or zhuyin printed beside the characters, and page numbers at the edge
    if (chinese.length) L = L.filter(l => HAN.test(l.t) || !(/^[ㄅ-ㄯˊˇˋ˙\s]+$/.test(l.t) || th(l) < med * .85 && /^[a-züêāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ’'\s]+$/i.test(l.t)));
    const top = Math.min(...L.map(l => l.y0)), bot = Math.max(...L.map(l => l.y1)); if (L.length > 3) L = L.filter(l => !(/^[-–—·.\s\d]{1,8}$/.test(l.t) && (l.y0 < top + med || l.y1 > bot - med)));
    // pieces of one line that were found apart
    L.sort((a, b) => a.v ? a.y0 - b.y0 : a.x0 - b.x0); const M = [];
    for (const l of L) { const p = M.find(m => m.v === l.v && Math.abs(th(m) - th(l)) < med * .5 && (l.v ? Math.abs(m.x0 + m.x1 - l.x0 - l.x1) / 2 < th(l) * .35 && l.y0 - m.y1 < th(l) * 1.1 && l.y0 > m.y1 - th(l) * .8 : Math.abs(m.y0 + m.y1 - l.y0 - l.y1) / 2 < th(l) * .35 && l.x0 - m.x1 < th(l) * 1.1 && l.x0 > m.x1 - th(l) * .8)); if (p) { p.t += l.t; p.x0 = Math.min(p.x0, l.x0); p.x1 = Math.max(p.x1, l.x1); p.y0 = Math.min(p.y0, l.y0); p.y1 = Math.max(p.y1, l.y1) } else M.push(l) }
    for (const l of M) if (th(l) > med * 1.35 && l.t.length < 40 && M.length > 2) l.cls = 16;
    postMessage({ id, out: M.length ? paragraphs(order(M)) : [], threads: ort.env.wasm.numThreads, ms: [t1 - t0, performance.now() - t1] });
  } catch (e) { postMessage({ id, err: e?.message === 'missing' || /fetch/i.test(e?.message || '') ? 'The page reader could not be downloaded. Check your connection and try again.' : 'This page could not be read on this device. ' + (e?.message || '').slice(0, 120) }) }
};
