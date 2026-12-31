// Turns the pinyin of a passage into the sounds the voice is told to make, with the usual tone changes.
const Phones = (() => {
  const INI = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])(?=.)/, VOW = { ā: 'a1', á: 'a2', ǎ: 'a3', à: 'a4', ē: 'e1', é: 'e2', ě: 'e3', è: 'e4', ī: 'i1', í: 'i2', ǐ: 'i3', ì: 'i4', ō: 'o1', ó: 'o2', ǒ: 'o3', ò: 'o4', ū: 'u1', ú: 'u2', ǔ: 'u3', ù: 'u4', ǖ: 'v1', ǘ: 'v2', ǚ: 'v3', ǜ: 'v4' };
  const FIN = new Set('a o e ai ei ao ou an en ang eng ong i ia ie iao iu ian in iang ing iong u ua uo uai ui uan un uang ueng v ve van vn er ue'.split(' '));
  // xué -> {i: 'x', f: 'ue', t: 2}
  function syl(p) {
    let t = 5, s = p.toLowerCase().normalize('NFC').replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, c => { t = +VOW[c][1]; return VOW[c][0] }).replace(/ü/g, 'v').replace(/ê/g, 'e');
    if (/[\u0300\u0301\u0304\u030c]/.test(s.normalize('NFD'))) { s = s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, c => { t = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 }[c]; return '' }) }
    if (s === 'r') return { i: 'Ø', f: 'er', t: 5 }; if (/^h?ng?$|^h?m$/.test(s)) return { i: 'Ø', f: 'en', t };
    const m = s.match(INI), i = m ? m[1] : 'Ø', f = m ? s.slice(m[1].length) : s; return FIN.has(f) ? { i, f, t } : null;
  }
  const LET = { A: 'ēi', B: 'bì', C: 'xī', D: 'dì', E: 'yì', F: 'ái fu', G: 'jì', H: 'éi chi', I: 'ài', J: 'zhèi', K: 'kèi', L: 'ái lou', M: 'ái mu', N: 'ēn', O: 'ōu', P: 'pī', Q: 'kiū', R: 'à', S: 'ái si', T: 'tī', U: 'yōu', V: 'wēi', W: 'dá bu liu', X: 'ái ke si', Y: 'wāi', Z: 'zèi' }, NUM = ['líng', 'yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];
  function count(n) {
    if (n < 10) return [NUM[n]]; const out = []; let zero = false;
    for (const [v, w] of [[1e8, 'yì'], [1e4, 'wàn'], [1000, 'qiān'], [100, 'bǎi'], [10, 'shí']]) { const k = Math.floor(n / v); if (k) { if (zero) out.push('líng'); zero = false; if (!(v === 10 && k === 1 && !out.length)) out.push(...count(k)); out.push(w); n %= v } else if (out.length && n) zero = true }
    if (n) { if (zero) out.push('líng'); out.push(NUM[n]) } return out;
  }
  function plain(a, next) {   // numbers and Latin letters inside Chinese text
    const out = []; for (const m of a.normalize('NFKC').match(/\d+|[A-Za-z]+|[.%]/g) || []) {
      if (/\d/.test(m)) out.push(...(m.length > 8 || m.length === 4 && /^年/.test(next) || m[0] === '0' && m.length > 1 ? [...m].map(d => NUM[d]) : count(+m)));
      else if (m === '.') out.push('diǎn'); else if (m === '%') out.push('bǎi', 'fēn'); else if (m.length < 7) out.push(...[...m.toUpperCase()].flatMap(c => LET[c].split(' ')));
    } return out;
  }
  // ruby: [[characters, pinyin]], starts: where words begin. Gives phrases, each a list of words, each a list of syllables.
  function words(ruby, starts) {
    const S = new Set(starts || []), out = [[]]; let at = 0, w = null; const all = ruby.map(x => x[0]).join('');
    for (const [a, r] of ruby) {
      const ps = r ? r.match(/[^\s’'-]+/g) || [] : /[A-Za-z0-9]/.test(a) ? plain(a, all.slice(at + a.length)) : [], L = ps.map(syl).filter(Boolean);
      if (L.length) { if (!w || !starts || S.has(at)) out.at(-1).push(w = []); L.forEach((x, k) => w.push({ ...x, c: L.length === [...a].length ? [...a][k] : a })) }
      else { const p = a.match(/[。！？!?；;…，,、：:—\n]/)?.[0]; if (p) { w = null; if (out.at(-1).length) { out.at(-1).end = { '!': '！', '?': '？', ';': '；', ',': '，', ':': '：', '\n': '。' }[p] || p; out.push([]) } } else if (/\s/.test(a)) w = null }
      at += a.length;
    }
    if (!out.at(-1).length) out.pop(); return out;
  }
  function tones(phrase, slow) {
    const L = phrase.flatMap((w, i) => w.map((s, k) => Object.assign(s, { w: i, last: k === w.length - 1, solo: w.length === 1 })));
    L.forEach((s, i) => {
      const n = L[i + 1], p = L[i - 1]; if (!n) return;
      if (s.c === '不' && s.t === 4 && n.t === 4) s.t = 2;
      if (s.c === '一' && s.t === 1 && !/[第十百零〇二三四五六七八九初]/.test(p?.c || '') && !/[月号號日楼樓、一二三四五六七八九十]/.test(n.c)) s.t = n.t === 4 || /[个個]/.test(n.c) ? 2 : 4;
    });
    // two third tones together: the first one rises. Said slowly, each word keeps its own tones.
    for (let i = L.length - 2; i >= 0; i--) if (L[i].t === 3 && L[i + 1].t === 3 && (!L[i].last || !slow && (L[i].solo || L[i + 1].solo))) L[i].t = 2;
    return phrase;
  }
  // The list of sounds for a phrase, and the index where each word ends
  // (small words such as 的, 了 and 里 lean on the word before them, and a number leans on its measure word)
  const LEAN = /^[的地得了着著过過吗嗎呢吧啊呀嘛么们們里裡上下中儿兒个個]$/;
  function sounds(phrase, slow) { const ids = [], ends = []; tones(phrase, slow).forEach((w, i, all) => { for (const s of w) ids.push(s.i, s.f, String(s.t), '_'); const n = all[i + 1]; if (!n || !(n.length === 1 && LEAN.test(n[0].c) || w.length === 1 && /^[一两兩三四五六七八九十几幾这這那每不很太也都就]$/.test(w[0].c))) ends.push(ids.length) }); return { ids, ends, end: phrase.end || '。' } }
  return { syl, words, sounds };
})();
// Says Chinese aloud. The app's own natural voice comes first; the voices already on the device are there as a choice and as a fallback (Mandarin only, never Cantonese).
const Speech = (() => {
  const S = window.speechSynthesis; let voices = [], run = 0, now = null, onState = () => { }, other = null, pick = 'xy';
  const tag = v => v.lang.replace(/_/g, '-').toLowerCase();
  const mandarin = v => /^(zh|cmn)/.test(tag(v)) && !/hk|yue|cantonese|粤|粵|mo$/.test(tag(v) + v.name.toLowerCase());
  // clearer voices first; the novelty voices on Apple devices last
  const rank = v => (/natural|neural|premium|enhanced|online/i.test(v.name) ? 40 : 0) + (/google|siri|yu-?shu|tingting|ting-ting|meijia/i.test(v.name) ? 20 : 0) - (/^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)/i.test(v.name) ? 50 : 0) + (/cn|hans/.test(tag(v)) ? 10 : 0);
  let seen = () => { };
  const list = () => { const all = S?.getVoices() || []; voices = all.filter(mandarin).sort((a, b) => rank(b) - rank(a)); seen(); return all.length };
  if (S) { list(); S.addEventListener?.('voiceschanged', list) }
  const HELP = 'This device has no Mandarin voice yet. Add one in its settings, under text-to-speech or spoken content, then reload this page. On a computer, Chrome and Edge usually have one built in.';
  // long passages are said a sentence at a time, because some browsers stop after about 15 seconds
  const pieces = t => (t.match(/[^。！？!?；;\n]+[。！？!?；;”’」』）]*|[。！？!?；;]+/g) || [t]).flatMap(s => s.length <= 90 ? [s] : s.match(/[^，,、：:]{1,90}[，,、：:]?/g) || [s]).filter(s => /[\p{L}\p{N}]/u.test(s));
  const set = k => { now = k; onState(k) };
  function stop() { run++; hush(); S?.cancel(); other?.stop().catch(() => { }); set(null) }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // ---- the app's own voice, made on this device in the background
  let W, ctx, job = null, id = 0, src = [], trouble = ''; const kept = new Map();
  const PACE = [{ pace: 1.3, gap: 0, rest: .28 }, { pace: 1.9, solo: 2.2, gap: .12, rest: .5 }];
  function worker() {
    if (W) return W; W = new Worker('voice-worker.js');
    W.onmessage = ({ data: d }) => { if (d.load !== undefined) { if (job && !d.ready) onState(now, d.load); else if (job) onState(now); return } if (!job || d.id !== job.id) return; if (d.err) return job.fail(d.err); job.add(d.pcm, d.last) };
    W.onerror = e => { e.preventDefault?.(); W?.terminate(); W = null; job?.fail('worker') }; return W;
  }
  const warm = () => { if (pick === 'xy' && !trouble) try { worker().postMessage({ warm: 1 }) } catch { } };
  // must run straight from the tap, or the browser keeps the sound off
  function open() { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume().catch(() => { }) } catch { ctx = null } }
  const HANZI = /\p{Script=Han}/u;
  async function plan(text, slow, ruby) {
    // the pinyin on the screen is what gets said; without it, the dictionary's
    const good = ruby && ruby.map(x => x[0]).join('') === text && ruby.every(([a, r]) => !HANZI.test(a) || [...a].length === 1 && r && Phones.syl(r));
    if (!good) ruby = (await Dict.split(text)).flatMap(b => b.hits[0] ? Dict.pairs(b.t, b.hits[0].syl) : [...b.t].map(c => [c, ''])); else await Dict.load().catch(() => { });
    return Phones.words(ruby, Dict.segments(text)).map(p => Phones.sounds(p, slow)).filter(p => p.ids.length);
  }
  function natural(text, slow, ruby, me) {
    const P = PACE[slow ? 1 : 0], tag = [text, slow ? 1 : 0, ruby?.map(x => x[1]).join(' ')].join('|');
    return new Promise(async (ok, no) => {
      const all = []; let at = 0, ended = false; const live = () => me === run;
      const play = pcm => { const b = ctx.createBuffer(1, pcm.length, 22050); b.copyToChannel(pcm, 0); const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); at = Math.max(ctx.currentTime + .04, at); s.start(at); at += b.duration + P.rest; src.push(s); return s };
      const J = job = { id: ++id, fail: e => { if (job === J) job = null; no(new Error(e)) }, done: () => ok(), add(pcm, last) { if (!live()) return ok(); all.push(pcm); const s = play(pcm); if (last) { ended = true; kept.set(tag, all); if (kept.size > 24) kept.delete(kept.keys().next().value); s.onended = () => { if (job === J) job = null; ok() } } } };
      try {
        if (ctx.state !== 'running') await Promise.race([ctx.resume(), wait(1500)]); if (!live()) return ok(); if (ctx.state !== 'running') return J.fail('sound');
        const old = kept.get(tag); if (old) return old.forEach((p, i) => J.add(p, i === old.length - 1));
        const phrases = await plan(text, slow, ruby); if (!live()) return ok(); if (!phrases.length) return J.fail('nothing'); worker().postMessage({ id: J.id, phrases, pace: P.solo && phrases.length === 1 && phrases[0].ids.length <= 16 ? P.solo : P.pace, gap: P.gap });
      } catch (e) { J.fail(e?.message || 'error') }
    });
  }
  function hush() { W?.postMessage({ stop: 1 }); const J = job; job = null; for (const s of src) { s.onended = null; try { s.stop() } catch { } } src = []; J?.done() }
  // key: which button is speaking. Resolves with a message if nothing could be heard.
  async function say(text, slow, key, ruby) {
    if (now === key) { stop(); return '' } stop(); const me = run; set(key);
    if (pick === 'xy' && !trouble) {
      open(); try { if (!ctx) throw new Error('sound'); await natural(text, slow, ruby, me); if (me === run) set(null); return '' }
      catch (e) { if (me !== run) return ''; hush(); if (e.message === 'nothing') { set(null); return 'There is no Chinese here to read aloud.' } if (e.message === 'sound') { set(null); return 'The sound did not start. Tap Listen once more.' } trouble = e.message; setTimeout(() => trouble = '', 60000); console.warn('voice', e.message); const x = await device(text, slow, me); return x ? (x === HELP ? 'The natural voice could not load. Check your connection and try again in a minute.' : x) : (me === run ? 'The natural voice could not load just now, so that was the voice built into your device. Check your connection and try again in a minute.' : '') }
    }
    const x = await device(text, slow, me); return x === HELP && pick === 'xy' ? 'The natural voice could not load. Check your connection and try again in a minute.' : x;
  }
  async function device(text, slow, me) {
    if (S && !voices.length) { list(); for (let i = 0; i < 6 && !voices.length && !S.getVoices().length; i++) { await wait(150); list() } if (me !== run) return '' }
    const known = (S?.getVoices() || []).length;
    if (!S || known && !voices.length) { const e = await claude(text, slow, me); if (me === run) set(null); return e }
    const v = voices.find(x => x.voiceURI === pick) || voices[0];
    for (const t of pieces(text)) {
      const err = await new Promise(ok => {
        const u = new SpeechSynthesisUtterance(t); u.lang = v ? v.lang.replace(/_/g, '-') : 'zh-CN'; if (v) u.voice = v; u.rate = slow ? .5 : .85; say.keep = u;
        let heard = false; const quiet = setTimeout(() => { if (!heard) ok('silent') }, 7000);
        const done = x => { clearTimeout(quiet); ok(x) }; u.onstart = () => heard = true; u.onend = () => done(''); u.onerror = e => done(e.error || 'error'); S.speak(u);
      });
      if (me !== run) return ''; if (err) { stop(); return /language|voice/.test(err) || !v ? HELP : 'The voice did not start. Check that the sound is on, then try again.' }
    }
    set(null); return '';
  }
  // In Claude, where the browser has no Mandarin voice, a Claude voice can read instead if it knows Chinese
  async function claude(text, slow, me) {
    try {
      const t = other ||= await window.claude?.use?.('tts'); if (!t || me !== run) return me === run ? HELP : '';
      const L = await t.languages?.().catch(() => null); if (!L?.some(x => /^(zh|cmn)/i.test(x))) return HELP;
      if (me !== run) return ''; await t.speak(text.slice(0, 2000), { language: 'zh', rate: slow ? .7 : 1 }); return '';
    } catch (e) { return e?.code === 'stopped' ? '' : e?.code === 'rate_limited' ? 'That is a lot of listening at once. Wait a moment, then try again.' : e?.code === 'not_granted' ? 'Reading aloud is turned off for this app.' : HELP }
  }
  return { say, stop, warm, get voices() { return voices }, get now() { return now }, set pick(v) { pick = v }, onState(f) { onState = f }, onVoices(f) { seen = f; f() } };
})();
