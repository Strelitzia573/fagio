// 找三家官方程序。只调用原版可执行文件，不读取、不搬运任何登录凭证。
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { HOME, cleanEnv } from './util.mjs';

const run = (bin, args, ms = 15000) => new Promise((r) => execFile(bin, args, { timeout: ms, windowsHide: true, env: cleanEnv() }, (e, so, se) => r({ ok: !e, out: String(so || '').trim(), err: String(se || e?.message || '').trim() })));
const ls = (d) => { try { return fs.readdirSync(d).map((n) => path.join(d, n)); } catch { return []; } };
const onPath = (n) => (process.env.PATH || '').split(path.delimiter).flatMap((d) => [path.join(d, n + '.exe')]).filter((f) => { try { return fs.existsSync(f); } catch { return false; } });
const ver = (s) => (s.match(/\d+(\.\d+)+/) || ['0'])[0].split('.').map(Number);
const cmp = (a, b) => { for (let i = 0; i < 4; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); return 0; };

async function candidates(p) {
  const L = process.env.LOCALAPPDATA || path.join(HOME, 'AppData/Local'), R = process.env.APPDATA || path.join(HOME, 'AppData/Roaming');
  if (p === 'claude') {
    // 桌面版是商店应用，程序目录从应用外面看会在 Packages 下面，两处都找
    const roots = [path.join(R, 'Claude/claude-code'), ...ls(path.join(L, 'Packages')).filter((d) => /[\\/]Claude_/.test(d)).map((d) => path.join(d, 'LocalCache/Roaming/Claude/claude-code'))];
    return [...onPath('claude'), path.join(HOME, '.local/bin/claude.exe'), ...roots.flatMap(ls).flatMap((d) => [path.join(d, 'claude.exe'), ...ls(d).map((x) => path.join(x, 'claude.exe'))])];
  }
  if (p === 'codex') {
    const a = await run('powershell.exe', ['-NoProfile', '-Command', '(Get-AppxPackage OpenAI.Codex).InstallLocation']);
    return [...onPath('codex'), ...a.out.split(/\r?\n/).filter(Boolean).map((d) => path.join(d.trim(), 'app/resources/codex.exe')), ...ls(path.join(L, 'OpenAI/Codex/bin')).map((d) => path.join(d, 'codex.exe'))];
  }
  return [...onPath('agy'), path.join(L, 'agy/bin/agy.exe'), path.join(L, 'agy/agy.exe'), path.join(L, 'Programs/agy/agy.exe'), path.join(L, 'Antigravity/bin/agy.exe'), path.join(HOME, '.local/bin/agy.exe'), path.join(HOME, '.gemini/antigravity-cli/bin/agy.exe')];
}
/** 反重力的命令行版只在终端里用时才自己更新，这里替它跑官方的更新命令。另外两家跟着桌面版更新。 */
export const updateAgy = (bin) => run(bin, ['update'], 180000);
export async function detect(p, override) {
  const list = override ? [override] : [...new Set((await candidates(p)).map((f) => path.normalize(f)))].filter((f) => fs.existsSync(f));
  const found = (await Promise.all(list.map(async (bin) => { const v = await run(bin, ['--version']); return v.ok ? { bin, version: (v.out.match(/\d+(\.\d+)+\S*/) || [v.out])[0] } : null; }))).filter(Boolean);
  found.sort((a, b) => cmp(ver(b.version), ver(a.version)));
  if (!found.length) return { installed: false, login: false };
  const r = { installed: true, ...found[0] };
  if (p === 'claude') { const s = await run(r.bin, ['auth', 'status']); try { const j = JSON.parse(s.out); r.login = !!j.loggedIn; r.plan = j.subscriptionType; } catch { r.login = false; } }
  if (p === 'codex') { const s = await run(r.bin, ['login', 'status']); r.login = /Logged in/i.test(s.out + s.err); }
  if (p === 'agy') r.login = (await run(r.bin, ['login', '--status'])).ok;
  return r;
}
