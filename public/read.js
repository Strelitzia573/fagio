/** 朗读：把画面上的字切成一句一句，挑合适的声音。 */
export const ZH = [['Xiaoxiao', '晓晓', '女声，自然'], ['Xiaoyi', '晓伊', '女声，活泼'], ['Yunxi', '云希', '男声，年轻'], ['Yunyang', '云扬', '男声，播音'], ['Yunjian', '云健', '男声，浑厚']];
export const EN = [['Sonia', 'Sonia', '英式，女声'], ['Ryan', 'Ryan', '英式，男声'], ['Natasha', 'Natasha', '澳式，女声'], ['Ava', 'Ava', '美式，女声'], ['Andrew', 'Andrew', '美式，男声']];
export const RATES = [0.75, 0.9, 1, 1.15, 1.3, 1.5];
const CJK = /[\u3400-\u9fff]/;
/** 有汉字就用中文声音，没有就用英文。想要的那位不在，退到同语言的在线人声，再退到本机声音。 */
export function pickVoice(all, text, { zh = 'Xiaoxiao', en = 'Sonia' } = {}) {
  const cn = CJK.test(text), k = cn ? zh : en, alt = (cn ? ZH : EN).find((x) => x[0] === k)?.[1] || k, l = all.filter((v) => cn ? /^zh[-_]CN$/i.test(v.lang) : /^en[-_]/i.test(v.lang));
  return l.find((v) => v.name.includes(k) || v.name.includes(alt)) || l.find((v) => !v.localService) || l[0] || null;
}
/** 从第 i 句起，同一段、同一种语言的几句连成一口气念，at 记着每句从第几个字开始。 */
export function breath(items, blocks, i, max = 300) {
  const cn = CJK.test(items[i]), at = [0]; let t = items[i], n = i + 1; for (; n < items.length && (blocks?.[n] ?? n) === (blocks?.[i] ?? i) && CJK.test(items[n]) === cn && t.length + items[n].length < max; n++) { t += cn ? '' : ' '; at.push(t.length); t += items[n]; } return { t, at, next: n };
}
const seg = new Intl.Segmenter('zh', { granularity: 'sentence' });
/** 切句，给出每句在原文里的起止。太长的在逗号处再断；光有标点的不念。 */
export function sentences(text, max = 160) {
  const out = [], add = (a, b) => { while (a < b && /\s/.test(text[a])) a++; while (b > a && /\s/.test(text[b - 1])) b--; if (b > a && /[\p{L}\p{N}]/u.test(text.slice(a, b))) out.push([a, b]); };
  for (const s of seg.segment(text)) { let a = s.index; const end = a + s.segment.length; while (end - a > max) { const w = text.slice(a, a + max), c = Math.max(...['，', '、', '；', '：', ', ', '; ', '——'].map((x) => { const n = w.lastIndexOf(x); return n < 0 ? -1 : n + x.length; })), n = c > 20 ? c : w.lastIndexOf(' ') > 20 ? w.lastIndexOf(' ') + 1 : max; add(a, a + n); a += n; } add(a, end); }
  return out;
}
const BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,td,th,dt,dd,blockquote,pre,div,summary,.ln', SKIP = '.who,.ma,.ch,.gut,.katex,button,svg,script,style,img,details.tl';
/** 收集一块画面里要念的句子：[{ t, r }]，r 用来标出念到哪里。代码默认不念。 */
export function gather(root, { code = false } = {}) {
  const items = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let cur = null, parts = [], len = 0, b0 = 0;
  const flush = () => { b0++; const text = parts.map((p) => p.n.data).join(''), at = (o, end) => { const p = parts.findLast((x) => end ? x.o < o : x.o <= o) || parts[0]; return [p.n, Math.min(p.n.length, o - p.o)]; };
    for (const [a, b] of parts.length ? sentences(text) : []) { const r = document.createRange(); r.setStart(...at(a)); r.setEnd(...at(b, true)); items.push({ t: text.slice(a, b).replace(/\s+/g, ' '), r, b: b0 }); } parts = []; len = 0; };
  for (let n; (n = w.nextNode());) { const e = n.parentElement; if (e.closest(SKIP) || !code && e.closest('pre:not(.prose),.code')) continue; const b = e.closest(BLOCK) || root; if (b !== cur) { flush(); cur = b; } parts.push({ n, o: len }); len += n.length; } flush(); return items;
}
/** 在一块画面里找字，不分大小写，给出每一处。 */
export function spotsOf(root, q, max = 500) {
  const out = [], k = q.toLowerCase(), w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); if (!k) return out;
  for (let n; (n = w.nextNode()) && out.length < max;) { if (n.parentElement.closest('.who,.ma,.gut,button,svg')) continue; const t = n.data.toLowerCase(); if (t.length !== n.length) continue; for (let i = t.indexOf(k); i >= 0 && out.length < max; i = t.indexOf(k, i + k.length)) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + k.length); out.push(r); } } return out;
}
