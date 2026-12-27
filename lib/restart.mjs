// 换新版：等所有对话都答完再重启后台，不弹窗口。用法：node lib/restart.mjs（要从后台之外启动，否则会跟着旧后台一起结束）
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ROOT, loadConfig } from './util.mjs';

const port = Number(process.env.PORT) || loadConfig().port, B = `http://127.0.0.1:${port}`, wait = (ms) => new Promise((r) => setTimeout(r, ms)), log = (s) => fs.appendFileSync(path.join(DATA, 'restart.log'), `${new Date().toLocaleString()} ${s}\n`), convs = () => fetch(B + '/api/convs').then((r) => r.json());
const owner = () => { try { return Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue).OwningProcess`], { windowsHide: true }).toString().trim()) || 0; } catch { return 0; } };
const old = owner(); log(`开始等待 ${old}`); let calm = 0;
for (let i = 0; i < 1200 && calm < 3; i++) { await wait(2000); try { calm = (await convs()).some((c) => c.busy || c.bg || c.asking) ? 0 : calm + 1; } catch { break; } }
if (calm < 3 && owner()) { log('一直在忙，没有换'); process.exit(0); }
if (old && owner() === old) { process.kill(old); await wait(1500); }
if (!owner()) spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.mjs'], { cwd: ROOT, detached: true, windowsHide: true, stdio: 'ignore', env: { ...process.env, FAGIO_AUTOEXIT: '3' } }).unref();
for (let i = 0; i < 40; i++) { await wait(500); if (await convs().then(() => 1, () => 0)) { log(`新后台已启动 ${owner()}`); process.exit(0); } } log('新后台没起来，双击 Fagio 会自己再开'); process.exit(1);
