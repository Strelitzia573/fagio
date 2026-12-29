import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { Hub } from './lib/hub.mjs';
import { openApp } from './lib/openapp.mjs';
import { WebLink } from './lib/web.mjs';
import { VoiceEdge } from './lib/mouth.mjs';
import { RUNS } from './lib/peek.mjs';
import { DATA, ROOT, PROVIDERS, LABEL, isDir, killTree } from './lib/util.mjs';

const PUB = path.join(ROOT, 'public'), UP = path.join(DATA, 'uploads'), VO = path.join(DATA, 'voice');
for (const d of [UP, VO]) fs.mkdirSync(d, { recursive: true });
const TYPES = { '.webmanifest': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mjs': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };
const hub = new Hub(), PORT = Number(process.env.PORT) || hub.cfg.port, clients = new Set();

hub.on('ev', (e) => { const s = `data: ${JSON.stringify(e)}\n\n`; for (const r of clients) try { r.write(s); } catch { clients.delete(r); } });
const body = (q, max) => new Promise((ok, no) => { const a = []; let n = 0; q.on('data', (d) => { n += d.length; if (n > max) { a.length = 0; no(Object.assign(new Error('内容太大'), { code: 413 })); } else a.push(d); }); q.on('end', () => ok(Buffer.concat(a))); q.on('error', no); });

const GET = {
  '/api/boot': async () => ({ info: hub.info, cfg: hub.cfg, convs: hub.list(), projects: hub.projects(), scan: hub.scanState, label: LABEL }),
  '/api/convs': async () => hub.list(),
  '/api/conv': async (p) => hub.get(p.get('id'), { before: Number(p.get('before')) || 0, limit: Math.min(400, Number(p.get('limit')) || 80) }),
  '/api/note': async (p) => hub.note(p.get('id'), Number(p.get('seq'))),
  '/api/export': async (p) => hub.export(p.get('id')),
  '/api/files': async (p) => hub.files({ conv: p.get('conv'), cwd: p.get('cwd') }),
  '/api/peek': async (p) => hub.peek({ path: p.get('path'), conv: p.get('conv'), cwd: p.get('cwd'), base: p.get('base') }),
  '/api/stat': async (p) => { const s = hub.fileAt({ path: p.get('path') })?.stat; return { mtime: s?.mtimeMs ?? 0 }; },
  '/api/rules': async (p) => hub.ruleFiles(p.get('key')),
  '/api/models': async (p) => (await hub.models(p.get('provider'), p.get('fresh') === '1')).map((m) => ({ ...m, limit: hub.ctxLimit(p.get('provider'), m.id) })),
  '/api/usage': async (p) => hub.usage({ days: p.has('days') ? Number(p.get('days')) || 0 : 30 }),
  '/api/limits': async (p) => hub.limits(p.get('provider') || ''),
  '/api/search': async (p) => (p.get('q') || '').trim() ? hub.search(p.get('q').trim()) : [],
  '/api/find': async (p) => (p.get('q') || '').trim() ? hub.search(p.get('q').trim(), p.get('id')) : [],
  '/api/backup': async () => hub.backups(),
  '/api/handoff': async (p) => hub.handoffFor(p.get('id'), p.get('provider')) || { none: true },
};
const okP = (p) => { if (!PROVIDERS.includes(p)) throw new Error('不认识的模型来源'); };
/* 语音中转：窗口外壳没有识别功能，借一个看不见的 Edge 来听。用独立的资料夹，不碰用户自己的 Edge。 */
const EDGE = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean).map((d) => path.join(d, 'Microsoft/Edge/Application/msedge.exe')).find((f) => fs.existsSync(f));
const ear = new VoiceEdge({ edge: EDGE, dir: path.join(DATA, 'ear'), url: `http://127.0.0.1:${PORT}/ear.html`, idle: 15 * 60e3, args: ['--mute-audio'] }), earOn = () => ear.on();
/* 朗读也一样：系统组件里没有自然人声，Edge 里有。窗口都关了就跟着停。 */
const mouth = new VoiceEdge({ edge: EDGE, dir: path.join(DATA, 'say'), url: `http://127.0.0.1:${PORT}/say.html`, idle: 10 * 60e3, args: process.env.FAGIO_MUTE ? ['--mute-audio'] : [] });
const cast = (o) => { const s = `data: ${JSON.stringify(o)}\n\n`; for (const r of clients) try { r.write(s); } catch { clients.delete(r); } };
/* 给 AI 接浏览器：见 lib/web.mjs */
const link = new WebLink({ port: PORT, edge: EDGE, viewers: () => clients.size, busy: (c) => !!hub.live.get(c)?.busy, tell: cast });
const POST = {
  '/api/web': async (b) => link.reply(b),
  '/api/backup': async (b) => { if (b.show) { const d = path.join(DATA, 'backup'); fs.mkdirSync(d, { recursive: true }); spawn('explorer.exe', [d], { detached: true, stdio: 'ignore' }).unref(); return {}; } await hub.backup(true); return hub.backups(); },
  '/api/ear': async (b) => { if (b.op === 'warm') return { ok: earOn() }; if (!['start', 'stop', 'abort'].includes(b.op)) throw new Error('bad op'); if (!earOn()) throw new Error('没有找到 Edge'); ear.say({ op: b.op, id: String(b.id), clear: !!b.clear, lang: b.lang === 'en-US' ? 'en-US' : 'zh-CN' }); return {}; },
  '/api/ear/out': async (b) => { cast({ t: 'ear', ...b }); return {}; },
  '/api/say': async (b) => {
    const id = String(b.id); if (b.op === 'stop') { if (mouth.p || mouth.r) mouth.say({ op: 'stop', id }); return {}; } if (!['play', 'pause', 'go'].includes(b.op)) throw new Error('bad op');
    const n = (v, d) => Number.isFinite(+v) ? +v : d; if (!mouth.on()) throw new Error('没有找到 Edge，不能朗读');
    if (b.op === 'play') { const items = (Array.isArray(b.items) ? b.items : []).slice(0, 5000).map((t) => String(t).slice(0, 400)); if (!items.length) throw new Error('没有能念的文字'); mouth.say({ op: 'play', id, items, blocks: Array.isArray(b.blocks) ? b.blocks.slice(0, 5000).map(Number) : null, i: n(b.i, 0), rate: n(b.rate, 1), zh: b.zh, en: b.en }); }
    else mouth.say({ op: b.op, id, i: n(b.i, 0), rate: n(b.rate, 0) }); return {};
  },
  '/api/say/out': async (b) => { mouth.on(); cast({ t: 'say', ...b }); return {}; },
  '/api/new': async (b) => ({ conv: hub.create(b) }),
  '/api/send': async (b) => { okP(b.provider); if (typeof b.text !== 'string') b.text = ''; if (!Array.isArray(b.images)) b.images = []; b.images = b.images.filter((x) => typeof x === 'string'); if (!b.text.trim() && !b.images.length && !b.retry) throw new Error('内容是空的'); return hub.send(b.conv || hub.create({ ...b.fresh, provider: b.provider }), b); },
  '/api/stop': async (b) => { await hub.stop(b.conv); return {}; },
  '/api/perm': async (b) => hub.setPerm(b.conv, b.perm),
  '/api/answer': async (b) => ({ ok: hub.answer(b.conv, b.id, b) }),
  '/api/compact': async (b) => hub.compact(b.conv),
  '/api/goal': async (b) => { await hub.goal(b.conv, b.goal); return {}; },
  '/api/fork': async (b) => hub.fork(b.conv, Number(b.seq)),
  '/api/relocate': async (b) => hub.relocate(b.conv, b.dir),
  '/api/resume': async (b) => { hub.resume(b.conv); return {}; },
  '/api/project': async (b) => { if (typeof b.name !== 'string') throw new Error('缺少项目名'); return hub.setProject(b.name, b); },
  '/api/unqueue': async (b) => { const r = hub.unqueue(b.conv, b.id); return b.id ? { item: r } : { items: r }; },
  '/api/patch': async (b) => {
    const o = {}; if (!hub.q.conv.get(b.conv)) throw new Error('找不到这个对话');
    if (typeof b.title === 'string' && b.title.trim()) { o.title = b.title.trim().slice(0, 120); o.named = 1; } if (typeof b.project === 'string' && b.project.trim()) { o.project = b.project.trim().slice(0, 80); o.named = 2; }
    if (b.pinned !== undefined) o.pinned = +!!b.pinned; if (b.archived !== undefined) o.hidden = b.archived ? 2 : 0; if (Object.keys(o).length) hub.patch(b.conv, o); return {};
  },
  '/api/config': async (b) => hub.setConfig(b),
  '/api/detect': async () => hub.detectAll(),
  '/api/split': async (b) => hub.split(b.conv),
  '/api/sync': async (b) => hub.refresh(b.conv),
  '/api/open-in': async (b) => { const o = await hub.openIn(b.conv); await openApp(o); return { provider: o.provider, app: o.app.trim() }; },
  '/api/scan': async () => { hub.scan(); return {}; },
  '/api/tidy': async (b) => hub.voice(b),
  '/api/open': async (b) => { const c = hub.q.conv.get(b.conv), d = c && hub.dirOf(c); if (d && isDir(d)) spawn('explorer.exe', [d], { detached: true, stdio: 'ignore' }).unref(); return {}; },
  // 用默认程序打开，或在文件夹里选中。双击就会运行的那类只选中，不打开
  '/api/open-path': async (b) => { const h = hub.fileAt({ path: b.path }); if (!h) throw new Error('找不到这个文件'); const show = !h.stat.isDirectory() && (b.show || RUNS.test(h.path)); spawn('explorer.exe', show ? [`/select,"${h.path}"`] : [`"${h.path}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref(); return { shown: show }; },
  '/api/pick-file': async () => new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; $o=New-Object Windows.Forms.Form -Property @{TopMost=$true}; $d=New-Object Windows.Forms.OpenFileDialog; if($d.ShowDialog($o) -eq 'OK'){$d.FileName}`], { windowsHide: true, timeout: 6e5 }, (e, s) => ok({ path: String(s || '').trim() }))),
  '/api/pick': async () => new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; $o=New-Object Windows.Forms.Form -Property @{TopMost=$true}; $d=New-Object Windows.Forms.FolderBrowserDialog; $d.Description='选择项目文件夹'; if($d.ShowDialog($o) -eq 'OK'){$d.SelectedPath}`], { windowsHide: true, timeout: 180000 }, (e, o) => ok({ path: String(o || '').trim() }))),
};
const RAW = {
  '/api/ear/pcm': async (b) => { ear.say({ op: 'pcm', d: b.toString('base64') }); return {}; },
  '/api/upload': async (b, q) => { const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }[q.headers['content-type']]; if (!ext) throw new Error('只支持图片'); const n = randomUUID() + ext; fs.writeFileSync(path.join(UP, n), b); return { name: n }; },
  '/api/voice': async (b, q, p) => { const f = path.join(VO, randomUUID() + '.wav'); fs.writeFileSync(f, b); try { return await hub.voice({ file: f, conv: p.get('conv'), project: p.get('project'), cwd: p.get('cwd'), tidy: p.get('tidy') !== '0', seg: p.get('seg') === '1', prev: (() => { try { return decodeURIComponent(q.headers['x-prev'] || '').slice(-600); } catch { return ''; } })() }); } finally { fs.rmSync(f, { force: true }); } },
};

const server = http.createServer(async (q, r) => {
  // 只服务本机自己的页面：检查 Host 防 DNS 重绑定，检查自定义头和来源防别的网站偷偷调用
  const host = q.headers.host || '', okHost = host === `127.0.0.1:${PORT}` || host === `localhost:${PORT}`, u = (() => { try { return new URL(q.url, 'http://x'); } catch { return null; } })();
  const send = (c, o, t = 'application/json; charset=utf-8') => { r.writeHead(c, { 'content-type': t, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); r.end(Buffer.isBuffer(o) || typeof o === 'string' ? o : JSON.stringify(o)); };
  if (!u) return send(400, { error: 'bad request' });
  if (!['GET', 'POST'].includes(q.method)) return send(405, { error: 'method' });
  if (!okHost) return send(403, { error: 'forbidden' });
  if (q.headers.origin && q.headers.origin !== `http://${host}`) return send(403, { error: 'forbidden' });
  if (q.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(q.headers['sec-fetch-site'])) return send(403, { error: 'forbidden' });
  try {
    const vo = { '/api/ear/in': ear, '/api/say/in': mouth }[u.pathname]; if (vo) { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' }); r.write(': ok\n\n'); vo.attach(r); const k = setInterval(() => r.write(': k\n\n'), 25000); r.on('close', () => clearInterval(k)); r.on('error', () => {}); return; }
    if (u.pathname === '/api/events') { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' }); r.write(': ok\n\n'); clients.add(r); const off = () => { clearInterval(k); clients.delete(r); if (!clients.size) setTimeout(() => clients.size || mouth.off(), 5000).unref(); }, k = setInterval(() => { try { r.write(': k\n\n'); } catch { off(); } }, 25000); q.on('close', off); r.on('close', off); r.on('error', off); return; }
    if (q.method === 'POST') {
      if (q.headers['x-switchboard'] !== '1') return send(403, { error: 'forbidden' });
      if (RAW[u.pathname]) return send(200, await RAW[u.pathname](await body(q, 40e6), q, u.searchParams));
      if (POST[u.pathname]) return send(200, await POST[u.pathname](JSON.parse((await body(q, 5e6)).toString() || '{}')) ?? {});
      return send(404, { error: '没有这个接口' });
    }
    if (GET[u.pathname]) { const o = await GET[u.pathname](u.searchParams); return o ? send(200, o) : send(404, { error: '找不到这个对话' }); }
    if (u.pathname.startsWith('/up/')) { const f = path.join(UP, path.basename(u.pathname)); return fs.statSync(f, { throwIfNoEntry: false })?.isFile() && TYPES[path.extname(f)] ? send(200, fs.readFileSync(f), TYPES[path.extname(f)]) : send(404, {}); }
    if (u.pathname === '/pic') { const h = hub.fileAt({ path: u.searchParams.get('p'), base: u.searchParams.get('base') }), t = h?.stat.isFile() && h.stat.size < 4e7 && /\.(png|jpe?g|webp|gif)$/i.test(h.path) && TYPES[path.extname(h.path).toLowerCase()]; return t ? send(200, fs.readFileSync(h.path), t) : send(404, {}); }
    if (u.pathname === '/img') { const f = hub.picFile(u.searchParams.get('c'), u.searchParams.get('s'), u.searchParams.get('p')); return f ? send(200, fs.readFileSync(f), TYPES[path.extname(f).toLowerCase()]) : send(404, {}); }
    const f = path.join(PUB, path.normalize(u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname)));
    if (!f.startsWith(PUB + path.sep) || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) return send(404, { error: 'not found' });
    r.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    send(200, fs.readFileSync(f), TYPES[path.extname(f)] || 'application/octet-stream');
  } catch (e) { if (!r.headersSent) send(e.code === 413 ? 413 : 400, { error: e.message }); }
});
server.on('upgrade', (q, s) => link.upgrade(q, s));
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `端口 ${PORT} 已被占用，可能已经开着一个了：http://127.0.0.1:${PORT}` : e); process.exit(e.code === 'EADDRINUSE' ? 3 : 1); });
server.listen(PORT, '127.0.0.1', () => { console.log(`已启动：http://127.0.0.1:${PORT}`); setInterval(() => hub.checkNew().catch(() => {}), 18e5).unref(); const keep = () => hub.backup().catch((e) => console.error('[backup]', e.message)); setTimeout(keep, 3 * 60e3).unref(); setInterval(keep, 36e5).unref(); setInterval(() => { try { hub.watchOut(); } catch (e) { console.error('[out]', e.message); } }, 2000).unref(); hub.detectAll().then((i) => { setTimeout(() => hub.checkNew(true).catch(() => {}), 15000).unref(); for (const p of PROVIDERS) console.log(`  ${LABEL[p].padEnd(7)} ${i[p].installed ? i[p].version + (i[p].login ? ' 已登录' : ' 未登录') : i[p].off ? '已停用' : '未安装'}`); }); });
let closing = false;
const quit = async () => { if (closing) return; closing = true; setTimeout(() => process.exit(1), 5000).unref(); ear.off(); mouth.off(); link.close(); server.close(); for (const r of clients) r.end(); await hub.close().catch(() => {}); process.exit(0); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(s, quit);
process.on('exit', () => { ear.off(); mouth.off(); link.close(); });
// 从 Fagio 窗口启动时：窗口关掉三分钟、手头也没有在跑的活，就自己退出
if (process.env.FAGIO_AUTOEXIT) { let idle = 0; setInterval(() => { idle = clients.size || [...hub.live.values()].some((l) => l.busy || l.bg?.length || l.goalOn || l.holding) ? 0 : idle + 1; if (idle >= 6) quit(); }, (Number(process.env.FAGIO_AUTOEXIT) || 3) * 1e4).unref(); }
process.on('unhandledRejection', (e) => console.error('[unhandled]', e?.message || e));
