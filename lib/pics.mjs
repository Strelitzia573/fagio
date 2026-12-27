// 对话里出现的图片：存进 uploads，同一张只存一份，界面用 /up/ 显示。
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DATA, mapPath } from './util.mjs';
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }, MAX = 30e6;
export const isPic = (p) => /\.(png|jpe?g|webp|gif)$/i.test(p || '');
/** 图片格式看内容开头，不信文件名和标注。 */
const kind = (b) => b[0] === 0x89 && b[1] === 0x50 ? '.png' : b[0] === 0xff && b[1] === 0xd8 ? '.jpg' : b.toString('latin1', 0, 3) === 'GIF' ? '.gif' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? '.webp' : null;
const head = (f) => { const h = fs.openSync(f, 'r'), b = Buffer.alloc(16); try { fs.readSync(h, b, 0, 16, 0); } finally { fs.closeSync(h); } return b; };
function keep(b) {
  const x = b.length <= MAX && kind(b); if (!x) return null;
  const n = 'p' + createHash('sha1').update(b).digest('hex').slice(0, 24) + x, d = path.join(DATA, 'uploads'), f = path.join(d, n);
  try { if (!fs.existsSync(f)) { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(f, b); } return n; } catch { return null; }
}
/** 记录里写的路径换成本机能读的绝对路径。网络路径不碰。 */
export function picPath(p, cwd) {
  if (typeof p !== 'string' || !p) return null;
  if (/^file:/i.test(p)) { p = p.replace(/^file:\/+(?=[A-Za-z]:)/i, '').replace(/^file:\/\/(?=\/)/i, ''); try { p = decodeURIComponent(p); } catch { /* 原样 */ } }
  p = mapPath(p.replace(/^\/(?=[A-Za-z]:)/, '')); if (/^[\\/]{2}/.test(p) || !isPic(p)) return null;
  if (!path.isAbsolute(p) && !cwd) return null; p = path.resolve(cwd || '', p);
  try { const s = fs.statSync(p); return s.isFile() && s.size <= MAX && kind(head(p)) ? p : null; } catch { return null; }
}
/** 从一段内容里挑出图片存好，返回文件名。认 Claude、MCP 和 Codex 三种写法。 */
export function picsOf(c) {
  const out = []; if (!Array.isArray(c)) return out;
  for (const x of c) {
    if (!/image/i.test(x?.type || '')) continue; let n = null; const url = typeof x.image_url === 'string' ? x.image_url : x.image_url?.url, m = /^data:image\/[\w+.-]+;base64,(.+)$/s.exec(url || ''), d = x.source?.type === 'base64' ? x.source.data : typeof x.data === 'string' ? x.data : m?.[1];
    if (d && d.length < MAX * 1.4) n = keep(Buffer.from(d, 'base64')); else if (x.path) { const f = picPath(x.path); if (f) try { n = keep(fs.readFileSync(f)); } catch { /* 已经被删了 */ } }
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}
