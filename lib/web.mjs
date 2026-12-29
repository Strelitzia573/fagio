// AI 的浏览器从哪来。Playwright 连的是这里，由这里决定接到哪：
// 你正在看的那段对话，接到窗口右边的浏览器，你和它看同一页；别的对话，或右边没空、你关掉了，就各开一个看不见的 Edge，用完即删。
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { DATA, killTree } from './util.mjs';

let base = null;        // ws://127.0.0.1:端口/cdp/口令。后台没开时为空
export const webAddr = (conv) => base && conv ? `${base}/${encodeURIComponent(conv)}` : null;

/** 把 WebSocket 数据按帧切开。整帧转发，才能在中间插话。see(帧文字, 帧) 返回 false 表示吞掉。 */
export function framer(out, see) {
  let b = Buffer.alloc(0);
  return (d) => {
    b = b.length ? Buffer.concat([b, d]) : d;
    while (b.length >= 2) {
      const mask = b[1] & 128; let n = b[1] & 127, h = 2;
      if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); h = 4; } else if (n === 127) { if (b.length < 10) return; n = Number(b.readBigUInt64BE(2)); h = 10; }
      if (mask) h += 4; if (b.length < h + n) return;
      const f = b.subarray(0, h + n); b = b.subarray(h + n);
      if (see && n < 4096 && (f[0] & 15) === 1) { const p = Buffer.from(f.subarray(h)); if (mask) for (let i = 0; i < p.length; i++) p[i] ^= f[h - 4 + (i & 3)]; if (see(p.toString()) === false) continue; }
      out(f);
    }
  };
}
export const frame = (s) => { const p = Buffer.from(s), h = p.length < 126 ? Buffer.from([0x81, p.length]) : Buffer.from([0x81, 126, p.length >> 8, p.length & 255]); return Buffer.concat([h, p]); };
/** 右边只有一页。新开标签会在外面冒出一个窗口，直接告诉 AI 换个做法。 */
export const onePage = (s) => { if (!/"Target\.createTarget"/.test(s)) return null; try { const m = JSON.parse(s); return m.method === 'Target.createTarget' ? JSON.stringify({ id: m.id, ...(m.sessionId ? { sessionId: m.sessionId } : {}), error: { code: -32000, message: 'Only one page is available here. Use browser_navigate instead of opening a new tab.' } }) : null; } catch { return null; } };

export class WebLink {
  constructor({ port, tell, viewers, busy, edge, dir = path.join(DATA, 'browser') }) {
    Object.assign(this, { port, tell, viewers, busy, edge, dir, key: randomUUID(), wants: new Map(), lease: null, all: new Set(), procs: new Set() });
    base = `ws://127.0.0.1:${port}/cdp/${this.key}`;
    try { for (const n of fs.readdirSync(dir)) if (n.startsWith('h-')) fs.rmSync(path.join(dir, n), { recursive: true, force: true }); } catch { /* 上次没删干净的，下次再说 */ }
  }
  /** 界面的答复：ep 是右边浏览器的调试地址，空表示不借。 */
  reply({ id, ep }) { const w = this.wants.get(id); if (!w) return {}; if (typeof ep === 'string' && /^\d{2,5}\/devtools\/browser\/[\w-]{8,64}$/.test(ep)) w.ok(ep); else if (++w.no >= this.viewers()) w.ok(null); return {}; }
  ask(conv) {
    if (!this.viewers()) return null; const l = this.lease; if (l && l.conv !== conv && this.busy(l.conv)) return null;
    const id = randomUUID(); return new Promise((r) => { const t = setTimeout(() => ok(null), 9000), ok = (v) => { clearTimeout(t); this.wants.delete(id); r(v); }; this.wants.set(id, { ok, no: 0 }); this.tell({ t: 'web', op: 'want', id, conv }); });
  }
  async hidden() {
    if (!this.edge) throw new Error('没有找到 Edge'); const dir = path.join(this.dir, 'h-' + randomUUID()); fs.mkdirSync(dir, { recursive: true });
    const p = spawn(this.edge, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=1280,800', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--mute-audio', 'about:blank'], { stdio: 'ignore', windowsHide: true }); this.procs.add(p); let dead = false;
    const off = () => { this.procs.delete(p); killTree(p); let n = 0; const rm = () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { if (++n < 10) setTimeout(rm, 700).unref(); } }; setTimeout(rm, 700).unref(); }; p.on('error', () => dead = true); p.on('exit', () => dead = true);
    for (let i = 0; i < 100 && !dead; i++) { try { const [a, b] = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').trim().split(/\r?\n/); if (b) return { ep: a + b, off }; } catch { /* 还没写好 */ } await new Promise((r) => setTimeout(r, 100)); }
    off(); throw new Error('浏览器没能启动');
  }
  async upgrade(q, sock) {
    sock.on('error', () => {}); sock.on('end', () => sock.destroy()); sock.setNoDelay(true); const m = /^\/cdp\/([\w-]+)\/([^/?]+)\/?$/.exec(q.url || ''), deny = (c, s) => sock.end(`HTTP/1.1 ${c} ${s}\r\nConnection: close\r\n\r\n`);
    // 网页发来的连接一定带 Origin，只放行自己的 Playwright
    if (!m || m[1] !== this.key || q.headers.origin || q.headers.host !== `127.0.0.1:${this.port}` || !q.headers['sec-websocket-key']) return deny(403, 'Forbidden');
    const conv = decodeURIComponent(m[2]); let gone = false, up = null, h = null; const x = { conv, end: () => { sock.destroy(); up?.destroy(); } }; this.all.add(x);
    sock.on('close', () => { gone = true; up?.destroy(); h?.off(); this.all.delete(x); if (this.lease === x) { this.lease = null; this.tell({ t: 'web', op: 'use', conv: null }); } });
    try {
      let ep = await this.ask(conv); if (gone) return; const mine = !!ep;
      if (mine) { const l = this.lease; this.lease = x; l?.end(); this.tell({ t: 'web', op: 'use', conv }); } else { h = await this.hidden(); ep = h.ep; if (gone) return h.off(); }
      const i = ep.indexOf('/'); up = net.connect(Number(ep.slice(0, i)), '127.0.0.1'); up.on('error', () => sock.destroy()); up.on('close', () => sock.destroy()); up.on('end', () => up.destroy()); up.setNoDelay(true);
      up.write(`GET ${ep.slice(i)} HTTP/1.1\r\nHost: 127.0.0.1:${ep.slice(0, i)}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${q.headers['sec-websocket-key']}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      let head = Buffer.alloc(0), open = false; const down = framer((f) => sock.write(f));
      up.on('data', (d) => { if (open) return down(d); head = Buffer.concat([head, d]); const k = head.indexOf('\r\n\r\n'); if (k < 0) return; open = true; sock.write(head.subarray(0, k + 4)); if (head.length > k + 4) down(head.subarray(k + 4)); });
      sock.on('data', framer((f) => up.write(f), mine ? (s) => { const r = onePage(s); if (r) { sock.write(frame(r)); return false; } } : null));
    } catch (e) { console.error('[web]', e.message); this.all.delete(x); if (!gone) deny(502, 'Bad Gateway'); }
  }
  close() { base = null; for (const x of [...this.all]) x.end(); for (const p of this.procs) killTree(p); this.procs.clear(); }
}
