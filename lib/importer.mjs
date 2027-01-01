// 后台线程：把三家本地对话的文字和用量读进自己的库。原文件只读，不改动。写库只有这一个线程（外加主线程记实时消息）。
import { parentPort, isMainThread } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDB, tx } from './db.mjs';
import { HOME, PROVIDERS, mapPath, projectOf, oneLine, clip, shortTitle, textWidth, titleFrom } from './util.mjs';
import { parseClaude, parseCodex, parseAgy } from './parsers.mjs';

const enc = (p) => p.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
export const isSubagentText = (t) => /^\s*\[Subagent(?::[^\]]*)?\]/i.test(t || '');
const walk = (d, ok, out = []) => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return out; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, ok, out); else if (ok(p)) out.push(p); } return out; };

export function listSources(home = HOME, only = '') {
  const out = [], on = (p) => !only || only === p;
  if (on('claude')) for (const p of walk(path.join(home, '.claude/projects'), (f) => f.endsWith('.jsonl'))) {
    const rel = path.relative(path.join(home, '.claude/projects'), p).split(path.sep);
    if (rel.length === 2) out.push({ provider: 'claude', path: p, dir: rel[0] });
    else if (/^agent-/.test(rel.at(-1))) out.push({ provider: 'claude', path: p, sub: rel[1] });
  }
  if (on('codex')) for (const d of ['sessions', 'archived_sessions']) for (const p of walk(path.join(home, '.codex', d), (f) => /rollout-.*\.jsonl(\.zst)?$/.test(f))) out.push({ provider: 'codex', path: p });
  if (on('agy')) for (const a of ['antigravity', 'antigravity-cli']) {
    const b = path.join(home, '.gemini', a, 'brain'); let ids = []; try { ids = fs.readdirSync(b); } catch {}
    for (const id of ids) { const l = path.join(b, id, '.system_generated/logs'); const f = ['transcript_full.jsonl', 'transcript.jsonl'].map((n) => path.join(l, n)).find((x) => fs.existsSync(x)); if (f) out.push({ provider: 'agy', path: f }); }
  }
  return out;
}
export function loadTitles(home = HOME) {
  const t = { codex: new Map(), agy: new Map(), kids: new Set() };
  const q = (f, sql, fn) => { if (!fs.existsSync(f)) return; let d; try { d = new DatabaseSync(f, { readOnly: true }); d.exec('PRAGMA busy_timeout=3000'); for (const r of d.prepare(sql).all()) fn(r); } catch {} finally { d?.close(); } };
  q(path.join(home, '.codex/state_5.sqlite'), `SELECT t.id, COALESCE(NULLIF(t.name,''), t.title) title, p.name project FROM threads t LEFT JOIN projects p ON p.id=t.project_id`, (r) => t.codex.set(r.id, r));
  for (const a of ['antigravity', 'antigravity-cli']) q(path.join(home, '.gemini', a, 'conversation_summaries.db'), 'SELECT conversation_id id, title FROM conversation_summaries', (r) => t.agy.set(r.id, r));
  for (const a of ['antigravity', 'antigravity-cli']) q(path.join(home, '.gemini', a, 'conversation_summaries.db'), `SELECT conversation_id id FROM conversation_summaries WHERE COALESCE(parent_conversation_id,'')<>''`, (r) => t.kids.add(r.id));
  return t;
}

export class Importer {
  constructor(db, home = HOME) {
    this.db = db; this.home = home;
    this.q = {
      file: db.prepare('SELECT size, mtime FROM files WHERE path=?'),
      setFile: db.prepare('INSERT INTO files(path,size,mtime,err) VALUES(?,?,?,?) ON CONFLICT(path) DO UPDATE SET size=excluded.size, mtime=excluded.mtime, err=excluded.err'),
      bound: db.prepare('SELECT b.conv, c.project FROM bind b JOIN conv c ON c.id=b.conv WHERE b.provider=? AND b.native=?'),
      use: db.prepare(`INSERT INTO usage(key,provider,model,ts,day,native,project,input,cached,cwrite,output) VALUES(?,?,?,?,date(?/1000,'unixepoch','localtime'),?,?,?,?,?,?)
        ON CONFLICT(key) DO UPDATE SET output=max(output,excluded.output), input=excluded.input, cached=excluded.cached, cwrite=excluded.cwrite`),
      // 用户手动改过的标题、项目和归档状态不会被重新导入覆盖
      conv: db.prepare(`INSERT INTO conv(id,title,cwd,project,area,model,effort,created,updated,src_provider,src_id,src_path,src_size,msgs,ctx,win,compactions,hidden)
        VALUES($id,$title,$cwd,$project,$area,$model,$effort,$created,$updated,$area,$sid,$path,$size,$msgs,$ctx,$win,$comp,$hidden)
        ON CONFLICT(id) DO UPDATE SET title=CASE WHEN conv.named THEN conv.title ELSE excluded.title END, cwd=excluded.cwd, project=CASE WHEN conv.named=2 OR excluded.project='Codex 临时对话' THEN conv.project ELSE excluded.project END, model=excluded.model, effort=excluded.effort, updated=excluded.updated,
          src_path=excluded.src_path, src_size=excluded.src_size, msgs=excluded.msgs, ctx=excluded.ctx, win=COALESCE(excluded.win,conv.win), compactions=excluded.compactions, hidden=CASE WHEN conv.hidden=2 THEN 2 ELSE excluded.hidden END`),
      row: db.prepare('SELECT text, ts, role FROM msg WHERE conv=? AND seq=?'), max: db.prepare('SELECT COALESCE(max(seq),0) n FROM msg WHERE conv=?'),
      delMsg: db.prepare('DELETE FROM msg WHERE conv=? AND seq>=?'),
      msg: db.prepare('INSERT INTO msg(conv,seq,role,provider,model,text,meta,ts) VALUES(?,?,?,?,?,?,?,?)'),
    };
  }
  /** 旧对话多半只是在末尾变长，前面对得上就只补后面，不整段重写。 */
  saveMsgs(cid, provider, msgs) {
    const n = this.q.max.get(cid).n; let from = 1;
    const at = Math.min(n, msgs.length) - 60;
    if (at > 0) { const o = this.q.row.get(cid, at), w = msgs[at - 1]; if (o && o.text === w.text && o.role === w.role && (o.ts ?? null) === (w.ts ?? null)) from = at + 1; }
    this.q.delMsg.run(cid, from);
    for (let i = from - 1; i < msgs.length; i++) { const m = msgs[i]; this.q.msg.run(cid, i + 1, m.role, provider, m.model ?? null, m.text, m.meta ? JSON.stringify(m.meta) : null, m.ts ?? null); }
  }
  async one(s, titles) {
    const st = fs.statSync(s.path); let size = st.size, mt = Math.floor(st.mtimeMs);
    const usageOnly = !!s.sub || !!s.usageOnly;
    const r = s.provider === 'claude' ? await parseClaude(s.path, { usageOnly }) : s.provider === 'codex' ? await parseCodex(s.path, { usageOnly }) : await parseAgy(s.path);
    const id = s.sub || r.meta.id; if (!id) { this.q.setFile.run(s.path, size, mt, 'no-id'); return; }
    const b = this.q.bound.get(s.provider, id), t = titles[s.provider]?.get(id);
    const cwds = [...new Set(r.meta.cwds.map(mapPath).filter(Boolean))];
    // Claude 续接旧对话要求工作目录和存放文件夹对得上，所以优先选能对上的那个
    const cwd = (s.dir && cwds.find((c) => enc(c) === s.dir.toLowerCase() && fs.existsSync(c))) || cwds.findLast((c) => fs.existsSync(c)) || cwds.at(-1) || null;
    const project = b?.project || t?.project || (s.provider === 'agy' ? 'Antigravity 对话' : projectOf(cwd));
    for (const m of r.msgs) m.text = clip(m.text, m.role === 'event' ? 20000 : 60000);
    tx(this.db, () => {
      for (const u of r.usage) { const ts = u.ts ?? r.meta.updated ?? mt; this.q.use.run(u.key, s.provider, u.model ?? r.meta.model ?? null, ts, ts, id, project, u.input, u.cached, u.cwrite, u.output); }
      // 反重力续聊用的复制品（antigravity-cli 里和桌面版同编号的）只算用量，对话以桌面版原件为准
      const copy = s.provider === 'agy' && s.path.includes('antigravity-cli') && fs.existsSync(path.join(this.home, '.gemini/antigravity/conversations', id + '.db'));
      if (!b && !copy && !usageOnly && !r.meta.sub) {
        const cid = `${s.provider}:${id}`, first = r.msgs.find((m) => m.role === 'user' && !/^\/(usage|compact)\s*$/.test(m.text));
        const real = !!first && r.msgs.some((m) => m.role === 'assistant');
        const own = [r.meta.title, t?.title].find((x) => x && !/^\s*<|^Conversation [0-9a-f-]{8}|^(侧边对话|你好|hi)$|^The user (opened|selected)|^\/goal/i.test(x)), title = own && textWidth(own) <= 28 ? oneLine(own, 60) : ([r.meta.title, t?.title].includes('侧边对话') ? '侧聊：' + titleFrom(r.msgs.filter((m) => m.role === 'user').slice(-6).reverse().map((m) => m.text)) : own ? shortTitle(own) : titleFrom(r.msgs.filter((m) => m.role === 'user').slice(0, 12).map((m) => m.text))) || '（空对话）';
        const inner = titles.kids?.has(id) || /^guardian review/i.test(own || '') || isSubagentText(first?.text) || r.msgs.length < 6 && /^\[(System|User)\]\s/.test(first?.text || '');      // 系统或别的 AI 开的子线程
        this.q.conv.run({ $id: cid, $title: title, $cwd: cwd, $project: project, $area: s.provider, $model: r.meta.model ?? null, $effort: r.meta.effort ?? null,
          $created: r.meta.created ?? mt, $updated: r.meta.updated ?? mt, $sid: id, $path: s.path, $size: size, $msgs: r.msgs.length, $ctx: r.meta.ctx ?? null, $win: r.meta.win ?? null, $comp: r.meta.compactions, $hidden: real && !inner ? 0 : 1 });
        this.saveMsgs(cid, s.provider, r.msgs);
      }
      this.q.setFile.run(s.path, size, mt, null);
    });
    return { msgs: r.msgs, size, mt, conv: b?.conv || `${s.provider}:${id}`, bound: !!b, model: r.meta.model, ctx: r.meta.ctx, win: r.meta.win };
  }
  /** 上次同步之后，原生会话里多出来的内容。 */
  static fresh(msgs, mark) { if (!mark) return []; const k = msgs[mark.n - 1]; return mark.n === 0 || k && (k.ts ?? null) === (mark.ts ?? null) ? msgs.slice(mark.n) : mark.ts ? msgs.filter((m) => m.ts > mark.ts) : []; }
  /** Codex 每次新开都会建一个带日期的文件夹。反复在同一个里聊的，说明是正经项目，单独列出来。 */
  promote() {
    for (const g of this.db.prepare(`SELECT cwd, count(*) n FROM conv WHERE project='Codex 临时对话' AND hidden<>1 AND cwd IS NOT NULL GROUP BY cwd HAVING n>=3`).all()) {
      const name = path.basename(g.cwd); tx(this.db, () => { this.db.prepare(`UPDATE usage SET project=? WHERE project='Codex 临时对话' AND native IN (SELECT src_id FROM conv WHERE cwd=?)`).run(name, g.cwd); this.db.prepare(`UPDATE conv SET project=? WHERE project='Codex 临时对话' AND cwd=?`).run(name, g.cwd); });
    }
  }
  async scan(progress = () => {}, only = '', seen = () => {}) {
    const all = listSources(this.home, only), titles = this.titles = loadTitles(this.home); const todo = []; let bytes = 0;
    for (const s of all) { try { const st = fs.statSync(s.path), f = this.q.file.get(s.path); if (!f || f.size !== st.size || f.mtime !== Math.floor(st.mtimeMs)) { todo.push(s); s.size = st.size; bytes += st.size; } } catch {} }
    let done = 0, errors = 0;
    for (const [i, s] of todo.entries()) {
      progress({ files: todo.length, i, pct: bytes ? done / bytes : 1 });
      try { const o = await this.one(s, titles); if (o && !s.sub) seen(o); } catch (e) { errors++; try { this.q.setFile.run(s.path, 0, 0, String(e.message).slice(0, 300)); } catch {} }
      done += s.size;
    }
    if (!only || only === 'codex') this.promote();
    return { total: all.length, updated: todo.length, errors };
  }
}

if (!isMainThread && parentPort) {
  const db = openDB(), imp = new Importer(db); let chain = Promise.resolve();
  parentPort.on('message', (m) => {
    chain = chain.then(async () => {
      if (m.cmd === 'scan') for (const only of ['agy', 'claude', 'codex']) {
        let last = 0; const r = await imp.scan((p) => { if (Date.now() - last > 200) { last = Date.now(); parentPort.postMessage({ t: 'progress', only, ...p }); } }, only, (o) => { if (m.quiet || o.bound) parentPort.postMessage({ t: 'touched', conv: o.conv, bound: o.bound }); });
        parentPort.postMessage({ t: 'scanned', only, ...r }); if (only === PROVIDERS.at(-1) || only === 'codex') db.exec('PRAGMA incremental_vacuum(2000); PRAGMA wal_checkpoint(TRUNCATE);');
      }
      if (m.cmd === 'sync') {
        const s = m.path && listSources(undefined, m.provider).find((x) => path.resolve(x.path) === path.resolve(m.path)) || { provider: m.provider, path: m.path }, o = await imp.one(s, imp.titles ||= loadTitles()), k = o?.msgs.at(-1);
        parentPort.postMessage({ t: 'reply', id: m.id, r: o && { mark: { n: o.msgs.length, ts: k?.ts ?? null, size: o.size, mt: o.mt }, rows: Importer.fresh(o.msgs, m.mark), model: o.model, ctx: o.ctx, win: o.win } });
      }
      if (m.cmd === 'close') { db.close(); parentPort.postMessage({ t: 'closed' }); parentPort.close(); }
    }).catch((e) => { if (m.id) parentPort.postMessage({ t: 'reply', id: m.id, r: null }); parentPort.postMessage({ t: 'error', error: String(e.message), conv: m.conv }); });
  });
}
