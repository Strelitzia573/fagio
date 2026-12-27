// 同一段对话三家官方软件也能打开。两边同时写会互相盖掉，所以动笔前先看对方是不是正开着。
// 这里只读官方留下的登记和锁，不改动任何东西。
import fs from 'node:fs';
import path from 'node:path';
import { HOME } from './util.mjs';

/** 官方程序会锁住占用标记，别的程序去读就会被系统拒绝。 */
function locked(f) {
  let h; try { h = fs.openSync(f, 'r'); } catch (e) { return e.code === 'EBUSY'; }
  try { fs.readSync(h, Buffer.alloc(1), 0, 1, 0); return false; } catch (e) { return e.code === 'EBUSY'; } finally { fs.closeSync(h); }
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/** 官方给每个会话写着状态。除了空闲都算在用：正在答、等你批准、后台还有活。 */
const working = (j) => !!j.status && j.status !== 'idle';
/** 官方 Claude 里正在跑的对话：会话号 → { since, wait }。我们自己启动的不算。 */
export function running({ mine = [], home = HOME } = {}) {
  const d = path.join(home, '.claude/sessions'), out = new Map(); let l = []; try { l = fs.readdirSync(d).filter((f) => f.endsWith('.json')); } catch { return out; }
  for (const f of l) { let j; try { j = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); } catch { continue; } if (j.sessionId && working(j) && !mine.includes(j.pid) && alive(j.pid)) out.set(j.sessionId, { since: j.statusUpdatedAt || Date.now(), wait: /wait/.test(j.status) }); }
  return out;
}

/** 谁正开着这段对话。没有就返回 null。mine：我们自己启动的进程号，不算。 */
export function holder(provider, native, { mine = [], home = HOME } = {}) {
  if (!native) return null;
  if (provider === 'claude') {
    const d = path.join(home, '.claude/sessions'); let fsx = []; try { fsx = fs.readdirSync(d).filter((f) => f.endsWith('.json')); } catch { return null; }
    for (const f of fsx) { let j; try { j = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); } catch { continue; } if (j.sessionId !== native || mine.includes(j.pid) || !alive(j.pid)) continue; const desk = j.entrypoint === 'claude-desktop', busy = working(j); if (desk && !busy) continue; return { provider, busy, term: !desk }; }      // 桌面版空闲时不碍事：实测它发现内容变了会自己重新载入
    return null;
  }
  const f = provider === 'codex' ? [path.join(home, '.codex/thread-writer-locks', native + '.lock')] : ['antigravity', 'antigravity-cli'].map((a) => path.join(home, '.gemini', a, 'presence', native + '.lock'));
  return f.some(locked) ? { provider, busy: false } : null;
}
