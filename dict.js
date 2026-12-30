// Dictionary: CC-CEDICT, with word counts used to cut sentences into words, and rules for characters that have several readings.
const Dict = (() => {
  const N = 8, HAN = /\p{Script=Han}/u, W = /[\p{Script=Han}〇A-Za-z0-9Ａ-Ｚａ-ｚ０-９]/u, AZ = /[A-Za-z0-9Ａ-Ｚａ-ｚ０-９.%'’-]/;
  // simplified or traditional spelling -> [rows, count, is it the traditional spelling]
  const words = new Map(), TOTAL = 6e7; let MAX = 1, loaded = false, going;
  const file = async i => { const r = await fetch(`dict-${i}.json.gz`); if (!r.ok) throw new Error('dictionary'); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); return h[0] === 31 && h[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).json() : new Response(b).json() };
  const load = () => going ||= (async () => {
    const all = await Promise.all(Array.from({ length: N }, (_, i) => file(i)));
    for (const part of all) for (let [w, n, rows] of part) {
      // a rarer place name should not swallow two everyday words, as in 花|都|开了
      if (w.length === 2 && rows.every(r => r[3] & 1)) n = n / 20;
      const s = words.get(w); if (s) { s.n = Math.max(s.n, n); s.rows.unshift(...rows.map(r => ({ r, alt: r[0], trad: false }))) } else words.set(w, { n, rows: rows.map(r => ({ r, alt: r[0], trad: false })) });
      for (const r of rows) if (r[0]) { const t = words.get(r[0]), x = { r, alt: w, trad: true }; if (t) { t.n = Math.max(t.n, n); t.rows.push(x) } else words.set(r[0], { n, rows: [x] }) }
      if (w.length > MAX && w.length <= 16) MAX = w.length;
    }
    loaded = true;
  })().catch(e => { going = null; words.clear(); throw new Error('The dictionary could not be loaded. Check your connection and try again.') });

  const unpack = (s, x) => ({ head: s, alt: x.alt || '', trad: x.trad, syl: x.r[1].split(' '), read: word(x.r[1].split(' ').filter(p => /\p{L}/u.test(p))), en: x.r[2], rank: x.r[3] || 0, cl: x.r[4] || '' });
  // xué + xí -> xuéxí, with an apostrophe where syllables would run together
  const word = syl => syl.map((x, i) => i && /^\p{Lu}/u.test(x) && !/^\p{Lu}+$/u.test(syl[i - 1]) ? ' ' + x : i && /^[aeoāáǎàēéěèōóǒò]/i.test(x) ? '’' + x : x).join('');

  // The likeliest way to cut a text into words
  let last = ['', null];
  function cut(text) {
    if (last[0] === text && last[1]) return last[1];
    const n = text.length, best = new Float64Array(n + 1), to = new Int32Array(n + 1), LT = Math.log(TOTAL);
    for (let i = n - 1; i >= 0; i--) {
      let e = i + 1; if (AZ.test(text[i]) && W.test(text[i])) { while (e < n && AZ.test(text[e])) e++; while (e > i + 1 && !W.test(text[e - 1])) e-- }
      else if (/[\uD800-\uDBFF]/.test(text[i]) && e < n) e++;
      best[i] = best[e] + Math.log(Math.max(1, words.get(text.slice(i, e))?.n || 0)) - LT; to[i] = e;
      if (W.test(text[i])) for (let k = Math.min(n, i + MAX); k > i + 1; k--) { const d = words.get(text.slice(i, k)); if (!d) continue; const v = best[k] + Math.log(Math.max(2, d.n)) - LT; if (v > best[i]) { best[i] = v; to[i] = k } }
    }
    const out = []; for (let i = 0; i < n; i = to[i]) out.push([i, to[i]]);
    last = [text, out]; return out;
  }
  const segments = t => loaded ? cut(t).map(x => x[0]).concat(t.length) : null;

  // Characters whose reading depends on their neighbours. p, n: the words before and after.
  const NUM = /^(?:[〇零一二两兩三四五六七八九十百千万萬亿億几幾\d]+|第[\p{Script=Han}\d]+|这|這|那|哪|每|几|幾|各|数|數|多|整)$/u;
  const RULES = {
    得: (p, n) => /^(?:我|你|您|他|她|它|咱|谁|誰|我们|我們|你们|你們|他们|他們|她们|她們|咱们|咱們|大家|就|又|还|還|也|总|總|都|必|非|可|只|真|准|準|至少|起码|起碼|所以|那|明天|今天|现在|現在|以后|以後|)$/.test(p) && HAN.test(n) ? 'děi' : 'de',
    地: (p, n) => p.length > 1 && HAN.test(n) && !/[这這那的个個块塊片当當本此各原土天某在]$/.test(p) || /^(.)\1$/u.test(p) ? 'de' : 'dì',
    了: p => /[^\s][不得]$/.test(p) || p === '不' ? 'liǎo' : 'le',
    还: (p, n) => /^(?:书|書|钱|錢|给|給|款|债|債|清|回|本|了|贷款|貸款|我钱|完)$/.test(n) || /^(?:没|沒|未|归|歸|偿|償|要|没有|沒有|已)$/.test(p) && !HAN.test(n) ? 'huán' : 'hái',
    长: (p, n) => /^(?:得|大|出|高|满|滿|了|成|着|著|在|到|过|過|胖|出来|出來|这么|這麼|那么|那麼)$/.test(n) || /(?:院|校|局|部|处|處|科|市|县|縣|镇|鎮|村|组|組|队|隊|班|社|会|會|省|行|厂|廠|店|团|團|年)$/.test(p) ? 'zhǎng' : 'cháng',
    只: (p, n) => NUM.test(p) || /[一二两兩三四五六七八九十百千]$/.test(p) ? 'zhī' : 'zhǐ',
    种: (p, n) => /^(?:树|樹|花|菜|地|田|草|了|着|著|过|過|下|在|出|瓜|豆|粮食|水稻|庄稼)$/.test(n) && !NUM.test(p) ? 'zhòng' : 'zhǒng',
    行: p => /(?:[一二两兩三四五六七八九十\d]|第.+|几|幾|每)$/.test(p) ? 'háng' : 'xíng',
    为: p => /(?:成|称|稱|认|認|作|分|视|視|变|變|以|改|命名|定|选|選|譯|译|列|评|評|设|設|任|最|更|较|較|颇|頗|极|極|尤|实|實|皆|均)$/.test(p) ? 'wéi' : 'wèi',
    倒: (p, n) => /^(?:了|在|下|闭|閉|塌)$/.test(n) || /(?:摔|推|跌|晕|暈|打|病|滑)$/.test(p) ? 'dǎo' : 'dào',
    觉: p => /睡/.test(p) || /[一个個]$/.test(p) ? 'jiào' : 'jué',
    教: (p, n) => 'jiāo', 间: (p) => 'jiān', 数: (p, n) => /^(?:一|数|數|了|到|着|著|不|不清)$/.test(n) ? 'shǔ' : 'shù',
    重: (p, n) => /^(?:新|写|寫|做|来|來|读|讀|看|建|返|回)$/.test(n) ? 'chóng' : 'zhòng',
    干: (p, n) => /^(?:了|什么|什麼|吗|嗎|嘛|活|过|過|得|完|这|這|的|不)$/.test(n) || /^(?:能|要|会|會|想|敢|不|去|在|怎么|怎麼|实|實)$/.test(p) ? 'gàn' : 'gān',
    着: (p, n) => /^(?:睡|找|够|夠|见|見|点|點|碰)$/.test(p) && /^(?:了|)$/.test(n) || /[^\s](?:不|得)$/.test(p) ? 'zháo' : 'zhe',
    发: () => 'fā', 当: (p, n) => /^(?:作|成|真|回事)$/.test(n) ? 'dàng' : 'dāng', 相: (p) => 'xiāng', 少: () => 'shǎo', 中: (p, n) => /^(?:奖|獎|毒|弹|彈|了|计|計|枪|槍)$/.test(n) || /^(?:打|猜|击|擊|射|看|选|選|说|說)$/.test(p) ? 'zhòng' : 'zhōng',
  };
  for (const [a, b] of ['还還', '长長', '只隻', '种種', '为為', '觉覺', '间間', '数數', '干幹', '着著', '发發', '当當']) RULES[b] = RULES[a];

  function hitsFor(s, p, n) {
    const d = words.get(s); if (!d) return [];
    let L = d.rows.map(x => unpack(s, x));
    if (p !== undefined && RULES[s] && !(s === '隻' || s === '幹' || s === '發')) { const r = RULES[s](p, n); L = [...L.filter(h => h.read === r), ...L.filter(h => h.read !== r)] }
    const seen = new Set(); return L.filter(h => { const k = h.read + h.en[0]; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 6);
  }
  const norm = s => s.normalize('NFKC').trim();
  // Entries for exactly this text. With the passage it came from, the reading that fits comes first.
  async function lookup(s, all, at) {
    await load(); s = s.trim(); if (!s || s.length > 24) return [];
    let p, n; if (all !== undefined) { const c = cut(all), i = c.findIndex(x => x[0] <= at && at < x[1]); if (i >= 0) { p = i ? all.slice(...c[i - 1]) : ''; const j = c.findIndex(x => x[0] >= at + s.length); n = j >= 0 ? all.slice(...c[j]) : ''; if (!W.test(p)) p = ''; if (!W.test(n)) n = '' } }
    const h = hitsFor(s, p, n); return h.length ? h : hitsFor(norm(s), p, n);
  }
  // How a character with several readings is read at this place, or null if there is no question about it
  function reading(all, at) {
    if (!loaded || !RULES[all[at]]) return null; const c = cut(all), i = c.findIndex(x => x[0] === at); if (i < 0 || c[i][1] !== at + 1) return null;
    const w = j => c[j] && W.test(all[c[j][0]]) ? all.slice(...c[j]) : ''; return hitsFor(all[at], w(i - 1), w(i + 1))[0]?.read || null;
  }
  // The word around a tapped character
  async function wordAt(text, at) {
    if (!W.test(text[at] || '') && !/[\uD800-\uDFFF]/.test(text[at] || '')) return null;
    await load(); const m = cut(text).find(x => x[0] <= at && at < x[1]);
    return { s: m[0], e: m[1], hits: await lookup(text.slice(...m), text, m[0]) };
  }
  // A sentence cut into dictionary words
  async function split(text) {
    await load(); const c = cut(text), at = i => c[i] && W.test(text[c[i][0]]) ? text.slice(...c[i]) : '';
    return c.map((m, i) => { const t = text.slice(...m); return { t, hits: W.test(t[0]) ? hitsFor(t, at(i - 1), at(i + 1)) : [] } });
  }

  // The same text in simplified characters. ctx: the passage around it, which shows whether it is a traditional text.
  async function simplify(text, ctx) {
    await load(); const all = w => { const d = words.get(w); return !!d && d.rows.every(x => x.trad) }, trad = [text, ctx || ''].some(t => cut(t).some(m => all(t.slice(...m))));
    if (!trad) return text;
    return cut(text).map(m => { const w = text.slice(...m), d = words.get(w), r = RULES[w] && hitsFor(w, '', '')[0], x = d && (r?.trad ? r : d.rows.find(x => x.trad)); if (x && x.alt.length === w.length) return x.alt; return [...w].map(c => all(c) ? words.get(c).rows[0].alt : c).join('') }).join('');
  }
  // The same text in traditional characters. One simplified character can stand for several, so the word and its reading decide.
  const TRAD = new Set('隻後於裡餘雲鬆準鐘谷歷錄醜蘇證歲期願欲球考照局旗逼豆麻閒擬藥那裡哪裡颱風淒涼褲子彷彿併入膠捲雇傭'.match(/那裡|哪裡|颱風|淒涼|褲子|彷彿|併入|膠捲|雇傭|./gu));
  async function traditional(text, ctx, read) {
    await load(); const all = w => { const d = words.get(w); return !!d && d.rows.every(x => x.trad) }; if ([text, ctx || ''].some(t => cut(t).some(m => all(t.slice(...m))))) return text;
    const bits = await split(text);
    return bits.map(({ t, hits }) => {
      if (!hits.length) return t; const want = bits.length === 1 && read ? read.toLowerCase() : hits[0].read.toLowerCase(), L = hits.filter(h => h.read.toLowerCase() === want), F = (L.length ? L : hits).map(h => h.trad ? t : h.alt || t), f = F.find(x => TRAD.has(x)) || F[0];
      return f.length === t.length ? f : t;
    }).join('');
  }
  // 学习 + [xué, xí] -> [["学","xué"],["习","xí"]]
  function pairs(surface, syl) {
    const cs = [...surface], han = cs.filter(c => /[\p{L}\p{N}〇]/u.test(c)), ss = syl.filter(x => /[\p{L}\p{N}]/u.test(x));
    if (han.length !== ss.length) return cs.length === 1 || !ss.length ? [[surface, ss.join(' ')]] : [[surface, word(ss)]];
    let i = 0; const out = [];
    for (const c of cs) { const r = /[\p{L}\p{N}〇]/u.test(c) ? ss[i++] : '', h = HAN.test(c) || c === '〇', b = out.at(-1); if (!h && b && /^[A-Za-z0-9]+$/.test(b[0] + c)) b[0] += c; else out.push([c, h ? r : '']) }
    return out;
  }
  // The pinyin of a passage as one line, written word by word
  const MARK = { '，': ',', '、': ',', '。': '.', '！': '!', '？': '?', '：': ':', '；': ';', '“': '“', '”': '”', '「': '“', '」': '”', '（': '(', '）': ')', '…': '…', '—': '—', '《': '“', '》': '”', '『': '“', '』': '”', '．': '.', '～': '~' };
  function line(ruby) {
    const text = ruby.map(x => x[0]).join(''), S = new Set(segments(text) || []), out = []; let at = 0, w = [];
    const end = () => { if (w.length) { out.push(word(w)); w = [] } };
    for (const [a, r] of ruby) { if ((S.has(at) || !loaded) && !/^[们們]$/.test(a)) end(); if (r) w.push(r); else { end(); for (const x of a.match(/[A-Za-z0-9.%'’-]+|\S/gu) || []) out.push(MARK[x] || x) } at += a.length }
    end(); return out.join(' ').replace(/ ([,.!?:;”)…~])/g, '$1').replace(/([“(]) /g, '$1').replace(/… …/g, '……').trim();
  }
  // "学[xué]习[xí]" -> pairs, only if it matches the source text once the readings are removed
  function parseRuby(s, surface) {
    const out = []; let last = 0;
    for (const m of s.matchAll(/([\p{Script=Han}〇]+)\[([^\]]+)\]/gu)) {
      if (m.index > last) out.push(...[...s.slice(last, m.index)].map(c => [c, '']));
      const cs = [...m[1]], ps = m[2].trim().split(/\s+/); if (cs.length === ps.length) cs.forEach((c, i) => out.push([c, ps[i]])); else { cs.slice(0, -1).forEach(c => out.push([c, ''])); out.push([cs.at(-1), ps.join('')]) }
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push(...[...s.slice(last)].map(c => [c, '']));
    const flat = x => x.normalize('NFKC').replace(/\s/g, '');
    return flat(out.map(x => x[0]).join('')) === flat(surface) ? out : null;
  }

  // PDFs often store look-alike codes: radicals for characters, and upright forms of punctuation. Always one character for one.
  const TW = { '⻓': '长', '⻑': '長', '⻄': '西', '⻘': '青', '⻝': '食', '⻬': '齐', '⻫': '斉', '⻮': '齿', '⻭': '歯', '⻳': '龟', '⻲': '亀', '⻩': '黄', '⻨': '麦', '⻤': '鬼', '⻁': '虎', '⺠': '民', '⺟': '母', '⻛': '风', '⻣': '骨', '⾼': '高', '⻅': '见', '⻆': '角', '⻉': '贝', '⻋': '车', '⻔': '门', '⻙': '韦', '⻚': '页', '⻜': '飞', '⻢': '马', '⻥': '鱼', '⻦': '鸟', '⻧': '卤', '⻰': '龙', '⻯': '竜' };
  const PU = { ',': '，', '.': '。', '(': '（', ')': '）', '!': '！', '?': '？', ':': '：', ';': '；' };
  const tidy = s => s.replace(/[\u2E80-\u2FDF\uFE10-\uFE4F]/g, c => { const n = TW[c] || c.normalize('NFKC'); return n.length !== 1 ? c : PU[n] || n });
  return { load, lookup, wordAt, reading, simplify, traditional, split, segments, pairs, line, parseRuby, tidy, get loaded() { return loaded } };
})();
