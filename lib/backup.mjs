// 每天给对话存一份备份，只留最近几份。单独一个线程，聊天不会卡。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { DatabaseSync, backup } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
const NAME = /^hub-\d{8}\.db$/;
export const backups = (dir) => { try { return fs.readdirSync(dir).filter((f) => NAME.test(f)).sort().map((f) => ({ file: path.join(dir, f), at: fs.statSync(path.join(dir, f)).mtimeMs, size: fs.statSync(path.join(dir, f)).size })); } catch { return []; } };
/** 上一份不到 20 小时就不存。存好、能打开、对话数对得上，才换掉旧的。 */
export function backupNow({ src, dir, keep = 3, force = false }) {
  const last = backups(dir).at(-1); if (!force && last && Date.now() - last.at < 20 * 36e5) return Promise.resolve(null);
  return new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { src, dir, keep } }); let r; w.on('message', (m) => { r = m; }); w.on('error', no); w.on('exit', () => r?.file ? ok(r) : no(new Error(r?.error || '备份没有完成'))); });
}
if (!isMainThread && workerData?.src && workerData.dir) {
  const { src, dir, keep } = workerData, d = new Date(), n = `hub-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.db`, file = path.join(dir, n), tmp = file + '.tmp';
  try {
    fs.mkdirSync(dir, { recursive: true }); fs.rmSync(tmp, { force: true }); const db = new DatabaseSync(src, { readOnly: true }); db.exec('PRAGMA busy_timeout=15000'); const count = (x) => x.prepare('SELECT count(*) n FROM conv').get().n, was = count(db);
    await backup(db, tmp, { rate: 1e6 }); db.close(); const c = new DatabaseSync(tmp); c.exec('PRAGMA journal_mode=DELETE'); const now = count(c); c.close(); if (now < was) throw new Error(`备份里只有 ${now} 段对话，应有 ${was} 段`);
    fs.renameSync(tmp, file); const cfg = path.join(path.dirname(src), 'config.json'); if (fs.existsSync(cfg)) fs.copyFileSync(cfg, path.join(dir, 'config.json'));
    for (const b of backups(dir).slice(0, -keep)) fs.rmSync(b.file, { force: true }); parentPort.postMessage({ file, convs: now });
  } catch (e) { fs.rmSync(tmp, { force: true }); parentPort.postMessage({ error: e.message }); }
}
