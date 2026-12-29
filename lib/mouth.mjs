import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { killTree } from './util.mjs';
/** Edge 自己会下载、又和语音无关的组件，几百 MB。 */
const BLOAT = ['component_crx_cache', 'ProvenanceData'];
/** 借一个看不见的 Edge 用它的语音。后台说话给它听用 say，它的网页连上来用 attach；闲着够久就关掉。 */
export class VoiceEdge {
  constructor({ edge, dir, url, idle, args = [] }) { Object.assign(this, { edge, dir, url, idle, args, p: null, r: null, wait: [], t: null }); }
  say(o) { const s = `data: ${JSON.stringify(o)}\n\n`; if (this.r) this.r.write(s); else { this.wait.push(s); if (this.wait.length > 600) this.wait.shift(); } }
  on() {
    clearTimeout(this.t); this.t = setTimeout(() => this.off(), this.idle); this.t.unref(); if (this.p || this.r) return true; if (!this.edge) return false;
    for (const d of BLOAT) fs.rmSync(path.join(this.dir, d), { recursive: true, force: true, maxRetries: 0 });
    const p = this.p = spawn(this.edge, ['--headless=new', `--user-data-dir=${this.dir}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-component-update', '--autoplay-policy=no-user-gesture-required', ...this.args, this.url], { stdio: 'ignore', windowsHide: true });
    p.on('error', () => { if (this.p === p) this.p = null; }); p.on('exit', () => { if (this.p === p) this.p = null; }); return true;
  }
  off() { clearTimeout(this.t); const p = this.p; this.p = null; this.r?.write('data: {"op":"bye"}\n\n'); this.r?.end(); this.r = null; this.wait = []; if (p) killTree(p); }
  attach(r) { this.r = r; for (const s of this.wait) r.write(s); this.wait = []; r.on('close', () => { if (this.r === r) this.r = null; }); }
}
