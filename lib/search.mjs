// 只读线程：全文搜索要扫很多字，不能占住主线程，否则正在输出的回复会卡。
import { parentPort } from 'node:worker_threads';
import { openDB } from './db.mjs';
const db = openDB(undefined, { readOnly: true });
const q = db.prepare(`SELECT c.id, c.title, c.project, c.area, m.seq, m.role, substr(m.text, max(1, instr(lower(m.text), lower(?1))-40), 130) snip FROM msg m JOIN conv c ON c.id=m.conv
  WHERE m.role IN ('user','assistant') AND m.text LIKE ?2 ESCAPE '\\' AND c.hidden<>1 AND (c.taken_size IS NULL OR c.taken_size<>c.msgs) ORDER BY m.ts DESC LIMIT 60`);
const t = db.prepare(`SELECT id, title, project, area FROM conv WHERE title LIKE ?1 ESCAPE '\\' AND hidden<>1 AND (taken_size IS NULL OR taken_size<>msgs) ORDER BY updated DESC LIMIT 12`);
const one = db.prepare(`SELECT seq FROM msg WHERE conv=?1 AND role IN ('user','assistant') AND text LIKE ?2 ESCAPE '\\' ORDER BY seq`);
parentPort.on('message', (m) => { try { const like = '%' + m.q.replace(/[\\%_]/g, '\\$&') + '%'; if (m.conv) return parentPort.postMessage({ id: m.id, rows: one.all(m.conv, like).map((x) => x.seq) }); const titles = t.all(like), ids = new Set(titles.map((x) => x.id)); parentPort.postMessage({ id: m.id, rows: [...titles.map((x) => ({ ...x, snip: '' })), ...q.all(m.q, like).filter((x) => !ids.has(x.id) || x.snip)] }); } catch (e) { parentPort.postMessage({ id: m.id, error: e.message }); } });
