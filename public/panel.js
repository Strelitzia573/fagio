// 右侧面板里不碰状态的部分：认网址和路径，把后台给的文件内容排成 HTML。
import { md, esc } from './md.js';
import { highlight, known } from './hl.js';

export { isPath } from './paths.js';
export const isLocal = (s) => /^([A-Za-z]:[\\/]|~[\\/]|file:)/i.test(s.trim().replace(/^["']/, ''));
/** 像网址就打开，不像就搜。 */
export const toUrl = (s) => { s = s.trim(); if (/^https?:\/\//i.test(s)) return s; if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(s)) return 'http://' + s; if (!/\s/.test(s) && /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(s)) return 'https://' + s; return 'https://www.bing.com/search?q=' + encodeURIComponent(s); };
export const fromFile = (u) => { try { return /^file:\/\/\/[A-Za-z]:/.test(u) ? decodeURIComponent(u.slice(8).split(/[?#]/)[0]).replaceAll('/', '\\') : ''; } catch { return ''; } };
export const size = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';

/** 认引号的 CSV / TSV。 */
export function csv(t, sep, max = 2000) {
  const out = []; let r = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const k = t[i]; if (q) { if (k !== '"') c += k; else if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else if (k === '"' && !c) q = true; else if (k === sep) { r.push(c); c = ''; } else if (k === '\n') { r.push(c); out.push(r); r = []; c = ''; if (out.length >= max) return { rows: out, more: i < t.length - 1 }; } else c += k; }
  if (c || r.length) { r.push(c); out.push(r); } return { rows: out, more: false };
}
const num = (v) => v !== '' && /^[-+]?[\d,]*\.?\d+(e[-+]?\d+)?%?$/i.test(v), AZ = (i) => (i > 25 ? AZ(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
const grid = (rows, more) => { const w = Math.min(60, rows.reduce((a, r) => Math.max(a, r.length), 0)); if (!w) return '<p class="mute">空的</p>'; return `<div class="gr"><table><tr><th></th>${Array.from({ length: w }, (_, i) => `<th>${AZ(i)}</th>`).join('')}</tr>${rows.map((r, n) => `<tr><th>${n + 1}</th>${Array.from({ length: w }, (_, i) => { const v = String(r[i] ?? ''); return `<td${num(v) ? ' class="n"' : ''}>${esc(v)}</td>`; }).join('')}</tr>`).join('')}</table></div>${more ? '<p class="mute">后面还有，用默认程序打开看全部</p>' : ''}`; };
const src = (t, lang) => { if (!known(lang)) return `<pre class="prose">${esc(t)}</pre>`; const n = t.replace(/\n$/, '').split('\n').length; return `<div class="wt"><pre class="gut" aria-hidden="true">${Array.from({ length: n }, (_, i) => i + 1).join('\n')}</pre><pre class="src"><code>${highlight(t, lang)}</code></pre></div>`; };
/** 文档里的本地图片换成真图，相对路径按文档所在的文件夹算。 */
const pics = (h, dir) => h.replace(/<span class="path" data-pic="([^"]*)"[^>]*>([^<]*)<\/span>/g, (_, p, t) => `<img class="pic" loading="lazy" alt="${t}" src="/pic?base=${encodeURIComponent(dir)}&amp;p=${encodeURIComponent(p.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'))}">`);
const row = (p, name, note, cls = '') => `<button class="fr ${cls}" data-fp="${esc(p)}"><span>${esc(name)}</span>${note ? `<small>${esc(note)}</small>` : ''}</button>`;
/** m：后台 /api/peek 的结果；v：{ src 看源码, sheet 第几张表, lang } */
export function body(m, v = {}) {
  const tail = m.more ? '<p class="mute">文件很长，只显示了前面一部分</p>' : '';
  if (m.kind === 'md') return v.src ? src(m.text, 'markdown') + tail : `<div class="a">${pics(md(m.text), m.dir)}</div>${tail}`;
  if (m.kind === 'text') return src(m.text, v.lang) + tail;
  if (m.kind === 'csv') { if (v.src) return src(m.text, '') + tail; const g = csv(m.text, m.lang === 'tsv' ? '\t' : ','); return grid(g.rows, g.more || m.more); }
  if (m.kind === 'sheet') { const i = Math.min(v.sheet || 0, m.sheets.length - 1), s = m.sheets[i]; return `${m.sheets.length > 1 ? `<div class="shs">${m.sheets.map((x, n) => `<button data-sh="${n}" class="${n === i ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>` : ''}${s ? grid(s.rows, s.more) : '<p class="mute">空的</p>'}`; }
  if (m.kind === 'doc') return `<div class="a wd">${m.html}</div>`;
  if (m.kind === 'slides') return `<div class="sls">${m.slides.map((l, i) => `<section><i>${i + 1}</i>${l.map((t, n) => `<p${n ? '' : ' class="h"'}>${esc(t).replace(/\n/g, '<br>')}</p>`).join('') || '<p class="mute">这页没有文字</p>'}</section>`).join('')}</div><p class="mute">只显示文字。看版式请用默认程序打开</p>`;
  if (m.kind === 'dir') { const up = m.dir !== m.path ? row(m.dir, '上一级', '', 'up') : ''; return `<div class="fl">${up}${m.items.map((e) => row(m.path.replace(/[\\/]$/, '') + '\\' + e.n, e.n, '', e.d ? 'd' : '')).join('') || '<p class="mute">空文件夹</p>'}</div>${m.more ? '<p class="mute">只列出前 1000 个</p>' : ''}`; }
  if (m.kind === 'zip') return `<div class="fl z">${m.items.map((e) => `<div class="fr"><span>${esc(e.n)}</span><small>${size(e.size)}</small></div>`).join('')}</div>`;
  return `<div class="no"><b>${esc(m.name)}</b><p>${esc(m.why || '这种文件不能在这里预览')}</p>${m.size != null ? `<small>${size(m.size)}</small>` : ''}<button class="btn" data-app="1">用默认程序打开</button></div>`;
}
export { row };
