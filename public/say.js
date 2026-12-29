// 后台隐身 Edge 里的“嘴”：Fagio 窗口用的系统组件没有自然人声，文字转到这里来念，念到哪句再告诉它。
import { pickVoice, breath } from './read.js';
const tell = (o) => fetch('/api/say/out', { method: 'POST', headers: { 'content-type': 'application/json', 'x-switchboard': '1' }, body: JSON.stringify(o) }).catch(() => {});
const T = speechSynthesis, voices = () => new Promise((ok) => { const n = Date.now(), look = () => { const v = T.getVoices(); if (v.some((x) => !x.localService) || Date.now() - n > 5000) ok(v); else setTimeout(look, 150); }; look(); });
let job = null, turn = 0;
/** 从第 i 句念起。暂停、换速度、跳句都是停下来从那一句重新念，在线人声自带的暂停不可靠。 */
async function run(i) {
  const my = ++turn, j = job; T.cancel(); if (!j) return; j.i = i; const all = await voices(); if (my !== turn) return;
  const feed = (n) => {
    if (n >= j.items.length) return; const { t, at, next } = breath(j.items, j.blocks, n), v = pickVoice(all, t, j), u = new SpeechSynthesisUtterance(t); if (v) { u.voice = v; u.lang = v.lang; } u.rate = j.rate || 1; u.volume = j.volume ?? 1;
    u.onstart = () => { if (my !== turn) return; j.i = n; tell({ id: j.id, k: 'at', i: n }); feed(next); };
    u.onboundary = (e) => { if (my !== turn) return; const k = n + at.findLastIndex((x) => x <= e.charIndex); if (k > j.i) { j.i = k; tell({ id: j.id, k: 'at', i: k }); } };
    u.onend = () => { if (my === turn && next >= j.items.length) { job = null; tell({ id: j.id, k: 'end' }); } };
    u.onerror = (e) => { if (my !== turn) return; turn++; T.cancel(); tell({ id: j.id, k: 'error', error: e.error }); }; T.speak(u);
  }; feed(i);
}
const es = new EventSource('/api/say/in'); es.onmessage = (m) => {
  const e = JSON.parse(m.data); if (e.op === 'bye') { es.close(); return window.close(); }
  if (e.op === 'play') { job = e; return run(e.i || 0); } if (!job || e.id !== job.id) return;
  if (e.op === 'stop') { job = null; turn++; T.cancel(); } if (e.op === 'pause') { turn++; T.cancel(); } if (e.op === 'go') { if (e.rate) job.rate = e.rate; run(Math.max(0, Math.min(job.items.length - 1, e.i))); }
};
