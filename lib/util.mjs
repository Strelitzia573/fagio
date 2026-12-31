import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';

export const HOME = os.homedir();
export const ROOT = path.resolve(import.meta.dirname, '..');
export const DATA = process.env.SWITCHBOARD_DATA || path.join(ROOT, 'data');
export const PROVIDERS = ['claude', 'codex', 'agy'];
export const LABEL = { claude: 'Claude', codex: 'Codex', agy: 'Antigravity' };

/** 旧 Mac 路径换算成这台电脑的路径；去掉 Windows 的 \\?\ 前缀。 */
export function mapPath(p) {
  if (!p) return p;
  p = p.replace(/^\\\\\?\\/, '');
  const m = p.match(/^\/Users\/[^/]+(\/.*)?$/);
  if (m && process.platform === 'win32') p = HOME + (m[1] || '').replaceAll('/', '\\');
  return p;
}

export function projectOf(cwd) {
  cwd = mapPath(cwd);
  if (!cwd) return '未归类';
  let p = cwd.replace(/[\\/]\.claude[\\/]worktrees[\\/].*$/i, '').replace(/[\\/]+$/, '');
  if (p.toLowerCase() === HOME.toLowerCase()) return '主目录';
  if (/[\\/]Documents[\\/]Codex[\\/]\d{4}-\d\d-\d\d([\\/]|$)/i.test(p)) return 'Codex 临时对话';
  return p.split(/[\\/]/).pop() || '未归类';
}

export const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + `\n…（已截断，原长 ${s.length} 字）` : s; };
export const oneLine = (s, n = 60) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

/** 粗略估算 token：中日韩字符约 1 个，其他约 4 字符 1 个。只用于决定交接时带多少内容。 */
export function estTokens(s) {
  let cjk = 0;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c >= 0x2e80 && c <= 0xffee) cjk++; }
  return Math.ceil(cjk + (s.length - cjk) / 4);
}

export const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

const DEFAULTS = {
  port: 4317,
  bins: { claude: '', codex: '', agy: '' },
  off: { claude: false },                  // 停用的那一家：不显示、不启动它的程序、不联网
  autoCompact: { claude: 0, codex: 0 },   // 0 = 用官方默认
  handoffTokens: 60000,
  autoTitle: true, rules: {}, moved: {},
  tools: { browser: true, chrome: true, desk: true }, defaults: { provider: 'codex', perm: 'edit', perms: { agy: 'full' }, models: {}, efforts: {} },
};
const CFG = path.join(DATA, 'config.json');
export function loadConfig() {
  const c = readJSON(CFG, {});
  const out = structuredClone(DEFAULTS);
  for (const k of Object.keys(out)) if (c[k] !== undefined) out[k] = typeof out[k] === 'object' ? { ...out[k], ...c[k] } : c[k];
  return out;
}
export function saveConfig(c) {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(CFG + '.tmp', JSON.stringify(c, null, 2));
  fs.renameSync(CFG + '.tmp', CFG);
}

/** 从别的 agent 会话里启动本程序时，不能把那个会话的身份变量带给子进程。 */
export function cleanEnv(extra = {}) {
  const e = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^(CLAUDE|ANTHROPIC|CODEX_|AGY_|GEMINI_)/i.test(k)) e[k] = v;
  return { ...e, ...extra };
}

/** 解析 Windows `reg query` 的系统代理配置，转成 HTTP_PROXY / HTTPS_PROXY / NO_PROXY。 */
export function parseWinProxy(text) {
  const val = (k) => new RegExp(`^[ \\t]*${k}[ \\t]+REG_\\w+[ \\t]*([^\\r\\n]*)`, 'im').exec(String(text || ''))?.[1]?.trim() || '';
  if (!/^0x0*1$|^1$/i.test(val('ProxyEnable'))) return {};
  const raw = val('ProxyServer'); if (!raw) return {};
  const norm = (s, def = 'http') => !s ? '' : /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `${def}://${s}`;
  const m = {};
  if (raw.includes('=')) {
    for (const part of raw.split(';')) {
      const i = part.indexOf('='); if (i < 1) continue;
      m[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
    }
  } else m.http = m.https = raw;
  const http = norm(m.http || m.https || m.socks, m.http || m.https ? 'http' : 'socks5');
  const https = norm(m.https || m.http || m.socks, m.https || m.http ? 'http' : 'socks5');
  if (!http && !https) return {};
  const bypass = val('ProxyOverride').split(';').map((s) => s.trim()).filter((s) => s && !/^<local>$/i.test(s) && !/^\d[\d.]*\*$/.test(s)).map((s) => s.replace(/^\*\./, '.'));
  return { ...(http ? { HTTP_PROXY: http } : {}), ...(https ? { HTTPS_PROXY: https } : {}), NO_PROXY: [...new Set(['localhost', '127.0.0.1', '::1', ...bypass])].join(',') };
}

/** Windows 上 Codex 的 WebSocket 通道不读系统代理、只认代理环境变量；按当前系统设置补上。 */
export function winProxyEnv(env = process.env) {
  if (process.platform !== 'win32') return {};
  if (env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy) return {};
  try { return parseWinProxy(execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8', windowsHide: true, timeout: 1500 })); }
  catch { return {}; }
}

/** Windows 上 Codex 的命令外面都套着一层 powershell.exe -Command "..."，显示时去掉。 */
export function bareCmd(c) {
  const m = String(c ?? '').match(/^\s*"?[^"]*(?:powershell|pwsh|cmd)(?:\.exe)?"?\s+(?:-NoProfile\s+|-NoLogo\s+)*(?:-Command|-c|\/c)\s+([\s\S]+)$/i); if (!m) return String(c ?? '');
  let x = m[1].trim(); const q = x[0]; if ((q === '"' || q === "'") && x.at(-1) === q && x.length > 1) { x = x.slice(1, -1); if (q === '"') x = x.replace(/\\(["\\])/g, '$1'); else x = x.replace(/''/g, "'"); } return x;
}

/** Windows 上直接 kill 只结束父进程，它启动的命令会留在后台，所以连子进程一起结束。 */
export function killTree(p) {
  if (!p || p.exitCode !== null || !p.pid) return;
  if (process.platform === 'win32') execFile('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }, () => {}); else p.kill();
}
/** 不选项目时用的文件夹：只聊天，不指向用户的任何资料。 */
export const chatDir = () => { const d = path.join(HOME, 'Documents', 'Switchboard'); fs.mkdirSync(d, { recursive: true }); return d; };
export const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
export function writeAtomic(f, s) { const t = `${f}.${process.pid}.${Date.now()}.tmp`; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(t, s); fs.renameSync(t, f); }

/** 只接受认识的字段和类型；程序路径不允许从网页改。 */
export function cleanConfig(o) {
  const out = {}, obj = (x) => x && typeof x === 'object' && !Array.isArray(x), num = (x, a, b) => Number.isFinite(x) && x >= a && x <= b, P = PROVIDERS, short = (x) => typeof x === 'string' && x.length < 200;
  if (!obj(o)) return out;
  if (num(o.handoffTokens, 5000, 400000)) out.handoffTokens = Math.round(o.handoffTokens);
  if (typeof o.off?.claude === 'boolean') out.off = { claude: o.off.claude };
  if (obj(o.autoCompact)) out.autoCompact = Object.fromEntries(['claude', 'codex'].filter((k) => num(o.autoCompact[k], 0, 2e6)).map((k) => [k, Math.round(o.autoCompact[k])]));

  if (obj(o.tools)) out.tools = Object.fromEntries(['browser', 'chrome', 'desk'].filter((k) => typeof o.tools[k] === 'boolean').map((k) => [k, o.tools[k]]));
  if (typeof o.autoTitle === 'boolean') out.autoTitle = o.autoTitle;
  if (obj(o.rules)) out.rules = Object.fromEntries(Object.entries(o.rules).filter(([k, v]) => short(k) && typeof v === 'string' && v.trim()).map(([k, v]) => [k, v.slice(0, 20000)]));

  if (obj(o.defaults)) { const d = o.defaults, m = (x) => obj(x) ? Object.fromEntries(P.filter((p) => short(x[p])).map((p) => [p, x[p]])) : undefined; out.defaults = { ...(P.includes(d.provider) ? { provider: d.provider } : {}), ...(['ask', 'edit', 'full'].includes(d.perm) ? { perm: d.perm } : {}), ...(m(d.perms) ? { perms: Object.fromEntries(Object.entries(m(d.perms)).filter(([, v]) => ['ask', 'edit', 'full'].includes(v))) } : {}), ...(m(d.models) ? { models: m(d.models) } : {}), ...(m(d.efforts) ? { efforts: m(d.efforts) } : {}) }; }
  return out;
}

/** 显示宽度：汉字算 1，英文字母算半个。 */
export const textWidth = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.5), 0);
/** 标题太长时取第一个意思完整的小句。 */
export function shortTitle(t, max = 24) {
  t = String(t || '').replace(/<交接说明>[\s\S]*?(<\/交接说明>|$)/g, ' ').replace(/```[\s\S]*?(```|$)/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/<[^>]{1,80}>/g, ' ').replace(/[#*`>]+/g, ' ').trim();
  const first = oneLine(t.split(/[。！？!?\n；;]/).map((x) => x.trim()).find((x, i, a) => x.length > 1 && !/^(\/|[A-Za-z]:[\\/])\S*$/.test(x) && (!/[：:]$/.test(x) || i === a.length - 1)) || t, 200); if (textWidth(first) <= max) return first;
  let s = ''; for (const c of first.split(/(?<=[，,：:、])/)) { if (textWidth(s + c) > max + 1) break; s += c; } s = s.replace(/[，,：:、\s]+$/, ''); if (textWidth(s) >= 6) return s;
  s = ''; for (const c of first) { if (textWidth(s + c) > max - 1) break; s += c; } return s.replace(/\s+\S*$/, (m) => /[A-Za-z]/.test(m) && m.length < 16 ? '' : m).trim() + '…';
}
/** 没有像样的标题时，从用户说过的话里挑第一句有内容的：跳过打招呼、编辑器自动附带的说明和命令前缀。 */
export function titleFrom(texts) {
  const l = texts.map((t) => t.replace(/<ide_\w+>[\s\S]*?(<\/ide_\w+>|$)/g, '').replace(/\[external unsupported block[^\]]*\]/g, '').trim().replace(/^The user (opened|selected)[\s\S]*?(may or may not be related[^\n]*|\n\n|$)/, '').replace(/^\/(goal|compact|model|effort)\b/, '').replace(/^\[(System|User)\]\s*/, '').trim()).filter(Boolean);
  const dull = /^(你好|您好|嗨|哈喽|在吗|hi|hello|hey|kk|ok|test|测试|继续|[?？.。!！\d\s]+)[呀啊吗~!！。.？?]*$/i; return shortTitle(l.find((t) => t.length > 3 && !dull.test(t)) || l[0]);
}
/** 温和退出：先关输入让它自己收尾，几秒还不走再结束。退出后才算完成。 */
export const endSoft = (p, ms = 4000) => new Promise((r) => { if (!p || p.exitCode !== null) return r(); const t = setTimeout(() => { if (p.exitCode === null) killTree(p); }, ms), z = setTimeout(r, ms + 2000); p.once('exit', () => { clearTimeout(t); clearTimeout(z); r(); }); try { p.stdin.end(); } catch { killTree(p); } });
/** 项目规则、词表按哪个键存：名字取自文件夹的用完整路径，免得两个同名文件夹串到一起。 */

