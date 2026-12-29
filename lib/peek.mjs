// 右侧面板的文件预览：认路径、认编码、把 Word / Excel / PPT 拆成能看的内容。只读，不改任何文件。
import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { HOME, mapPath } from './util.mjs';

const MAX = 2e6, esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ent = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (a, h, d, n) => { try { return h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n] ?? a; } catch { return a; } });
const NATIVE = /\.(pdf|html?|xhtml|png|jpe?g|gif|webp|avif|bmp|ico|svg|mp4|webm|m4v|mov|mp3|wav|m4a|ogg|flac|aac)$/i;
/** 双击就会运行的东西：只在文件夹里选中，不替用户打开。 */
export const RUNS = /\.(exe|com|bat|cmd|ps1|psm1|vbs|vbe|js|jse|mjs|cjs|wsf|wsh|hta|msi|msix|appx|scr|pif|cpl|lnk|url|reg|jar|py|pyw|sh|dll|sys|inf|chm|application|scf|settingcontent-ms|library-ms)$/i;

/** 把对话里写的路径变成真实路径。认引号、file://、旧 Mac 路径、~、行号；相对路径按 base、对话文件夹找；只有文件名时在 names 里找。 */
export function locate(raw, { base, dir, names } = {}) {
  let p = String(raw || '').trim().replace(/^["'`“‘<]+|["'`”’>]+$/g, ''), line = 0; if (!p || p.length > 1000 || /[\0\r\n]/.test(p)) return null;
  if (/^file:/i.test(p)) { try { p = decodeURIComponent(p.replace(/^file:\/*/i, (m) => m.length > 7 ? '' : '\\\\')); } catch { return null; } } p = mapPath(p).replace(/^\/(?=[A-Za-z]:)/, '').replace(/^\/([a-z])\//i, '$1:/'); if (p[0] === '~') p = path.join(HOME, p.slice(1));
  if (/^[\\/]{2}/.test(p)) return null;      // 网络共享：一碰就会把 Windows 登录发过去
  const at = (q) => { const l = path.isAbsolute(q) ? [q] : [base, dir].filter(Boolean).map((d) => path.resolve(d, q)); for (const f of l) { if (/^[\\/]{2}/.test(f)) continue; const s = fs.statSync(f, { throwIfNoEntry: false }); if (s) return { path: path.normalize(f), stat: s }; } return null; };
  const tryAt = (q) => { try { return at(q); } catch { return null; } }; let hit = tryAt(p);
  if (!hit) { const m = /^(.*?)(?::(\d+)(?::\d+)?|#L(\d+)(?:-L?\d+)?)$/.exec(p); if (m) { line = +(m[2] || m[3]); p = m[1]; hit = tryAt(p); } }
  if (!hit && /%[0-9a-f]{2}/i.test(p)) try { hit = tryAt(decodeURIComponent(p)); } catch { /* 不是编码过的 */ }
  if (!hit && names && dir && !path.isAbsolute(p)) { const w = p.replaceAll('\\', '/').replace(/^\.\//, '').toLowerCase(), l = names().filter((f) => f.toLowerCase() === w || f.toLowerCase().endsWith('/' + w)); if (l.length === 1) hit = tryAt(path.join(dir, l[0])); }
  return hit && { ...hit, line };
}
export function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  // 可能正好切在一个字中间，末尾最多让三个字节
  // 很短的 GBK 中文有时碰巧也是合法的 UTF-8，读出来是一串连着的带音标字母，这种按中文读
  for (let k = 0; k < 4; k++) try { const t = new TextDecoder('utf-8', { fatal: true }).decode(k ? b.subarray(0, b.length - k) : b), odd = t.slice(0, 4000).match(/[^\0-\x7f]+/g); return odd?.every((x) => /^[\x80-\u024f]{2,}$/.test(x)) ? new TextDecoder('gb18030').decode(b) : t; } catch { /* 再让一个 */ }
  return new TextDecoder('gb18030').decode(b);
}
const binary = (b) => { if (b[0] === 0xff && b[1] === 0xfe || b[0] === 0xfe && b[1] === 0xff) return false; const n = Math.min(b.length, 8000); for (let i = 0; i < n; i++) if (!b[i]) return true; return false; };

/** 压缩包目录。只读目录，要哪个再解哪个；单个文件最多解 40MB，防“解压炸弹”。 */
export function unzip(b) {
  let e = b.length - 22; while (e >= 0 && e > b.length - 66000 && b.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0 || b.readUInt32LE(e) !== 0x06054b50) throw new Error('文件损坏，或者加了密码');
  const m = new Map(); let o = b.readUInt32LE(e + 16); for (let i = b.readUInt16LE(e + 10); i > 0 && o + 46 <= b.length && b.readUInt32LE(o) === 0x02014b50; i--) {
    const n = b.readUInt16LE(o + 28), raw = b.subarray(o + 46, o + 46 + n); m.set(b.readUInt16LE(o + 8) & 2048 ? raw.toString() : decode(raw), { m: b.readUInt16LE(o + 10), c: b.readUInt32LE(o + 20), size: b.readUInt32LE(o + 24), at: b.readUInt32LE(o + 42) }); o += 46 + n + b.readUInt16LE(o + 30) + b.readUInt16LE(o + 32);
  }
  const buf = (n) => { const f = m.get(n); if (!f) return null; const s = f.at + 30 + b.readUInt16LE(f.at + 26) + b.readUInt16LE(f.at + 28), d = b.subarray(s, s + f.c); return f.m === 0 ? d : f.m === 8 ? inflateRawSync(d, { maxOutputLength: 4e7 }) : null; };
  return { list: m, buf, text: (n) => buf(n)?.toString() ?? '' };
}
const attr = (s, n) => { const m = new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(s); return m ? ent(m[1]) : null; }, off = (s) => /^(0|false|none|off)$/.test(attr(s, 'w:val') || '');
const tags = (x) => x.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g);
const relsOf = (z, f) => { const o = {}; for (const m of z.text(f).matchAll(/<Relationship\s([^>]*?)\/?>/g)) o[attr(m[1], 'Id')] = attr(m[1], 'Target'); return o; };

export function docx(z) {
  const xml = z.text('word/document.xml'); if (!xml) throw new Error('不是正常的 Word 文件'); const rel = relsOf(z, 'word/_rels/document.xml.rels'), head = {};
  for (const m of z.text('word/styles.xml').matchAll(/<w:style\s([^>]*)>([\s\S]*?)<\/w:style>/g)) { const n = /<w:name w:val="([^"]*)"/.exec(m[2])?.[1] || '', h = /^heading (\d)/i.exec(n)?.[1] || (/^title$/i.test(n) ? 1 : 0); if (h) head[attr(m[1], 'w:styleId')] = Math.min(6, +h); }
  const out = []; let p = null, r = {}, skip = 0, inT = false, pics = 0, depth = 0; const add = (s) => { if (p) p.h += s; else out.push(s); };
  const put = (t) => { let h = esc(ent(t)); if (r.b) h = `<b>${h}</b>`; if (r.i) h = `<i>${h}</i>`; if (r.u) h = `<u>${h}</u>`; if (r.s) h = `<s>${h}</s>`; add(h); };
  for (const [, end, n, a, self, txt] of tags(xml)) {
    if (txt !== undefined) { if (inT && !skip) put(txt); continue; } if (n === 'mc:Fallback') { if (!self) skip += end ? -1 : 1; continue; } if (skip) continue;
    if (n === 'w:p') { if (end || self) { if (self) p = { h: '' }; const q = p || { h: '' }; out.push(q.lv ? `<h${q.lv}>${q.h}</h${q.lv}>` : `<p${q.li != null ? ` class="li" style="margin-left:${1.4 + q.li * 1.4}em"` : q.al ? ` style="text-align:${q.al}"` : ''}>${q.h || '<br>'}</p>`); p = q.up || null; } else p = { h: '', up: p }; }
    else if (n === 'w:pStyle' && p) p.lv = head[attr(a, 'w:val')]; else if (n === 'w:ilvl' && p) p.li = Math.min(8, +attr(a, 'w:val') || 0); else if (n === 'w:jc' && p) p.al = { center: 'center', right: 'right', end: 'right' }[attr(a, 'w:val')];
    else if (n === 'w:r') r = {}; else if (n === 'w:b' && !end) r.b = !off(a); else if (n === 'w:i' && !end) r.i = !off(a); else if (n === 'w:u' && !end) r.u = !off(a); else if (n === 'w:strike' && !end) r.s = !off(a);
    else if (n === 'w:t' || n === 'm:t') inT = !end && !self; else if (n === 'w:tab' && !end && p && !/w:pos=/.test(a)) add('&emsp;'); else if (n === 'w:br' && !end || n === 'w:cr') add('<br>');
    else if (n === 'w:tbl') { out.push(end ? '</table>' : '<table>'); depth += end ? -1 : 1; } else if (n === 'w:tr') out.push(end ? '</tr>' : '<tr>'); else if (n === 'w:tc') out.push(end ? '</td>' : '<td>');
    else if (n === 'a:blip') { const t = rel[attr(a, 'r:embed')], f = t && path.posix.normalize(t[0] === '/' ? t.slice(1) : 'word/' + t), k = /\.(png|jpe?g|gif|webp)$/i.exec(f || '')?.[1].toLowerCase(), d = k && pics < 12e6 ? z.buf(f) : null; if (d) { pics += d.length; add(`<img alt="" src="data:image/${k === 'jpg' ? 'jpeg' : k};base64,${d.toString('base64')}">`); } else if (f) add('<i>〔图片〕</i>'); }
  }
  return out.join('');
}
const colOf = (r) => { let n = 0; for (const c of r) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const dateText = (v) => { const d = new Date(Math.round((v - 25569) * 864e5)); if (isNaN(d)) return String(v); const s = d.toISOString(); return v < 1 ? s.slice(11, 19) : v % 1 ? s.slice(0, 16).replace('T', ' ') : s.slice(0, 10); };
export function xlsx(z0, rows = 1000, cols = 60) {
  // 有的软件给每个标签都加前缀（x:row），先去掉
  const z = { text: (n) => { const t = z0.text(n), m = /xmlns:(\w+)="http:\/\/schemas\.openxmlformats\.org\/spreadsheetml\/2006\/main"/.exec(t); return m ? t.replace(new RegExp(`<(/?)${m[1]}:`, 'g'), '<$1') : t; } };
  const S = [...z.text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => [...(m[1] || '').replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((x) => ent(x[1])).join(''));
  const st = z.text('xl/styles.xml'), fm = {}; for (const m of st.matchAll(/<numFmt\s([^>]*?)\/?>/g)) fm[attr(m[1], 'numFmtId')] = attr(m[1], 'formatCode'); const isD = (id) => id >= 14 && id <= 22 || id >= 45 && id <= 47 || /[ymdhs]/i.test((fm[id] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));
  const xf = [...(/<cellXfs[\s\S]*?<\/cellXfs>/.exec(st)?.[0] || '').matchAll(/<xf\s([^>]*?)\/?>/g)].map((m) => isD(+attr(m[1], 'numFmtId'))), rel = relsOf(z, 'xl/_rels/workbook.xml.rels');
  return [...z.text('xl/workbook.xml').matchAll(/<sheet\s([^>]*?)\/?>/g)].slice(0, 30).map((m) => {
    const t = rel[attr(m[1], 'r:id')] || '', x = z.text(path.posix.normalize(t[0] === '/' ? t.slice(1) : 'xl/' + t)), out = []; let more = false, wide = 0;
    for (const q of x.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const at = (+attr(q[1], 'r') || out.length + 1) - 1; if (at >= rows) { more = true; break; } while (out.length <= at) out.push([]); const R = out[at];
      for (const c of (q[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const ref = /^[A-Z]+/.exec(attr(c[1], 'r') || '')?.[0], i = ref ? colOf(ref) : R.length; if (i >= cols) { more = true; continue; } const k = attr(c[1], 't'), v = ent(/<v(?:\s[^>]*)?>([^<]*)<\/v>/.exec(c[2] || '')?.[1] ?? ''); while (R.length < i) R.push(''); R[i] = k === 's' ? S[+v] ?? '' : k === 'inlineStr' ? [...(c[2] || '').matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((y) => ent(y[1])).join('') : k === 'b' ? v === '1' ? 'TRUE' : 'FALSE' : v !== '' && (!k || k === 'n') && xf[+attr(c[1], 's')] ? dateText(+v) : v !== '' && (!k || k === 'n') && /\.\d{10,}|e/i.test(v) ? String(+(+v).toPrecision(12)) : v; wide = Math.max(wide, i + 1); }
    }
    return { name: attr(m[1], 'name') || '', rows: out, wide, more };
  });
}
export function pptx(z) {
  return [...z.list.keys()].map((n) => /^ppt\/slides\/slide(\d+)\.xml$/.exec(n)).filter(Boolean).sort((a, b) => a[1] - b[1]).slice(0, 400).map((m) => [...z.text(m[0]).matchAll(/<a:p>([\s\S]*?)<\/a:p>|<a:p\s[^>]*>([\s\S]*?)<\/a:p>/g)].map((p) => [...(p[1] ?? p[2]).matchAll(/<a:t>([^<]*)<\/a:t>|<a:br/g)].map((t) => t[1] === undefined ? '\n' : ent(t[1])).join('')).filter((t) => t.trim()));
}
/** 笔记本：文字照排，代码和文字输出放进代码框。 */
export function ipynb(s) {
  const j = JSON.parse(s), t = (x) => Array.isArray(x) ? x.join('') : String(x ?? ''), lang = j.metadata?.language_info?.name || 'python', box = (x, l) => { const f = '`'.repeat(Math.max(3, ...[...x.matchAll(/`+/g)].map((m) => m[0].length + 1))); return `${f}${l}\n${x.replace(/\n$/, '')}\n${f}`; };
  return (j.cells || []).map((c) => c.cell_type === 'markdown' ? t(c.source) : c.cell_type === 'code' ? [t(c.source).trim() ? box(t(c.source), lang) : '', ...(c.outputs || []).map((o) => { const x = o.text ? t(o.text) : o.data?.['text/plain'] ? t(o.data['text/plain']) : o.ename ? `${o.ename}: ${o.evalue}` : '', pic = Object.keys(o.data || {}).some((k) => k.startsWith('image/')); return (pic ? '*〔图表〕*' : x ? box(x.replace(/\x1b\[[\d;]*m/g, '').slice(0, 6000), 'text') : ''); })].filter(Boolean).join('\n\n') : box(t(c.source), 'text')).join('\n\n');
}
const EXT = (f) => path.extname(f).slice(1).toLowerCase();
/** 打开一个文件或文件夹，返回界面要显示的东西。 */
export function peek(hit) {
  const { path: f, stat: s, line } = hit, o = { path: f, name: path.basename(f) || f, dir: path.dirname(f), size: s.size, mtime: s.mtimeMs, line };
  if (s.isDirectory()) { let l = []; try { l = fs.readdirSync(f, { withFileTypes: true }); } catch { return { ...o, kind: 'none', why: '没有权限打开这个文件夹' }; } const v = l.filter((e) => !/^(\.|~\$|desktop\.ini$|thumbs\.db$)/i.test(e.name)).map((e) => ({ n: e.name, d: e.isDirectory() })); v.sort((a, b) => b.d - a.d || a.n.localeCompare(b.n, 'zh-CN', { numeric: true })); return { ...o, kind: 'dir', items: v.slice(0, 1000), more: v.length > 1000 }; }
  if (!s.isFile()) return { ...o, kind: 'none', why: '这不是普通文件' }; const x = EXT(f); if (NATIVE.test(f)) return { ...o, kind: 'web', url: pathToFileURL(f).href };
  try {
    if (['docx', 'xlsx', 'xlsm', 'pptx', 'zip', 'epub'].includes(x)) {
      if (s.size > 8e7) return { ...o, kind: 'none', why: '文件太大' }; const z = unzip(fs.readFileSync(f));
      return x === 'docx' ? { ...o, kind: 'doc', html: docx(z) } : x === 'pptx' ? { ...o, kind: 'slides', slides: pptx(z) } : x[0] === 'x' ? { ...o, kind: 'sheet', sheets: xlsx(z) } : { ...o, kind: 'zip', items: [...z.list].filter(([n]) => !n.endsWith('/')).slice(0, 2000).map(([n, e]) => ({ n, size: e.size })) };
    }
    const fd = fs.openSync(f, 'r'), b = Buffer.alloc(Math.min(s.size, MAX)); let n = 0; try { while (n < b.length) { const k = fs.readSync(fd, b, n, b.length - n, n); if (!k) break; n += k; } } finally { fs.closeSync(fd); } const d = b.subarray(0, n); if (binary(d)) return { ...o, kind: 'none', why: '' };
    const text = decode(d).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), more = s.size > MAX; if (x === 'ipynb' && !more) return { ...o, kind: 'md', text: ipynb(text) };
    return { ...o, kind: /^(md|markdown|mdx)$/.test(x) ? 'md' : /^[ct]sv$/.test(x) ? 'csv' : 'text', lang: x, text, more };
  } catch (e) { return { ...o, kind: 'none', why: e.code === 'EBUSY' || e.code === 'EPERM' || e.code === 'EACCES' ? '文件正被别的程序占用，或者没有权限' : e.code === 'ERR_BUFFER_TOO_LARGE' ? '里面的内容太大' : e instanceof SyntaxError ? '内容不完整' : e.message }; }
}
