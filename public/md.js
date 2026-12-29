// 小型 Markdown 渲染：先转义再排版，模型输出里的 HTML 不会被执行；链接只放行 http(s)。
import { isPath } from './paths.js';
import { highlight, known, langName } from './hl.js';
import katex from './katex/katex.mjs';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TEX = new Map();
function tex(t, block) {
  const k = (block ? 'B' : 'I') + t; let h = TEX.get(k); if (h) return h;
  try { h = katex.renderToString(t.trim(), { displayMode: block, throwOnError: true, strict: false, trust: false, maxSize: 40, maxExpand: 500 }); } catch { h = `<code>${esc(t.trim())}</code>`; }
  h = h.replace(/\n/g, ' ');      // 根号的矢量路径里有换行，不能被当成正文换行
  h = block ? `<span class="math">${h}</span>` : h; if (TEX.size > 600) TEX.clear(); TEX.set(k, h); return h;
}
/** 反引号里是一句话（英语例句、中文短语）而不是代码时，用正文字体，免得满屏灰胶囊。 */
const CMD = /^(npm|npx|pnpm|yarn|git|gh|cd|ls|cat|cp|mv|rm|mkdir|python3?|pip3?|node|docker|kubectl|curl|ssh|sudo|apt|brew|conda|uv|cargo|go|rustc|java|javac|make|cmake|bash|sh|echo|export|source|claude|codex|agy|select|insert|update|delete|create|alter|drop|from|where|order|group|inner|left|join|not|import|def|class|async|await|return|const|let|var|function|public|private|static|new|type|interface|if|for|while|else|try|throw|with|as)\b/i;
const prose = (c) => /[\u4e00-\u9fff]/.test(c) ? !/[\\/{}=<>$_|;]/.test(c) : /^[A-Za-z][A-Za-z,.'’:!?…/ -]*$/.test(c) && /[a-z][,.'’]* +[A-Za-z]/.test(c) && !CMD.test(c);
let english = false, depth = 0;      // 整条回复都在讲英语时，单个单词也按正文排
function inline(s) {
  // 占位符只认自己发的编号；链接地址里一律还原成原文，不把 HTML 展开进属性
  const keep = [], raw = [], hold = (h, r) => { raw.push(r); return `\u0000${keep.push(h) - 1}\u0000`; }, plain = (t) => t.replace(/\u0000(\d+)\u0000/g, (_, n) => raw[n] ?? '').replace(/\u0000/g, '');
  s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (a, _, c) => { c = c.trim(); return hold(`<code${isPath(c) ? ' class="fp"' : prose(c) || english && /^[A-Za-z]+([-'’. ]+[A-Za-z]+)*\.?$/.test(c) ? ' class="say"' : ''}>${esc(c)}</code>`, a); });
  s = s.replace(/\$\$([^\u0000]+?)\$\$|\\\[([^\u0000]+?)\\\]/g, (a, x, y) => hold(tex(x ?? y, true), a)).replace(/\\\(([^\u0000]+?)\\\)/g, (a, x) => hold(tex(x, false), a));
  // 单个 $ 也可能是钱或变量名：两边不能有空格，后面不能跟数字，里面不能有中文
  s = s.replace(/(^|[^\\$\w])\$(?![\s$])([^$\n\u0000\u4e00-\u9fff]*?[^\s$\\])\$(?![\w$])/g, (a, b, x) => b + hold(tex(x, false), a.slice(b.length)));
  s = s.replace(/!?\[([^\]\n]*)\]\(<?([^)\s>]+(?:\([^)\s]*\)[^)\s>]*)?)>?(?:\s+"[^"]*")?\)/g, (a, t, u) => { u = plain(u); t = plain(t) || u; return /^https?:\/\//i.test(u) ? hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`, a) : hold(`<span class="path"${a[0] === '!' && /\.(png|jpe?g|webp|gif)$/i.test(u) ? ` data-pic="${esc(u)}"` : ''} title="${esc(decodeURIComponentSafe(u))}">${esc(t)}</span>`, a); });
  s = s.replace(/https?:\/\/[^\s<>\u0000，。；）】」"']+/g, (u) => { const m = u.match(/[.,;:!?)\]]+$/); const e = m ? m[0] : ''; u = e ? u.slice(0, -e.length) : u; return hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`, u) + e; });
  s = esc(s).replace(/\*\*([^\s*](?:[^*]|\*(?!\*))*?)\*\*/g, '<b>$1</b>').replace(/(^|[^\w*])\*([^\s*][^*\n]*?)\*(?![\w*])/g, '$1<i>$2</i>').replace(/~~([^~]+)~~/g, '<s>$1</s>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, n) => keep[n] ?? '');
}
const decodeURIComponentSafe = (u) => { try { return decodeURIComponent(u).replace(/[\u0000-\u001f]/g, ''); } catch { return u; } };
const LI = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
export function md(src) {
  if (!depth) english = (String(src ?? '').match(/`[^`\n]+`/g) || []).filter((c) => !/[\u4e00-\u9fff]/.test(c) && prose(c.slice(1, -1))).length > 2;
  depth++; try { return blocks(src); } finally { depth--; }
}
function blocks(src) {
  const L = String(src ?? '').replace(/[\r\u0000]/g, '').split('\n'), out = []; let i = 0;
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { i++; continue; }
    if ((m = l.match(/^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)/))) { const b = []; i++; const end = new RegExp('^\\s*' + m[2][0] + '{' + m[2].length + ',}\\s*$'); while (i < L.length && !end.test(L[i])) b.push(L[i++].replace(new RegExp('^\\s{0,' + m[1].length + '}'), '')); i++; out.push(code(b.join('\n'), m[3])); continue; }
    if ((m = l.match(/^\s*(\$\$|\\\[)/))) { const e = m[1] === '$$' ? '$$' : '\\]', b = l.trim().slice(2); let j = i, t = b; while (!t.includes(e) && j + 1 < L.length && j - i < 80) t += '\n' + L[++j]; const k = t.indexOf(e); if (k > 0 && !t.slice(k + 2).trim()) { out.push(tex(t.slice(0, k), true)); i = j + 1; continue; } }
    if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) { const n = Math.min(6, m[1].length + 1); out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
    if (/^\s*([-*_─])(\s*\1){2,}\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^\s*>/.test(l)) { const b = []; while (i < L.length && /^\s*>/.test(L[i])) b.push(L[i++].replace(/^\s*>\s?/, '')); out.push(`<blockquote>${md(b.join('\n'))}</blockquote>`); continue; }
    if (l.includes('|') && /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/.test(L[i + 1] || '') && (L[i + 1] || '').includes('-')) {
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, '|')));
      const h = cells(l), al = L[i + 1].trim().replace(/^\||\|$/g, '').split('|').map((c) => /-:\s*$/.test(c) ? (/^\s*:/.test(c) ? 'center' : 'right') : ''); i += 2; const rows = [];
      while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++]));
      const st = (k) => al[k] ? ` style="text-align:${al[k]}"` : '';
      out.push(`<div class="tw"><table><thead><tr>${h.map((c, k) => `<th${st(k)}>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${h.map((_, k) => `<td${st(k)}>${r[k] ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
    }
    if (LI.test(l)) { const b = []; while (i < L.length && (LI.test(L[i]) || /^\s{2,}\S/.test(L[i]) || (!L[i].trim() && (LI.test(L[i + 1] || '') || /^\s{2,}\S/.test(L[i + 1] || ''))))) b.push(L[i++]); out.push(list(b)); continue; }
    const b = []; while (i < L.length && L[i].trim() && !/^(\s*(`{3,}|~{3,})|#{1,6}\s|\s*>)/.test(L[i]) && !(b.length && /^\s*(\$\$|\\\[)/.test(L[i])) && !(LI.test(L[i]) && b.length)) b.push(L[i++]); out.push(`<p>${inline(b.join('\n')).replace(/\n/g, '<br>')}</p>`);
  }
  return out.join('');
}
const FOLD = 26, SHOW = 18;
/** 写明语言的代码保持原行、横向滚动；没写语言的多半是文字（提示词、诗、信），自动换行更好读。 */
export function code(t, lang) {
  const n = t.split('\n').length, d = lang === 'diff', wrap = !known(lang);
  return `<div class="code${wrap ? ' wrap' : ''}${n > FOLD ? ' fold' : ''}"><div class="cbar"><span>${esc(langName(lang))}${n > FOLD ? `<i>${n} 行</i>` : ''}</span><button data-copy>${n > FOLD ? `复制全部 ${n} 行` : '复制'}</button></div><pre tabindex="0"><code>${d ? diff(t) : highlight(t, lang)}</code></pre>${n > FOLD ? `<button class="unfold" data-fold="展开剩余 ${n - SHOW} 行">展开剩余 ${n - SHOW} 行</button>` : ''}</div>`;
}
function list(b) {
  const base = b[0].match(LI)[1].length, ord = /\d/.test(b[0].match(LI)[2]), items = [];
  for (const l of b) { const m = l.match(LI); if (m && m[1].length <= base + 1) items.push([m[3]]); else items.at(-1)?.push(l.replace(new RegExp(`^\\s{0,${base + (ord ? 3 : 2)}}`), '')); }
  const start = ord ? parseInt(b[0].match(LI)[2]) : 1;
  return `<${ord ? `ol${start !== 1 ? ` start="${start}"` : ''}` : 'ul'}>${items.map((x) => { const t = x[0].match(/^\[([ xX])\]\s+(.*)/); const head = t ? `<span class="tick">${t[1] === ' ' ? '☐' : '☑'}</span> ${inline(t[2])}` : inline(x[0]); const rest = x.slice(1).join('\n'); return `<li>${head}${rest.trim() ? md(rest) : ''}</li>`; }).join('')}</${ord ? 'ol' : 'ul'}>`;
}
export const diff = (s) => String(s).split('\n').map((l) => `<span class="${/^\+(?!\+\+)/.test(l) ? 'add' : /^-(?!--)/.test(l) ? 'del' : /^(@@|▍)/.test(l) ? 'hunk' : 'same'}">${esc(l)}\n</span>`).join('');
/** 复制用的干净文字：去掉排版符号，留下序号、代码和公式原文，贴到 Word 或笔记里不用再收拾。 */
export function plain(src) {
  const out = []; let fence = null;
  for (let l of String(src ?? '').replace(/\r/g, '').split('\n')) {
    const f = l.match(/^\s*(`{3,}|~{3,})/); if (f && (!fence || l.trim().startsWith(fence))) { fence = fence ? null : f[1]; continue; } if (fence) { out.push(l); continue; }
    if (/^\s*([-*_─])(\s*\1){2,}\s*$/.test(l)) { out.push(''); continue; } if (/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(l)) continue;
    if (/^\s*\|.*\|\s*$/.test(l)) l = l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim()).join('\t');
    const hold = []; l = l.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^\s*>\s?/, '').replace(/^(\s*)[*+•]\s+/, '$1- ').replace(/(`+)(.+?)\1/g, (_, t, c) => `\u0000${hold.push(c.trim()) - 1}\u0000`).replace(/!?\[([^\]]*)\]\((https?:[^)\s]+)[^)]*\)/g, (_, t, u) => t && t !== u ? `${t}（${u}）` : u);
    l = l.replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|[^\w*])\*([^\s*][^*]*?)\*(?![\w*])/g, '$1$2').replace(/~~(.+?)~~/g, '$1').replace(/\\([*_#`~])/g, '$1'); out.push(l.replace(/\u0000(\d+)\u0000/g, (_, n) => hold[n]));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
