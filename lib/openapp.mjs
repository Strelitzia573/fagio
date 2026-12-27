// 在官方软件里打开同一段对话。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { cleanEnv, HOME } from './util.mjs';

const run = (f, a, x = {}) => new Promise((ok, no) => { const p = spawn(f, a, { detached: true, stdio: 'ignore', ...x }); p.on('error', no); p.on('spawn', () => { p.unref(); ok(); }); });
const link = (u) => run('explorer.exe', [u]);

/** Claude 桌面版给每段对话另编了号，从它自己的记录里按原编号找。 */
export function desktopId(native, root = path.join(process.env.APPDATA || path.join(HOME, 'AppData/Roaming'), 'Claude/claude-code-sessions')) {
  let hit = null; const walk = (d, n) => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { if (hit) return; const f = path.join(d, e.name); if (e.isDirectory()) { if (n < 4) walk(f, n + 1); } else if (e.name.endsWith('.json')) try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j.cliSessionId === native && /^local_[\w-]+$/.test(j.sessionId || '')) hit = j.sessionId; } catch { /* 正在写，跳过 */ } } };
  walk(root, 0); return hit;
}
export async function openApp({ provider, native, dir, bin }) {
  if (!/^[\w-]+$/.test(native)) throw new Error('对话编号不对');
  if (provider === 'codex') return link(`codex://threads/${native}`);
  if (provider === 'agy') return link('antigravity://open');
  const id = desktopId(native); if (id) return link(`claude://claude.ai/epitaxy/${id}`);
  if (!bin || !fs.existsSync(bin)) throw new Error('没有找到 Claude Code 程序，请到设置里检查安装状态');
  // 官方命令要求有真正的命令行窗口，所以最小化开一个，它交给桌面版之后会自己关掉
  await run('cmd.exe', ['/d', '/s', '/c', `"start "Claude" /min "${bin}" --desktop --resume ${native}"`], { cwd: dir || HOME, env: cleanEnv(), windowsHide: true, windowsVerbatimArguments: true });
  for (let i = 0; i < 24; i++) { await new Promise((r) => setTimeout(r, 500)); if (desktopId(native)) return; }
  throw new Error('Claude 桌面版没有接到这段对话。可以在它的输入框里打 /resume，再从列表里选');
}
