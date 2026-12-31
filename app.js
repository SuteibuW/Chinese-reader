{
const $ = id => document.getElementById(id);
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k.filter(x => x != null)); return e };
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem('cr-' + k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem('cr-' + k, JSON.stringify(v)) } catch { } } };
const opt = { size: 20, zoom: 1, dir: 'a', font: 'min', lead: '2.1', tap: true, furi: true, auto: true, ...ls.get('opt', {}) };
const saveOpt = () => ls.set('opt', opt);
let books = [], words = new Map(), ready = false;

// ---------- shelf
const COL = ['#1f3f73', '#8f2541', '#2d6358', '#b5791a', '#5d4a8c', '#33363d', '#a8472a', '#28708a'];
const cover = (title, c) => {
  const b = el('button', { className: 'cov', title }); b.style.setProperty('--c', c);
  b.innerHTML = '<svg viewBox="0 0 15 100" preserveAspectRatio="none" aria-hidden="true"><g stroke="#fff" stroke-opacity=".75" stroke-width=".7" fill="none" vector-effect="non-scaling-stroke"><path d="M6 0V100M6 5H15M6 35H15M6 65H15M6 95H15"/></g></svg>';
  b.append(el('span', { className: 'slip', lang: 'zh-CN', textContent: title })); return b;
};
function drawBooks() {
  const box = $('books'); box.replaceChildren(); $('loading').hidden = ready; if (!ready) return;
  if (!books.length) {
    const t = el('div', {}, el('h2', { textContent: 'Put something on the shelf' }), el('p', { textContent: 'Add a PDF, a photo of a page, a Word file, or text you copied. Several PDFs can become one book. Then tap or highlight anything you do not know to see its pinyin and English meaning, and to hear it.' }), el('button', { className: 'go', textContent: 'Add reading', onclick: () => openAdd() }));
    const c = cover('中文读本', COL[0]); c.tabIndex = -1; box.append(el('div', { className: 'empty' }, c, t)); return;
  }
  const g = el('div', { className: 'shelf' });
  for (const b of [...books].sort((x, y) => (y.opened || 0) - (x.opened || 0))) {
    const c = cover(b.title, COL[b.col % COL.length] || COL[0]); c.onclick = () => openBook(b.id); c.setAttribute('aria-label', 'Read ' + b.title);
    const i = el('i'); i.style.width = (b.n > 1 ? b.pos / (b.n - 1) * 100 : 100) + '%';
    g.append(el('div', { className: 'bk' }, c, el('div', { className: 'bar' }, i), el('div', { className: 'meta' }, el('span', { textContent: b.n > 1 ? `Page ${b.pos + 1} of ${b.n}` : '1 page' }), el('button', { className: 'bare', textContent: '⋯', ariaLabel: 'Details for ' + b.title, onclick: () => bookMenu(b.id) })), deckOf(b.id).length ? el('button', { className: 'deck', textContent: deckLabel(b.id), onclick: () => openStudy(b.id) }) : null)); const dk = g.lastChild.querySelector('.deck'); if (dk) dk.dataset.deck = b.id;
  }
  box.append(g);
}
function rubyNodes(pairs) { return pairs.map(([a, r]) => r && r !== a ? el('ruby', {}, a, el('rt', { textContent: r })) : document.createTextNode(a)) }
const plainPy = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f’]/g, '');
function drawWords() {
  const q = $('wordFind').value.trim().toLowerCase(), L = $('wordList'); L.replaceChildren();
  const list = [...words.values()].filter(w => !q || [w.t, w.read, plainPy(w.read), w.en].join(' ').toLowerCase().includes(q)).sort((a, b) => b.at - a.at);
  if (!list.length) L.append(el('p', { className: 'soft', style: 'padding:24px 0', textContent: q ? 'No saved word matches that.' : 'Everything you look up while reading is kept here.' }));
  for (const w of list.slice(0, 300)) L.append(el('div', { className: 'wd' }, el('b', { lang: 'zh-CN' }, ...rubyNodes(w.t.length < 40 ? w.ruby || [[w.t, '']] : [[w.t.slice(0, 40) + '…', '']])), el('div', {}, w.t.length < 40 && w.read ? el('p', { className: 'soft', textContent: w.read }) : null, el('p', { textContent: w.en || '' }), el('p', { className: 'soft', textContent: w.from || '' })), hear(w), el('button', { className: 'bare', textContent: '×', ariaLabel: 'Remove ' + w.t.slice(0, 20), onclick: () => Store.delWord(w.id) })));
}
const tab = w => { $('books').hidden = w; $('words').hidden = !w; $('tBooks').ariaPressed = !w; $('tWords').ariaPressed = w; if (w) drawWords() };
$('tBooks').onclick = () => tab(false); $('tWords').onclick = () => tab(true); $('wordFind').oninput = drawWords;
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());

let menuId;
function bookMenu(id) { const b = books.find(x => x.id === id); menuId = id; $('bT').value = b.title; $('bErr').hidden = true; $('bDel').textContent = 'Delete book'; $('bInfo').textContent = `${b.n} page${b.n > 1 ? 's' : ''}. Added ${new Date(b.at).toLocaleDateString()}.${deckOf(id).length ? ` Its flash cards (${deckOf(id).length} saved) are deleted with it.` : ''}`; $('dBook').showModal() }
const bAct = async f => { try { $('bErr').hidden = true; await f(); $('dBook').close() } catch (e) { $('bErr').textContent = e.message; $('bErr').hidden = false } };
$('bSave').onclick = () => bAct(() => Store.patch(menuId, { title: $('bT').value.trim() || 'Untitled' }));
$('bMore').onclick = () => { $('dBook').close(); openAdd(menuId) };
$('bDel').onclick = () => { if ($('bDel').textContent === 'Delete book') { $('bDel').textContent = 'Delete for good?'; return } bAct(async () => { const id = menuId; await Store.delBook(books.find(x => x.id === id)); for (const c of deckOf(id)) dropCard(c.id) }) };

// ---------- adding
let files = [], pasteTab = false, stop = null, titled = false;
function openAdd(into) {
  if (!stop) { files = []; titled = false; $('title').value = ''; $('aErr').hidden = true; pasteTab = false }
  $('into').replaceChildren(el('option', { value: '', textContent: 'A new book' }), ...books.map(b => el('option', { value: b.id, textContent: 'The end of ' + b.title }))); $('into').value = into || '';
  drawAdd(); if (!$('dAdd').open) $('dAdd').showModal();
}
function drawAdd() {
  const busy = !!stop, multi = files.length > 1, many = multi && $('many').checked && !$('into').value, has = pasteTab ? !!$('pt').value.trim() : files.length > 0;
  $('aFiles').ariaPressed = !pasteTab; $('aPaste').ariaPressed = pasteTab; $('aFiles').disabled = $('aPaste').disabled = busy;
  $('pFiles').hidden = pasteTab || files.length > 0; $('pList').hidden = pasteTab || !files.length || busy; $('pPaste').hidden = !pasteTab || busy;
  $('how').hidden = !multi || !!$('into').value; $('pInto').hidden = busy || !has || !books.length || many; $('pTitle').hidden = busy || !has || many || !!$('into').value;
  $('aGo').hidden = busy || !has; $('aStop').hidden = $('prog').hidden = !busy;
  $('flHead').textContent = files.length === 1 ? '1 file' : `${files.length} files`; $('flSort').hidden = !multi;
  $('fl').replaceChildren(...files.map((f, i) => { const mv = d => () => { files.splice(i + d, 0, files.splice(i, 1)[0]); drawAdd() }; return el('li', {}, el('em', { textContent: i + 1 }), el('span', { textContent: f.name }), multi ? el('button', { className: 'bare', textContent: '↑', ariaLabel: 'Move up', disabled: !i, onclick: mv(-1) }) : null, multi ? el('button', { className: 'bare', textContent: '↓', ariaLabel: 'Move down', disabled: i === files.length - 1, onclick: mv(1) }) : null, el('button', { className: 'bare', textContent: '×', ariaLabel: 'Remove', onclick: () => { files.splice(i, 1); drawAdd() } })) }));
}
function take(list) {
  const all = [...list], ok = all.filter(Importer.kind), no = all.filter(f => !Importer.kind(f));
  files = files.length ? [...files, ...Importer.sort(ok)] : Importer.sort(ok); pasteTab = false;
  if (!titled && files.length) $('title').value = Importer.guessTitle(files);
  $('aErr').hidden = !no.length; $('aErr').textContent = no.length ? `Left out ${no.map(f => f.name).join(', ')}. Only PDF, picture, .docx and text files can be added.` : ''; drawAdd();
}
$('addBtn').onclick = () => openAdd(); $('file').onchange = e => { take(e.target.files); e.target.value = '' }; $('flMore').onclick = () => $('file').click();
$('flSort').onclick = () => { files = Importer.sort(files); drawAdd() }; $('aFiles').onclick = () => { pasteTab = false; drawAdd() }; $('aPaste').onclick = () => { pasteTab = true; drawAdd(); $('pt').focus() };
$('pt').oninput = () => { ls.set('draft', $('pt').value.slice(0, 200000)); if (!titled) $('title').value = $('pt').value.trim().split('\n')[0].slice(0, 24); drawAdd() }; $('title').oninput = () => titled = true;
$('into').onchange = $('one').onchange = $('many').onchange = drawAdd;
addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('on') }); addEventListener('dragleave', () => $('drop').classList.remove('on'));
addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('on'); if (e.dataTransfer.files.length && !stop) { if (!$('dAdd').open) openAdd(); take(e.dataTransfer.files) } });
$('aStop').onclick = () => stop?.abort(new Error('Stopped. Nothing was added.'));
$('aGo').onclick = async () => {
  stop = new AbortController(); $('aErr').hidden = true; const sig = stop.signal, warn = [];
  const prog = (t, x) => { $('progT').textContent = t; $('prog').querySelector('i').style.width = x * 100 + '%' }; prog('Starting', 0);
  const many = files.length > 1 && $('many').checked && !$('into').value && !pasteTab, into = books.find(b => b.id === $('into').value), title = $('title').value.trim() || 'Untitled'; drawAdd();
  let id, done = 0;
  try {
    for (const set of pasteTab ? [null] : many ? files.map(f => [f]) : [files]) {
      const B = set ? await Importer.read(set, prog, sig) : Importer.fromText($('pt').value); warn.push(...B.warn);
      if (into) { await Store.extend(into, B, x => prog('Saving', x)); id = into.id }
      else id = await Store.addBook({ title: many ? Importer.guessTitle(set) : title, col: Math.floor(Math.random() * COL.length), parts: B.parts, toc: B.toc.slice(0, 600) }, B.units, x => prog('Saving', x));
      done++;
    }
    if (pasteTab) { $('pt').value = ''; ls.set('draft', '') }
    stop = null; $('dAdd').close(); files = []; if (warn.length) note(warn[0]); if (!many) { if (into) { delete cache[id]; } await waitBook(id); openBook(id, into ? into.n : 0) }
  } catch (e) { stop = null; if (done) files = files.slice(done); $('aErr').textContent = e?.message || 'That file could not be added.'; $('aErr').hidden = false; drawAdd() }
};
const waitBook = async id => { for (let i = 0; i < 50 && !books.find(b => b.id === id); i++) await new Promise(r => setTimeout(r, 100)) };
let noteT; const note = (t, keep) => { $('note').textContent = t; $('note').hidden = false; clearTimeout(noteT); if (!keep) noteT = setTimeout(() => $('note').hidden = true, 8000) };

// ---------- reading
let bk = null, cur = 0, mode = 'text', unit = null, cache = {}, draw = 0;
const locate = (b, i) => { let k = 0; while (k < b.blocks.length - 1 && i >= b.blocks[k]) i -= b.blocks[k++]; return [k, i] };
async function block(b, k) { const c = cache[b.id] ||= {}; if (!c[k]) c[k] = Store.getBlock(b.id, k).catch(e => { delete c[k]; throw e }); return c[k] }
async function getUnit(b, i) { const [k, j] = locate(b, i); return (await block(b, k))[j] }
async function setUnit(b, i, v) { const [k, j] = locate(b, i), bl = await block(b, k); Object.assign(bl[j], v); await Store.setBlock(b.id, k, bl) }
const wantOCR = u => u.s === 'scan';
async function openBook(id, at) {
  const b = books.find(x => x.id === id); if (!b) return;
  bk = b; mode = 'text'; $('home').hidden = true; $('read').hidden = false; $('bkTitle').textContent = b.title; closeLook(); drawStudyBtn(); applyOpt();
  await show(Math.min(at ?? b.pos ?? 0, b.n - 1)); Store.patch(id, { opened: Date.now() }).catch(() => { });
}
$('back').onclick = () => { Speech.stop(); flush(); if (ocr) ocr.ctl.abort(); bk = null; pdfOpen?.then(p => p.pdf.destroy()).catch(() => { }); pdfOpen = null; $('read').hidden = true; $('home').hidden = false; closeLook(); drawBooks() };
let posT; const flush = () => { if (posT) { clearTimeout(posT); posT = null; Store.patch(bk.id, { pos: cur }).catch(() => { }) } };
async function show(i, keep) {
  const id = ++draw, b = bk; if (cur !== i) { clearTimeout(posT); posT = setTimeout(() => { posT = null; Store.patch(b.id, { pos: i }).catch(() => { }) }, 1500) }
  cur = i; $('slide').max = b.n; $('slide').value = i + 1; $('where').textContent = `${i + 1} / ${b.n}`; $('prev').disabled = !i; $('next').disabled = i >= b.n - 1;
  $('foot').hidden = b.n < 2;
  try { const u = await getUnit(b, i); if (id !== draw) return; unit = u } catch (e) { if (id === draw) { unit = null; $('stage').replaceChildren(ask(e.message, 'Try again', () => show(i))) } return }
  const hasPage = unit.a >= 0; $('modes').hidden = !hasPage; const m = hasPage ? mode : 'text'; $('mText').ariaPressed = m === 'text'; $('mPage').ariaPressed = m === 'page';
  $('pick').hidden = true; const y = $('stage').scrollTop;
  if (m === 'page') await drawPage(id); else drawText();
  if (id === draw) { $('stage').scrollTop = keep ? y : 0; if (i + 1 < b.n) getUnit(b, i + 1).catch(() => { }) }
}
const ask = (t, btn, fn, wait) => el('div', { className: 'ask' }, el('p', { textContent: t, className: wait ? 'wait' : '' }), btn ? el('button', { className: 'go', textContent: btn, onclick: fn }) : null);
function drawText() {
  const st = $('stage'); st.replaceChildren();
  if (wantOCR(unit)) {
    const busy = ocr?.i === cur && ocr.b === bk.id;
    if (busy) st.append(ask('Reading the words on this page', 'Stop', () => ocr.ctl.abort(), true));
    else if (unit.err || !opt.auto) st.append(ask(unit.err || 'This page is a picture. Turn it into text to change its size and look words up.', 'Turn into text', () => { delete unit.err; readPage(cur) }));
    else { readPage(cur); return }
    return;
  }
  const box = el('div', { id: 'text', lang: 'zh-CN' }); if (!unit.p.length) { box.append(el('p', { className: 'soft', lang: 'en', textContent: unit.ocr ? 'No words were found on this page. If it does have words, see that the photo is upright and in focus.' : 'This page has no words on it.' })); if (unit.ocr) box.append(el('button', { textContent: 'Read this page again', onclick: () => $('oRedo').click() })) }
  const marks = opt.furi ? [...words.values()].filter(w => w.t.length <= 12 && w.ruby) : [];
  for (const p of unit.p) { const h = p.startsWith('# '), t = h ? p.slice(2) : p; box.append(el(h ? 'h3' : 'p', {}, ...marked(t, marks))) }
  st.append(box);
}
// Words already looked up get their pinyin, only where they stand as whole words
function marked(t, marks) {
  const hit = marks.filter(w => t.includes(w.t)); if (!hit.length) return [t];
  const cut = Dict.segments(t), S = cut && new Set(cut), used = [];
  hit.sort((a, b) => b.t.length - a.t.length);
  for (const w of hit) for (let i = t.indexOf(w.t); i >= 0; i = t.indexOf(w.t, i + w.t.length)) { const e = i + w.t.length; if (S && !(S.has(i) && (S.has(e) || w.t.length > 2))) continue; if (used.every(u => e <= u[0] || i >= u[1])) used.push([i, e, w]) }
  used.sort((a, b) => a[0] - b[0]); const out = []; let at = 0;
  for (const [i, e, w] of used) { if (i > at) out.push(t.slice(at, i)); out.push(el('span', { className: 'k' + (look?.t === w.t ? ' now' : '') }, ...rubyNodes(w.t.length === 1 ? [[w.t, Dict.reading(t, i) || w.ruby[0][1]]] : w.ruby))); at = e }
  if (at < t.length) out.push(t.slice(at)); return out;
}

// original page
let pdfOpen = null;
async function partPdf(a) { if (pdfOpen?.key !== a) { pdfOpen?.then(p => p.pdf.destroy()).catch(() => { }); const p = Store.getFile(a).then(async f => ({ pdf: await Importer.openPdf(new Uint8Array(await f.arrayBuffer())) })); p.key = a; pdfOpen = p; p.catch(() => { if (pdfOpen === p) pdfOpen = null }) } return (await pdfOpen).pdf }
async function drawPage(id) {
  const st = $('stage'), part = bk.parts[unit.a], u = unit; if (!st.querySelector('#pg')) st.replaceChildren(ask('Opening the page', null, null, true));
  try {
    const W = Math.max(280, st.clientWidth - 32), pg = el('div', { id: 'pg' });
    if (part.k === 'img') { const url = URL.createObjectURL(await Store.getFile(part.a)), im = el('img', { src: url, alt: 'Original page' }); await im.decode(); URL.revokeObjectURL(url); const w = Math.min(W, 900) * opt.zoom; im.style.width = w + 'px'; pg.append(im) }
    else {
      const p = await (await partPdf(part.a)).getPage(u.n + 1), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(W, 900) / v0.width * opt.zoom }), dpr = Math.min(2, devicePixelRatio || 1), c = el('canvas', { width: v.width * dpr, height: v.height * dpr });
      c.style.width = v.width + 'px'; c.style.height = v.height + 'px'; pg.append(c); await p.render({ canvasContext: c.getContext('2d'), viewport: v, transform: [dpr, 0, 0, dpr, 0, 0] }).promise;
      if (id !== draw) return;
      if (u.s === 'ok' && !u.ocr) { const l = el('div', { className: 'textLayer', lang: 'zh-CN' }); l.style.setProperty('--scale-factor', v.scale); pg.append(l); st.replaceChildren(pg); await pdfjsLib.renderTextLayer({ textContentSource: await p.getTextContent(), container: l, viewport: v, textDivs: [] }).promise }
    }
    if (id !== draw) return; st.replaceChildren(pg);
    if (wantOCR(u) || u.ocr) pg.after(el('p', { className: 'soft', style: 'text-align:center;margin:-60px 16px 80px', textContent: 'This page is a picture. Switch to Text to look words up.' }));
  } catch (e) { if (id === draw) st.replaceChildren(ask(e instanceof Error ? e.message : 'The original page could not be opened.', 'Try again', () => show(cur))) }
}

// scanned page -> text
let ocr = null;
async function pageImage(b, u) {
  const part = b.parts[u.a]; if (part.k === 'img') return Store.getFile(part.a);
  const p = await (await partPdf(part.a)).getPage(u.n + 1), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 2200 / Math.max(v0.width, v0.height) }), c = el('canvas', { width: v.width, height: v.height });
  await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; return new Promise(r => c.toBlob(r, 'image/jpeg', .9));
}

async function readPage(i, quiet) {
  if (ocr) return; const b = bk, u = await getUnit(b, i); if (!wantOCR(u) || ocr || bk?.id !== b.id) return;
  const me = ocr = { b: b.id, i, ctl: new AbortController() }, here = () => bk?.id === b.id && cur === i; if (here() && mode === 'text') drawText();
  try {
    me.ctl.signal.addEventListener('abort', () => Ocr.stop());
    const stopped = new Promise((_, no) => me.ctl.signal.addEventListener('abort', () => no({ code: 'cancelled' })));
    const show1 = x => { const w = $('stage').querySelector('.wait'); if (w && here()) w.textContent = x.read ? `Reading the words on this page, ${Math.round(x.read * 100)}%` : `Getting the page reader ready. This download happens only once. ${Math.round(x.load * 100)}%` };
    const p = await Promise.race([pageImage(b, u).then(img => Ocr.read(img, opt.dir, show1)), stopped]);
    ocr = null; await setUnit(b, i, { p, s: 'ok', ocr: 2 });
  } catch (e) {
    ocr = null; const c = e?.code;
    u.err = c === 'cancelled' ? 'Stopped. This page is still a picture.' : e instanceof Error ? e.message : 'This page could not be read. You can still see the original page.';
    if (quiet && !here()) delete u.err; if (here() && mode === 'text') drawText(); return;
  }
  if (here()) { if (mode === 'text') drawText() } 
  if (bk?.id !== b.id || !opt.auto) return;
  // get one page ahead of the reader, starting with the page in view
  for (const j of [cur, cur + 1]) if (j < b.n) { const n = await getUnit(b, j).catch(() => null); if (n && wantOCR(n) && !n.err) { if (mode === 'text') readPage(j, j !== cur); return } }
}

// controls
const turn = d => { if (bk && cur + d >= 0 && cur + d < bk.n) { closeLook(); goTo(cur + d) } };
async function goTo(i) { await show(i); if (opt.auto && mode === 'text' && !ocr && bk && i + 1 < bk.n && unit && !wantOCR(unit)) readPage(i + 1, true) }
$('prev').onclick = () => turn(-1); $('next').onclick = () => turn(1); $('slide').oninput = e => $('where').textContent = `${e.target.value} / ${bk.n}`; $('slide').onchange = e => { closeLook(); goTo(e.target.value - 1) };
addEventListener('keydown', e => { if (!bk || deck || document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(1); else if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(-1); else if (e.key === 'Escape') closeLook(); else return; e.preventDefault() });
$('mText').onclick = () => { mode = 'text'; closeLook(); show(cur) }; $('mPage').onclick = () => { mode = 'page'; closeLook(); show(cur) };
const inPage = () => mode === 'page' && unit?.a >= 0;
const size = d => { if (inPage()) { opt.zoom = Math.min(4, Math.max(.5, +(opt.zoom + d * .25).toFixed(2))); show(cur, true) } else { opt.size = Math.min(56, Math.max(14, opt.size + d * (opt.size >= 28 ? 4 : 2))); applyOpt() } saveOpt() };
$('less').onclick = () => size(-1); $('more').onclick = () => size(1);
function applyOpt() { const s = $('read').style; s.setProperty('--fs', opt.size + 'px'); s.setProperty('--lh', opt.lead); s.setProperty('--rf', `var(--${opt.font})`); $('oFont').value = opt.font; $('oDir').value = opt.dir; $('oLead').value = opt.lead; $('oTap').checked = opt.tap; $('oFuri').checked = opt.furi; $('oAuto').checked = opt.auto }
for (const [i, k, p] of [['oFont', 'font', 'value'], ['oLead', 'lead', 'value'], ['oDir', 'dir', 'value'], ['oTap', 'tap', 'checked'], ['oFuri', 'furi', 'checked'], ['oAuto', 'auto', 'checked']]) $(i).onchange = e => { opt[k] = e.target[p]; saveOpt(); applyOpt(); if (k !== 'tap' && k !== 'dir' && !inPage() && !ocr) show(cur, true) };
$('optBtn').onclick = () => { $('oEdit').hidden = !unit || wantOCR(unit); $('oRedo').hidden = !unit || unit.a < 0 || wantOCR(unit); $('dOpt').showModal() };
$('oEdit').onclick = () => { $('dOpt').close(); $('et').value = unit.p.join('\n'); $('dEdit').showModal() };
$('eSave').onclick = async () => { try { await setUnit(bk, cur, { ...(unit.ocr ? { ocr: 2 } : {}), p: $('et').value.split('\n').map(l => l.trimEnd()).filter(l => l.trim()) }); $('dEdit').close(); show(cur, true) } catch (e) { note(e.message) } };
$('oRedo').onclick = () => { $('dOpt').close(); if (ocr) return note('Another page is being read. Try again when it is done.'); mode = 'text'; Object.assign(unit, { s: 'scan' }); delete unit.err; readPage(cur) };
new ResizeObserver(() => { if (bk && $('stage').clientWidth && inPage() && $('stage').querySelector('#pg') && Math.abs($('stage').clientWidth - (+$('stage').dataset.w || 0)) > 40) { $('stage').dataset.w = $('stage').clientWidth; show(cur, true) } }).observe($('stage'));

// contents and search
$('tocBtn').onclick = $('where').onclick = () => { $('goN').max = bk.n; $('goN').value = cur + 1; $('find').value = ''; toc(); $('dToc').showModal() };
const jump = (u, ...k) => el('button', { onclick: () => { $('dToc').close(); closeLook(); goTo(u) } }, el('small', { textContent: u + 1 }), ...k);
function toc() { const t = bk.toc || []; $('tocMsg').textContent = t.length ? '' : 'This book has no chapter list.'; $('tocList').replaceChildren(...t.map(x => { const b = jump(x.u, x.t); b.style.paddingLeft = 4 + (x.d || 0) * 20 + 'px'; return b })) }
$('goForm').onsubmit = e => { e.preventDefault(); const n = Math.min(bk.n, Math.max(1, +$('goN').value || 1)); $('dToc').close(); closeLook(); goTo(n - 1) };
$('findForm').onsubmit = async e => {
  e.preventDefault(); const q = $('find').value.normalize('NFKC').trim().toLowerCase(), b = bk; if (!q) return toc(); $('tocList').replaceChildren(); $('tocMsg').textContent = 'Searching…'; let n = 0, i = 0, scans = 0;
  try { for (let k = 0; k < b.blocks.length && n < 200; k++) for (const u of await block(b, k)) { const at = i++; if (wantOCR(u)) scans++; for (const p of u.p) { const j = p.normalize('NFKC').toLowerCase().indexOf(q); if (j >= 0 && n < 200) { n++; const s = p.normalize('NFKC'); $('tocList').append(jump(at, (j > 14 ? '…' : '') + s.slice(Math.max(0, j - 14), j), el('mark', { textContent: s.slice(j, j + q.length) }), s.slice(j + q.length, j + q.length + 34))) } } } $('tocMsg').textContent = (n ? `${n}${n >= 200 ? ' or more' : ''} found.` : 'Not found.') + (scans ? ` ${scans} scanned pages have not been turned into text yet, so they were not searched.` : '') } catch (x) { $('tocMsg').textContent = x.message }
};

// ---------- looking up
let look = null, own = false, touchSel = null, handled = '';
const root = n => (n?.nodeType === 1 ? n : n?.parentElement)?.closest('#text p,#text h3,.textLayer');
const nodesOf = r => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT, n => n.parentElement.closest('rt') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT), a = []; while (w.nextNode()) a.push(w.currentNode); return a };
const textOf = r => Dict.tidy(nodesOf(r).map(n => n.data).join(''));
const offset = (r, node, off) => { let n = 0; const rg = document.createRange(); rg.selectNodeContents(r); try { rg.setEnd(node, off) } catch { return 0 } const f = rg.cloneContents(); f.querySelectorAll?.('rt').forEach(x => x.remove()); n = f.textContent.length; return n };
const clean = s => Dict.tidy(s).replace(/[\r\n]+/g, '').replace(/([^\x00-\x7f])\s+(?=[^\x00-\x7f])/g, '$1').trim();
function selected() {
  const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return null; const r = s.getRangeAt(0); if (!$('stage').contains(r.commonAncestorContainer)) return null;
  const f = r.cloneContents(); f.querySelectorAll('rt').forEach(x => x.remove()); const t = clean(f.textContent); if (!t) return null;
  const p = root(r.startContainer), all = p ? textOf(p) : t, at = p ? offset(p, r.startContainer, r.startOffset) : 0;
  return { t, all, at, rect: r.getBoundingClientRect() };
}
function charAt(x, y) {
  let n, o; if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(x, y); n = c?.offsetNode; o = c?.offset } else { const c = document.caretRangeFromPoint?.(x, y); n = c?.startContainer; o = c?.startOffset }
  if (n?.nodeType !== 3 || n.parentElement.closest('rt')) { const rb = document.elementFromPoint(x, y)?.closest?.('ruby'); if (!rb) return null; n = rb.firstChild; o = 0; return { n, o } }
  const g = document.createRange();
  for (const k of [o, o - 1]) if (k >= 0 && k < n.length) { g.setStart(n, k); g.setEnd(n, k + 1); for (const r of g.getClientRects()) if (x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 4 && y <= r.bottom + 4) return { n, o: k } }
  return null;
}
function paint(r, s, e) {
  const g = document.createRange(); let at = 0, st = false; for (const n of nodesOf(r)) { if (!st && s < at + n.length) { g.setStart(n, s - at); st = true } if (st && e <= at + n.length) { g.setEnd(n, e - at); break } at += n.length }
  own = true; handled = clean(textOf(r).slice(s, e)); const q = getSelection(); q.removeAllRanges(); q.addRange(g); setTimeout(() => own = false, 80); return g.getBoundingClientRect();
}
async function tap(x, y) {
  const c = charAt(x, y); if (!c) return closeLook(); if (!opt.tap) return; const r = root(c.n); if (!r) return;
  const all = textOf(r), at = offset(r, c.n, c.o), w = await Dict.wordAt(all, at); if (!w || !r.isConnected) return;
  start({ t: all.slice(w.s, w.e).trim(), all, at: w.s, rect: paint(r, w.s, w.e), hits: w.hits });
}
let down = null;
$('stage').addEventListener('pointerdown', e => { const s = getSelection(); down = e.button || e.target.closest('button') ? null : { x: e.clientX, y: e.clientY, t: Date.now(), touch: e.pointerType !== 'mouse', sel: !s.isCollapsed && !own && touchSel } });
$('stage').addEventListener('scroll', () => { if (down?.touch) down = null });
addEventListener('pointercancel', () => down = null);
addEventListener('pointerup', e => {
  const d = down; down = null; if (!d) return; const still = Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7;
  setTimeout(() => { if (still && Date.now() - d.t < 500) { const s = getSelection(); if (d.touch && d.sel) return; if (s.isCollapsed || e.pointerType !== 'mouse') tap(e.clientX, e.clientY); else { const q = selected(); if (q && q.t !== look?.t) { handled = q.t; start(q) } } } else if (!d.touch) { const q = selected(); if (q) { handled = q.t; start(q) } } }, 20);
});
document.addEventListener('selectionchange', () => { if (own || !bk) return; clearTimeout(touchSel?.timer); const timer = setTimeout(() => { if (own || down && !down.touch) return; const q = selected(); touchSel = q && q.t !== handled ? q : null; $('pick').hidden = !touchSel }, 250); touchSel = touchSel ? Object.assign(touchSel, { timer }) : null });
$('pick').onpointerdown = e => e.preventDefault(); $('pick').onclick = () => { const q = touchSel; touchSel = null; $('pick').hidden = true; if (q) { handled = q.t; start(q) } };
function closeLook() { if (!look?.card) look?.ctl?.abort(); if (/^s/.test(Speech.now || '')) Speech.stop(); look = null; $('side').hidden = true; $('pick').hidden = true; $('stage').style.paddingBottom = ''; document.querySelectorAll('.now').forEach(x => x.classList.remove('now')) }
$('lClose').onclick = closeLook;
$('lCopy').onclick = async () => { const l = look; try { await navigator.clipboard.writeText([l.t, l.read, l.en || l.senses?.join('; ')].filter(Boolean).join('\n')); $('lCopy').textContent = 'Copied' } catch { $('lCopy').textContent = 'Copy blocked' } setTimeout(() => $('lCopy').textContent = 'Copy', 1500) };
$('lSent').onclick = () => { const { all, at } = look; let s = at, e = at; while (s > 0 && !/[。！？!?]/.test(all[s - 1])) s--; while (e < all.length && !/[。！？!?]/.test(all[e])) e++; while (e < all.length && /[。！？!?」』）]/.test(all[e])) e++; const t = clean(all.slice(s, e)); if (t && t !== look.t) start({ t: t.slice(0, 600), all, at: s, rect: look.rect }) };

// speaking
const SPK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/></svg>';
const hear = w => { const b = el('button', { className: 'bare hear', ariaLabel: 'Listen to ' + w.t.slice(0, 20), ariaPressed: Speech.now === 'w' + w.id, innerHTML: SPK, onclick: async () => { const e = await Speech.say(w.t, false, 'w' + w.id, w.ruby); if (e) note(e) } }); b.dataset.k = 'w' + w.id; return b };
$('sGo').dataset.k = 's1'; $('sSlow').dataset.k = 's2';
const speak = async slow => { const l = look; if (!l) return; $('sErr').hidden = true; const e = await Speech.say(l.t, slow, slow ? 's2' : 's1', l.ruby); if (e && look === l) { $('sErr').textContent = e; $('sErr').hidden = false } };
$('sGo').onclick = () => speak(false); $('sSlow').onclick = () => speak(true);
Speech.onState((k, load) => {
  document.querySelectorAll('[data-k]').forEach(b => b.ariaPressed = b.dataset.k === k); $('sGo').querySelector('span').textContent = k === 's1' ? 'Stop' : 'Listen'; $('sSlow').textContent = k === 's2' ? 'Stop' : 'Slowly';
  const w = load === undefined ? '' : `Getting the voice ready, ${Math.round(load * 100)}%. This download happens only once.`; if (/^s/.test(k || '')) { $('sWait').textContent = w; $('sWait').hidden = !w } else { $('sWait').hidden = true; if (w) note(w) }
});
Speech.pick = opt.say || 'xy';
Speech.onVoices(() => { const s = $('oVoice'), v = Speech.voices; s.replaceChildren(el('option', { value: 'xy', textContent: 'Xiao Ya, natural and clear' }), ...v.map(x => el('option', { value: x.voiceURI, textContent: x.name.replace(/^Microsoft /, '') + (/tw|hant/i.test(x.lang) ? ', Taiwan' : '') + ' (this device)' }))); s.value = v.some(x => x.voiceURI === opt.say) ? opt.say : 'xy' });
$('oVoice').onchange = e => { opt.say = Speech.pick = e.target.value; saveOpt(); Speech.stop(); Speech.say('你好，我们开始读书吧。', false, 'v') };

function drawLook() {
  const l = look; if (!l) return; const long = l.t.length > 14; $('side').hidden = false;
  $('hw').className = long ? 'long' : ''; $('hw').replaceChildren(...rubyNodes(l.ruby || [[l.t, '']])); $('sGo').parentElement.hidden = l.t.length > 600; drawKeep(l); $('rd').textContent = l.read || ''; $('rd').hidden = !l.read || l.read === l.t;
  $('lInfo').textContent = l.info || ''; $('lInfo').hidden = !l.info;
  const f = (id, v) => { $(id).textContent = v || (l.busy ? id === 'dEn' && l.long ? 'Translating' : 'Looking' : '—'); $(id).classList.toggle('wait', !v && !!l.busy) }; f('dEn', l.en || (l.senses?.length ? ' ' : '')); $('enBox').hidden = !l.en && !l.busy && !l.senses?.length; $('dEn').hidden = !l.en && !!l.senses?.length; $('lWeb').hidden = l.t.length > 20; $('lWeb').href = 'https://www.mdbg.net/chinese/dictionary?page=worddict&wdqb=' + encodeURIComponent(l.look || l.t);
  $('dSense').replaceChildren(...(l.senses || []).map(s => el('li', { textContent: s }))); $('dSense').hidden = !l.senses?.length;
  $('dNoteBox').hidden = !l.note; $('dNote').textContent = l.note || ''; $('partBox').hidden = !l.parts?.length; $('partH').textContent = l.senses?.length ? 'Also read or used as' : 'Word by word';
  $('parts').replaceChildren(...(l.parts || []).map(p => el('div', {}, el('b', { lang: 'zh-CN', textContent: p[0] }), el('i', { textContent: p[1] }), el('p', { textContent: p[2] }))));
  $('lErr').hidden = !l.err; $('lErr').textContent = l.err || ''; $('lSent').hidden = long && /[。！？]$/.test(l.t);
}
async function start(q, fresh) {
  if (!q.t || q.t === look?.t && !fresh && !look.err) return; if (!look?.card || fresh) look?.ctl?.abort(); document.querySelectorAll('.now').forEach(x => x.classList.remove('now')); $('pick').hidden = true;
  const l = look = { book: bk?.id, t: q.t, all: q.all, at: q.at, rect: q.rect, ctl: new AbortController() }, live = () => look === l; $('side').scrollTop = 0; $('sErr').hidden = true; if (/^s/.test(Speech.now || '')) Speech.stop();
  if (l.t.length > 600) { l.err = 'That is a long passage. Highlight up to about 600 characters at a time.'; drawLook(); reveal(l); return }
  Speech.warm(); const old = words.get(l.t);
  const fits = !old || l.t.length > 1 || [null, old.read].includes(Dict.reading(l.all, l.at)); if (old && !fresh && fits) { Object.assign(l, { ruby: old.ruby, read: old.read, info: old.info, en: old.en, senses: old.senses, note: old.note, parts: old.parts, look: old.look }); drawLook(); reveal(l); return }
  l.busy = true; drawLook(); reveal(l);
  const tr = (l.long = l.t.length > 14 || /[。！？、]/.test(l.t)) ? Promise.race([translate(l.t), new Promise(r => setTimeout(r, 90000, ''))]) : null, hits = q.hits?.length ? q.hits : await Dict.lookup(l.t, l.all, l.at).catch(e => { l.err = e.message; return [] });
  if (hits.length) {
    const top = hits[0]; l.look = top.head; l.senses = top.en; l.info = [top.alt ? `${top.trad ? 'Simplified' : 'Traditional'}: ${top.alt}` : '', top.cl ? `Measure word: ${top.cl}` : ''].filter(Boolean).join('. ');
    l.ruby = Dict.pairs(l.t, top.syl); l.read = top.read;
    const more = hits.slice(1).slice(0, 3); l.parts = more.map(h => [h.head, h.read, h.en.slice(0, 3).join('; ')]); 
  } else {
    const bits = await Dict.split(l.t).catch(() => []); if (!live() && !l.card) return; l.ruby = []; const seen = new Set(); l.parts = [];
    for (const b of bits) { const h = b.hits[0]; l.ruby.push(...(h ? Dict.pairs(b.t, h.syl) : [[b.t, '']])); if (h && !seen.has(h.head) && l.parts.length < 24) { seen.add(h.head); l.parts.push([h.head, h.read, h.en.slice(0, 3).join('; ')]) } }
    if (!bits.length) l.ruby = null; l.read = l.ruby ? Dict.line(l.ruby) : ''; if (l.parts.length) l.note = 'Pinyin and meanings come word by word from the dictionary, so check them against the sentence.';
  }
  if (tr) { if (live()) drawLook(); l.en = await tr || '' }
  l.busy = false; if (l.card) putCard(l); if (!live()) return; if (!hits.length && !l.parts.length && !l.en) l.err ||= 'This is not in the free dictionary. It may be a name or a new word.'; drawLook(); reveal(l); if (!l.err) keep(l);
}
// Some browsers can translate on the device for free. Elsewhere there is only the word list.
let trans;
async function translate(t) {
  if (!('Translator' in self)) return ''; const lang = { sourceLanguage: 'zh', targetLanguage: 'en' };
  try { if (!trans) { if (await Translator.availability(lang) === 'unavailable') return ''; trans = Translator.create(lang) } return await (await trans).translate(t) } catch { trans = null; return '' }
}
const keep = l => Store.setWord({ t: l.t, ruby: l.ruby ? l.ruby : null, read: l.read || '', info: l.info || '', en: l.en || l.senses?.[0] || '', senses: l.senses || [], note: l.note || '', look: l.look || '', parts: l.parts || [], from: bk?.title || '', at: Date.now() }).catch(e => note(e.message));
// On a phone the panel covers the lower half, so lift the line being read above it
function reveal(l) { if (innerWidth >= 900 || !l.rect) return; const st = $('stage'); st.style.paddingBottom = '50vh'; requestAnimationFrame(() => { if (look !== l) return; const sel = getSelection(); if (sel.rangeCount && !sel.isCollapsed) l.rect = sel.getRangeAt(0).getBoundingClientRect(); else { const m = document.querySelector('.now'); if (!m) return; l.rect = m.getBoundingClientRect() } const top = $('side').getBoundingClientRect().top; if (l.rect.bottom > top - 16) st.scrollBy({ top: l.rect.bottom - top + 40 }) }) }

// ---------- backup and offline
$('backBtn').onclick = () => { $('kMsg').textContent = ''; $('dKeep').showModal() };
const script = src => new Promise((ok, no) => { const e = el('script', { src, onload: ok, onerror: no }); document.head.append(e) }), zip = async () => { if (!self.JSZip) await script('jszip.min.js') };
const kAct = async f => { for (const b of ['kSave', 'kLoad', 'kOff']) $(b).disabled = true; try { await f() } catch (e) { $('kMsg').textContent = e?.message || 'That did not work. Try again.' } for (const b of ['kSave', 'kLoad', 'kOff']) $(b).disabled = false };
$('kSave').onclick = () => kAct(async () => { await zip(); const b = await Store.backup(p => $('kMsg').textContent = `Preparing, ${Math.round(p)}%`), d = new Date(), u = URL.createObjectURL(b); el('a', { href: u, download: `chinese-reader-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zip` }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); $('kMsg').textContent = 'Backup saved to your downloads.' });
$('kLoad').onclick = () => $('kFile').click();
$('kFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) kAct(async () => { await zip(); const n = await Store.restore(f, p => $('kMsg').textContent = `Restoring, ${Math.round(p)}%`); cache = {}; $('kMsg').textContent = `Restored ${n} book${n === 1 ? '' : 's'}.` }) };
$('kOff').onclick = () => kAct(async () => { if (!('serviceWorker' in navigator)) throw new Error('This browser cannot keep the app for offline use.'); await navigator.serviceWorker.ready; const L = [...Array(8)].map((_, i) => `dict-${i}.json.gz`).concat(['pdf.min.js', 'pdf.worker.min.js', 'cmaps.json', 'jszip.min.js', 'pdf-lib.min.js', 'ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm.gz', 'ocr-find.onnx', 'ocr-chars.json', ...[1, 2, 3, 4].flatMap(i => [`ocr-read-${i}.onnx`, `voice-${i}.onnx`])]), c = await caches.open('cr-data-1'); let i = 0; for (const f of L) { $('kMsg').textContent = `Downloading, ${Math.round(i++ / L.length * 100)}%`; if (!await c.match(f)) await c.add(f) } $('kMsg').textContent = 'Ready. The app now works without a connection.' });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });

// ---------- flash cards
// Every saved word, phrase or sentence has three cards, r(ed), y(ellow) and g(reen), with Chinese on the front, and three more with English on the front (er, ey, eg).
// Each of the six has its own place in the cycle: {i: times passed in a row, due}. The two sides are studied in separate sessions.
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, AGAIN = 2 * MIN, PASS = [3 * MIN, 5 * MIN, 10 * MIN, 30 * MIN, HOUR, DAY, 3 * DAY, 5 * DAY, 10 * DAY, 15 * DAY, 30 * DAY], COLOURS = { r: 'Red', y: 'Yellow', g: 'Green' }, SIDES = { c: ['r', 'y', 'g'], e: ['er', 'ey', 'eg'] };
const after = (c, pass) => pass ? { i: Math.min(c.i + 1, PASS.length), due: Date.now() + PASS[Math.min(c.i, PASS.length - 1)] } : { i: 0, due: Date.now() + AGAIN };
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, span = ms => ms < HOUR ? `${Math.round(ms / MIN)} min` : ms < DAY ? many(Math.round(ms / HOUR), 'hour') : many(Math.round(ms / DAY), 'day');
const until = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ms < DAY ? many(Math.ceil(ms / HOUR), 'hour') : many(Math.ceil(ms / DAY), 'day') };
let cards = new Map(), deck = null; const saving = new Map();
const deckOf = id => [...cards.values()].filter(c => c.book === id), dueOf = (id, f = faceOf(id)) => { const now = Date.now(); let n = 0; for (const c of deckOf(id)) for (const k of SIDES[f]) if (c[k].due <= now) n++; return n };
function gotCards(list) {
  const next = new Map(list.map(c => [c.id, c])); for (const [id, c] of saving) if (c) next.set(id, c); else next.delete(id);   // answers still on their way to storage
  cards = next; cardsChanged();
}
function cardsChanged() { drawStudyBtn(); if (look) drawKeep(look); if (!bk && !deck && ready) drawBooks(); if ($('dDeck').open) drawDeck(); if (deck && deck.at !== 'card') drawStudy(); else if (deck?.cur && !cards.has(deck.cur.id)) nextCard() }
// Shows the change at once, then saves it. Tries again if the connection drops.
async function change(id, c, save) {
  saving.set(id, c); if (c) cards.set(id, c); else cards.delete(id); cardsChanged();
  for (let k = 0; ; k++) try { await save(); break } catch (e) { if (k < 3) { await new Promise(r => setTimeout(r, 1500 * (k + 1))); continue } note('Your last flash card change could not be saved. ' + e.message); break }
  if (saving.get(id) === c) saving.delete(id);
}

// the button in the definition box
const cardFor = l => l.card && cards.has(l.card) ? l.card : [...cards.values()].find(c => c.book === l.book && c.src.includes(l.t) && (l.t.length > 1 || !l.read || c.read === l.read))?.id || null;
function drawKeep(l) {
  const has = !!l.en || !!l.senses?.length || !!l.parts?.length; l.card = cardFor(l); $('fcBox').hidden = !l.book || l.t.length > 600 || !has && !l.card;
  $('fcAdd').hidden = !!l.card; $('fcOn').hidden = $('fcOff').hidden = !l.card; if (!l.sure) $('fcOff').textContent = 'Remove';
}
// the same pinyin over the other script
const recast = (ruby, text) => { let at = 0; return ruby.map(x => x[0]).join('').length === text.length ? ruby.map(([a, r]) => [text.slice(at, at += a.length), r]) : [[text, '']] };
async function putCard(l) {
  await Dict.load().catch(() => { });
  const old = l.card && cards.get(l.card), s = await Dict.simplify(l.t, l.all).catch(() => l.t), tr = await Dict.traditional(l.t, l.all, l.read).catch(() => s); let ruby = l.ruby || [[l.t, '']];
  if (ruby.map(x => x[0]).join('') !== l.t) ruby = [[l.t, '']]; ruby = recast(ruby, s);
  const c = { t: s, tr, ruby, read: l.read || '', en: l.en || old?.en || '', senses: l.senses || [], parts: l.en || l.senses?.length ? [] : l.parts || [], up: Date.now() };
  if (old) { if (l.card && cards.has(l.card)) { const n = { ...cards.get(l.card), ...c }; return change(l.card, n, () => Store.patchCard(n.id, c)) } return }
  const now = Date.now(), id = Store.cardId(l.book, s + (s.length === 1 ? '|' + c.read : '')), have = cards.get(id); l.card = id;
  // the same word met in both scripts is one flash card
  if (have) { const src = [...new Set([...have.src, l.t])]; return change(id, { ...have, src }, () => Store.patchCard(id, { src })) }
  const n = { ...c, id, book: l.book, src: [...new Set([l.t, s])], at: now }; for (const k of [...SIDES.c, ...SIDES.e]) n[k] = { i: 0, due: now }; return change(id, n, () => Store.setCard(id, n));
}
$('fcAdd').onclick = async () => { const l = look; if (!l) return; $('fcAdd').disabled = true; await Promise.race([putCard(l), new Promise(r => setTimeout(r, 400))]).catch(e => note(e.message)); $('fcAdd').disabled = false; if (look === l) drawKeep(l) };
$('fcOff').onclick = () => { const l = look; if (!l?.card) return; if (!l.sure) { l.sure = true; $('fcOff').textContent = 'Remove from flash cards?'; setTimeout(() => { l.sure = false; if (look === l) drawKeep(l) }, 4000); return } l.sure = false; const id = l.card; l.card = null; dropCard(id) };
const dropCard = id => change(id, null, () => Store.delCard(id));

// studying
function drawStudyBtn() { if (!bk) return; const n = dueOf(bk.id); $('stBtn').replaceChildren('Study', ...(n ? [el('b', { textContent: n, title: many(n, 'card') + ' due' })] : [])) }
function openStudy(id) {
  const b = books.find(x => x.id === id); if (!b) return; closeLook(); Speech.stop(); deck = { book: id, items: [], last: '', kept: {} }; $('home').hidden = $('read').hidden = true; $('study').hidden = false; $('stTitle').textContent = b.title; $('stBack').textContent = bk ? '‹ Book' : '‹ Library'; newRound();
}
function closeStudy() { Speech.stop(); deck = null; $('study').hidden = true; if (bk) { $('read').hidden = false; drawStudyBtn(); if (inPage()) show(cur, true) } else { $('home').hidden = false; drawBooks() } }
// A session is every card that is due now. It is complete when each of them has been passed.
function newRound() { const now = Date.now(); deck.items = deckOf(deck.book).flatMap(c => SIDES[faceOf(deck.book)].filter(k => c[k].due <= now).map(k => ({ id: c.id, k, n: 'ryg'.indexOf(k.at(-1)) + Math.random() }))).sort((a, b) => a.n - b.n); nextCard() }
// Continuing instead of resting: the next cards, soonest due first, are brought forward, up to 30 at a time.
// Those already gone through early on this visit come last, so pressing Continue again brings different cards.
const EARLY = 30, keyOf = x => x.id + '|' + x.k;
function moreRound() { const D = deck; D.seen ||= new Map(); D.items = deckOf(D.book).flatMap(c => SIDES[faceOf(D.book)].map(k => ({ id: c.id, k, early: true, due: c[k].due }))).sort((a, b) => (D.seen.get(keyOf(a)) || 0) - (D.seen.get(keyOf(b)) || 0) || a.due - b.due).slice(0, EARLY); nextCard() }
// Same-day steps may be taken as fast as you like. Once a card waits a day or longer, passing it well before its day is practice only:
// it keeps its place and its date, because the long gap is what tests the memory. “Again” always starts it over.
const practice = c => c.i > 5 && c.due - Date.now() > PASS[Math.min(c.i, PASS.length) - 1] * .2;
function nextCard() {
  const D = deck; D.items = D.items.filter(x => cards.has(x.id)); D.flip = false; D.cur = null; const now = Date.now(), left = D.items.filter(x => !x.done), ok = left.filter(x => x.early || cards.get(x.id)[x.k].due <= now), first = ok.filter(x => x.again).concat(ok.filter(x => !x.again));
  if (first.length) { D.cur = first.find(x => x.id !== D.last) || first[0]; D.at = 'card' } else D.at = left.length ? 'wait' : 'done'; drawStudy();
}
// which side is on the front, for the whole deck: 'c'hinese or 'e'nglish. Switching sets one session aside and picks up the other.
const faceOf = id => opt.face?.[id] === 'e' ? 'e' : 'c';
function setFace(f) { const D = deck, was = D && faceOf(D.book); if (!D || was === f) return; opt.face = { ...opt.face, [D.book]: f }; saveOpt(); Speech.stop(); D.kept[was] = { items: D.items, last: D.last }; const k = D.kept[f]; if (k?.items.length) { Object.assign(D, k); nextCard() } else { D.last = ''; newRound() } }
const drawFace = () => { for (const [b, f, t] of [['fcC', 'c', 'Chinese on front'], ['fcE', 'e', 'English on front']]) { const n = dueOf(deck.book, f); $(b).replaceChildren(t, ...(n ? [el('b', { textContent: n, title: many(n, 'card') + ' due' })] : [])) } };
$('fcC').onclick = () => setFace('c'); $('fcE').onclick = () => setFace('e');
// dictionary meanings sometimes quote Chinese or pinyin, which would give the answer away
const noHints = s => s.replace(/\s*\((?:Taiwan|Beijing|also) pr\. [^()]*(?:\([^()]*\))?[^()]*\)/g, '').replace(/[\p{Script=Han}〇，·]+(?:\s*\([^()]*\))?/gu, '…').replace(/\(\s*…\s*\)/g, '').replace(/(?:…[\s,;]*){2,}/g, '… ').trim();
function english(c) { const L = [...new Set((c.en || c.senses.length ? [c.en, ...c.senses] : c.parts.map(p => p[2])).filter(Boolean).map(noHints))].filter(s => /[A-Za-z0-9]/.test(s)), sentence = !c.en && !c.senses.length; return sentence ? [el('p', { textContent: L.map(s => s.split('; ')[0]).join(' / ') })] : L.length > 1 && !(c.en && L.length === 1) ? [c.en ? el('p', { textContent: L[0] }) : null, el('ol', {}, ...L.slice(c.en ? 1 : 0).map(s => el('li', { textContent: s })))].filter(Boolean) : L.map(s => el('p', { textContent: s })) }
const size4 = t => t.length <= 4 ? 64 : t.length <= 8 ? 48 : t.length <= 16 ? 36 : t.length <= 40 ? 28 : 22;
function meaning(c) { const L = []; if (c.en && c.en !== c.senses[0]) L.push(el('p', { textContent: c.en })); if (c.senses.length) L.push(c.senses.length > 1 ? el('ol', {}, ...c.senses.map(s => el('li', { textContent: s }))) : el('p', { textContent: c.senses[0] })); for (const p of c.en || c.senses.length ? [] : c.parts) L.push(el('p', { className: 'pt' }, el('b', { lang: 'zh-CN', textContent: p[0] }), el('i', { textContent: p[1] }), ' ' + p[2])); return L }
function drawStudy() {
  const D = deck, box = $('stBox'), n = D.items.length, done = D.items.filter(x => x.done).length; $('stBar').hidden = !n; $('stBar').firstChild.style.width = (n ? done / n * 100 : 0) + '%'; $('stCount').textContent = n ? `${done} of ${n} passed` : ''; $('stCards').hidden = $('stFace').hidden = !deckOf(D.book).length; const E = faceOf(D.book) === 'e'; $('fcC').ariaPressed = !E; $('fcE').ariaPressed = E; drawFace();
  if (D.at === 'card') {
    const { id, k } = D.cur, c = cards.get(id), now = c[k], f = el('div', { className: 'fc ' + k.at(-1) + (D.flip ? ' back' : '') }); f.style.setProperty('--cs', size4(c.t) + 'px'); f.setAttribute('aria-label', COLOURS[k.at(-1)] + ' card');
    if (!D.flip) { const b = el('button', { className: 'face', onclick: flip }, E ? el('span', { className: 'mean' }, ...english(c)) : el('span', { className: 'ch', lang: 'zh-CN', textContent: c.t }), el('small', { textContent: 'Tap to see the answer' })); f.append(b); box.replaceChildren(f); b.focus({ preventScroll: true }); return }
    const sayIt = (slow, k) => async () => { const e = await Speech.say(c.t, slow, k, c.ruby); if (e) note(e) }, b1 = el('button', { className: 'hear', ariaLabel: 'Listen', ariaPressed: false, innerHTML: SPK, onclick: sayIt(false, 'fc') }), b2 = el('button', { className: 'hear', ariaPressed: false, textContent: 'Slowly', onclick: sayIt(true, 'fs') }), listen = el('div', { className: 'lis' }, b1, b2); b1.dataset.k = 'fc'; b2.dataset.k = 'fs';
    f.append(el('div', { className: 'face' }, el('div', { className: 'ch', lang: E ? 'zh-TW' : 'zh-CN' }, ...rubyNodes(E ? recast(c.ruby, c.tr || c.t) : c.ruby)), listen, E ? el('i', { className: 'end' }) : el('div', { className: 'mean' }, ...meaning(c))),
      el('div', { className: 'ans' }, el('button', { id: 'stNo', className: 'no', onclick: () => answer(false) }, 'Again', el('small', { textContent: span(AGAIN) })), el('button', { id: 'stYes', className: 'yes', onclick: () => answer(true) }, 'Passed', el('small', { textContent: practice(now) ? `practice, still due in ${until(now.due - Date.now())}` : span(PASS[Math.min(now.i, PASS.length - 1)]) }))));
    box.replaceChildren(f); return;
  }
  const all = deckOf(D.book), msg = (h, p, ...b) => box.replaceChildren(el('div', { className: 'smsg' }, el('h2', { textContent: h }), el('p', { textContent: p }), ...b));
  if (!all.length) return msg('No flash cards here yet', 'Look up a word, phrase or sentence in this text, then press "Make flash card" in the definition box. Each one gives you three cards, red, yellow and green, for each side you study.');
  if (D.at === 'wait') { const w = D.items.filter(x => !x.done); return msg(`You're all caught up for now`, `Only ${many(w.length, 'card')} you marked "Again" ${w.length === 1 ? 'is' : 'are'} left. ${w.length === 1 ? 'It comes' : 'They come'} back when the clock reaches zero. Would you like to rest, or continue now?`, el('p', { className: 'clock' }), el('div', { className: 'two' }, el('button', { id: 'stRest', textContent: 'Rest', onclick: closeStudy }), el('button', { className: 'go', id: 'stNow', textContent: 'Continue now', onclick: () => { for (const x of w) x.early = true; nextCard() } }))), tick() }
  const due = dueOf(D.book); msg(`You're all caught up!`, `${n ? `You passed ${n === 1 ? 'the card' : `all ${n} cards`}. ` : ''}Would you like to rest, or continue studying?`, el('p', { className: 'clock' }), el('div', { className: 'two' }, el('button', { id: 'stRest', textContent: 'Rest', onclick: closeStudy }), el('button', { className: 'go', id: 'stMore', onclick: () => dueOf(deck.book) ? newRound() : moreRound() })), el('p', { className: 'soft', id: 'stWhy', textContent: 'Continuing brings your next cards forward. A card that is waiting a day or longer is then for practice: "Passed" keeps its date, and "Again" starts it over.' })); tick();
}
function flip() { if (deck?.at !== 'card' || deck.flip) return; deck.flip = true; drawStudy(); $('stBox').scrollTop = 0 }
function answer(pass) {
  const { cur: x } = deck, c = cards.get(x.id); if (!deck.flip || !c) return; Speech.stop(); const keep = pass && practice(c[x.k]), v = after(c[x.k], pass), up = Date.now(); if (x.early) (deck.seen ||= new Map()).set(keyOf(x), (deck.seen.get(keyOf(x)) || 0) + 1); if (pass) x.done = true; else { x.again = true; x.early = false } deck.last = x.id; deck.flip = false; deck.at = 'moving';
  if (!keep) change(x.id, { ...c, [x.k]: v, up }, () => Store.patchCard(x.id, { [x.k]: v, up })); nextCard();
}
// clocks: the pause before an “Again” card, and the next review once a session is over
function tick() {
  if (!deck || deck.at === 'card') return; const el1 = $('stBox').querySelector('.clock'); if (!el1) return; const now = Date.now(); drawFace();
  if (deck.at === 'wait') { const t = Math.min(...deck.items.filter(x => !x.done).map(x => cards.get(x.id)?.[x.k].due ?? now)); if (t <= now) return nextCard(); el1.textContent = until(t - now); return }
  const n = dueOf(deck.book), t = Math.min(...deckOf(deck.book).flatMap(c => SIDES[faceOf(deck.book)].map(k => c[k].due))); el1.textContent = n ? '' : until(t - now); el1.className = 'clock' + (n ? '' : ' nx'); $('stMore').textContent = n ? `Study ${many(n, 'card')} now` : 'Continue studying'; $('stWhy').hidden = !!n;
}
setInterval(tick, 1000); setInterval(() => { drawStudyBtn(); if (!bk && !deck && ready && cards.size && !$('home').hidden && !document.querySelector('dialog[open]')) for (const b of document.querySelectorAll('[data-deck]')) b.textContent = deckLabel(b.dataset.deck) }, 15000);
$('stBtn').onclick = () => openStudy(bk.id); $('stBack').onclick = closeStudy;
addEventListener('keydown', e => { if (!deck || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'Escape') closeStudy(); else if (deck.at !== 'card') return; else if (e.key === ' ' && !e.target.closest?.('button')) flip(); else if (e.key === ' ' && deck.flip) return; else if (deck.flip && e.key === '1') answer(false); else if (deck.flip && e.key === '2') answer(true); else return; e.preventDefault() });

// the list of cards in one book
const deckLabel = id => { const n = dueOf(id); return n ? `Study ${many(n, 'card')}` : 'Study' };
$('stCards').onclick = () => { drawDeck(); $('dDeck').showModal() };
function drawDeck() {
  const L = deckOf(deck?.book).sort((a, b) => b.at - a.at), now = Date.now(); $('dkHead').textContent = `${L.length} saved. Each colour shows when that card is next due.`;
  $('dkList').replaceChildren(...L.map(c => el('div', { className: 'dk' }, el('div', {}, el('b', { lang: 'zh-CN', textContent: c.t }), el('p', { className: 'soft', textContent: c.read }), el('p', { textContent: c.en || c.senses.slice(0, 2).join('; ') || c.parts.slice(0, 3).map(p => p[2]).join('; ') }), ...[['c', 'Chinese on front'], ['e', 'English on front']].map(([f, t]) => el('p', { className: 'dots' }, el('small', { textContent: t }), ...SIDES[f].map(k => el('span', { className: k.at(-1), title: COLOURS[k.at(-1)], textContent: c[k].due <= now ? 'now' : until(c[k].due - now) }))))),
    el('button', { className: 'bare', textContent: 'Remove', onclick: e => { const b = e.currentTarget; if (b.textContent === 'Remove') b.textContent = 'Sure?'; else dropCard(c.id) } }))));
  if (!L.length) $('dDeck').close();
}

// ---------- start
$('pt').value = ls.get('draft', '');
(async () => {
  try {
    Dict.load().catch(() => { }); await Store.init();
    await Store.watch(list => { books = list; ready = true; if (deck) { } else if (bk) bk = list.find(b => b.id === bk.id) || bk; else drawBooks() }, list => {
      const before = words; words = new Map(list.map(w => [w.t, w])); if (!$('words').hidden) drawWords();
      if (bk && !inPage() && !ocr && unit && opt.furi && list.some(w => w.t.length <= 12 && w.ruby && !before.get(w.t)?.ruby && unit.p.some(p => p.includes(w.t)))) { const y = $('stage').scrollTop; drawText(); $('stage').scrollTop = y }
    });
    await Store.watchCards(gotCards);
  } catch (e) { $('loading').textContent = e.message }
})();
}
