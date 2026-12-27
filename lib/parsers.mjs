// 三家本地记录的只读解析。统一产出：{ meta, msgs:[{role,model,text,meta,ts}], usage:[...] }
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { toolMeta } from '../public/tool.js';
import { bareCmd, clip, oneLine, mapPath } from './util.mjs';
import { picsOf } from './pics.mjs';

const T = (s) => { const n = typeof s === 'number' ? s : Date.parse(s); return Number.isFinite(n) ? n : null; };
const IN = 1500, OUT = 1500;       // 旧对话的操作记录只留个大概，完整内容在原文件里

/** 步骤里的截图等整份读完再存，只留最近的，免得翻旧账时把几百张都存一遍。 */
function shotsLater() {
  const q = [], f = (row, c) => { if (Array.isArray(c) && c.some((x) => /image/i.test(x?.type || ''))) { q.push([row, c]); if (q.length > 60) q.shift(); } };
  f.save = () => { for (const [row, c] of q) { const g = picsOf(c); if (g.length) row.meta.pics = g; } }; return f;
}
/** 按行读大文件；先看行首 240 字节决定要不要解码，避开内嵌图片等超长行。 */
export async function eachLine(file, want, fn) {
  if (file.endsWith('.zst')) {
    const b = zlib.zstdDecompressSync(fs.readFileSync(file));
    let s = 0;
    while (s < b.length) { let e = b.indexOf(10, s); if (e < 0) e = b.length; one(b.subarray(s, e)); s = e + 1; }
    return;
  }
  let rest = [];
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
    let s = 0, e;
    while ((e = chunk.indexOf(10, s)) >= 0) {
      if (rest.length) { rest.push(chunk.subarray(s, e)); one(Buffer.concat(rest)); rest = []; } else one(chunk.subarray(s, e));
      s = e + 1;
    }
    if (s < chunk.length) rest.push(chunk.subarray(s));
  }
  if (rest.length) one(Buffer.concat(rest));
  function one(b) {
    if (b.length < 3 || !want(b.latin1Slice(0, Math.min(240, b.length)))) return;
    let o; try { o = JSON.parse(b.toString('utf8')); } catch { return; }   // 正在写入的半行会被跳过，下次再读
    fn(o);
  }
}

// ───────────── Claude Code ─────────────
const CLAUDE_KEEP = new Set(['user', 'assistant', 'system', 'custom-title', 'ai-title', 'summary']);
export function cleanClaudeUser(t) {
  const cmd = t.match(/<command-name>([\s\S]*?)<\/command-name>/);
  if (cmd) { const a = t.match(/<command-args>([\s\S]*?)<\/command-args>/); return (cmd[1].trim() + ' ' + (a ? a[1].trim() : '')).trim(); }
  if (/^\s*<(local-command-|bash-stdout|bash-stderr|task-notification|side-sessions-event|ci-monitor-event)/.test(t)) return '';
  return t.replace(/<system-reminder[^>]*>[\s\S]*?<\/system-reminder[^>]*>/g, '')
    .replace(/<ide_(opened_file|selection)>[\s\S]*?<\/ide_\1>/g, '')
    .replace(/<\/?pasted_content[^>]*>/g, '').trim();
}
export function toolTitle(name, i = {}) {
  const v = i.description || i.command || i.file_path || i.path || i.pattern || i.query || i.url || i.prompt || i.skill || i.CommandLine || i.Path || i.toolSummary || '';
  return oneLine(typeof v === 'string' ? v : JSON.stringify(v), 110);
}
const resText = (c) => typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => x.text ?? (x.type === 'image' ? '[图片]' : '')).join('\n') : c ? JSON.stringify(c) : '';

export async function parseClaude(file, { usageOnly = false } = {}) {
  const late = shotsLater();
  const r = { meta: { id: path.basename(file, '.jsonl'), cwds: [], compactions: 0 }, msgs: [], usage: [] };
  const use = new Map(), tools = new Map(), texts = new Map(), says = new Map();      // says：官方标成 updates 的进度说明，存在思考块里但照常显示。挂在紧跟着的那一步上，不多占一行，免得对账错位
  let maxCtx = 0, titleC = '', titleA = '';
  await eachLine(file, (h) => { const m = h.match(/^\{"type":"([^"]+)"/); return m ? CLAUDE_KEEP.has(m[1]) : !h.includes('"attachment":{'); }, (o) => {
    if (o.type === 'custom-title') { titleC = o.customTitle || titleC; return; }
    if (o.type === 'ai-title') { titleA = o.aiTitle || titleA; return; }
    if (o.type === 'summary') { titleA ||= o.summary || ''; return; }
    if (!CLAUDE_KEEP.has(o.type)) return;
    const ts = T(o.timestamp);
    if (o.cwd && r.meta.cwds.at(-1) !== o.cwd) r.meta.cwds.push(o.cwd);
    if (ts) { r.meta.created ??= ts; r.meta.updated = ts; }
    if (o.type === 'assistant') {
      const m = o.message || {}, u = m.usage;
      if (u && m.id && m.model !== '<synthetic>') {
        use.set(m.id, { key: 'cl:' + m.id, model: m.model, ts, input: u.input_tokens || 0, cached: u.cache_read_input_tokens || 0, cwrite: u.cache_creation_input_tokens || 0, output: u.output_tokens || 0 });
        if (!o.isSidechain) { r.meta.ctx = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0); maxCtx = Math.max(maxCtx, r.meta.ctx); r.meta.model = m.model; }
      }
      if (usageOnly || o.isSidechain) return;
      for (const b of Array.isArray(m.content) ? m.content : []) {
        if (b.type === 'text' && b.text?.trim()) {
          const last = r.msgs.at(-1);
          if (texts.get(m.id) === last && last) last.text += '\n\n' + b.text;
          else { const x = { role: 'assistant', model: m.model, text: b.text, ts }; r.msgs.push(x); texts.set(m.id, x); }
        } else if (b.type === 'thinking') {
          if (o.thinkingDisplay === 'updates' && b.thinking?.trim()) says.set(m.id, [says.get(m.id), b.thinking.trim()].filter(Boolean).join('\n\n'));
        } else if (b.type === 'tool_use') {
          const x = { role: 'tool', model: m.model, text: toolTitle(b.name, b.input), ts, meta: { ...toolMeta(b.name, b.input, IN), ...(says.has(m.id) ? { say: says.get(m.id) } : {}) } }; says.delete(m.id);
          r.msgs.push(x); tools.set(b.id, x);
        }
      }
      return;
    }
    if (usageOnly || o.isSidechain) return;
    if (o.type === 'system') {
      if (o.subtype === 'compact_boundary') {
        r.meta.compactions++;
        const c = o.compactMetadata || {};
        r.msgs.push({ role: 'event', text: '', ts, meta: { kind: 'compact', trigger: c.trigger, pre: c.preTokens, post: c.postTokens } });
      }
      return;
    }
    const c = o.message?.content;
    if (o.isCompactSummary) {
      const last = r.msgs.at(-1), s = resText(c);
      if (last?.meta?.kind === 'compact') last.text = s; else r.msgs.push({ role: 'event', text: s, ts, meta: { kind: 'compact' } });
      return;
    }
    if (Array.isArray(c)) for (const b of c) if (b.type === 'tool_result') { const x = tools.get(b.tool_use_id); if (x) { x.meta.output = clip(resText(b.content), OUT); if (b.is_error) x.meta.error = true; late(x, b.content); } }
    if (o.isMeta || (o.origin?.kind && o.origin.kind !== 'human')) return;
    const imgs = Array.isArray(c) ? c.filter((b) => b.type === 'image').length : 0;
    let t = cleanClaudeUser(typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '');
    if (/^\[Request interrupted by user/.test(t)) { r.msgs.push({ role: 'event', text: '你中断了这一轮', ts, meta: { kind: 'note' } }); return; }
    if (imgs) t += `${t ? '\n' : ''}[图片 ×${imgs}]`;
    if (t) { const g = imgs ? picsOf(c) : []; r.msgs.push({ role: 'user', text: t, ts, ...(g.length ? { meta: { images: g } } : {}) }); }
  });
  late.save();
  r.usage = [...use.values()];
  r.meta.title = titleC || titleA;
  if (maxCtx > 200000) r.meta.win = 1000000;
  return r;
}

// ───────────── Codex ─────────────
const CODEX_EV = /"type":"(item_completed|token_count|user_message|turn_aborted)"/;
const kindOf = (k) => typeof k === 'string' ? k : k?.type || (k && Object.keys(k)[0]) || '';
/** app-server 的实时事件（camelCase）和 rollout 里的记录（PascalCase）共用这一个转换。 */
export function codexItem(it) {
  const t = (it.type || '').toLowerCase();
  const g = (a, b) => it[a] ?? it[b];
  if (t === 'agentmessage') { const s = it.text ?? (it.content || []).map((c) => c.text || '').join(''); return s.trim() ? { role: 'assistant', text: s } : null; }
  if (t === 'plan') return it.text ? { role: 'assistant', text: it.text } : null;
  if (t === 'commandexecution') {
    const cmd = Array.isArray(it.command) ? it.command.at(-1) : bareCmd(it.command);
    const code = g('exitCode', 'exit_code');
    return { role: 'tool', text: oneLine(cmd, 110), meta: { name: '命令', k: 'run', cmd: clip(cmd, IN), output: clip(g('aggregatedOutput', 'aggregated_output') ?? it.stdout ?? '', OUT), error: code != null && code !== 0 } };
  }
  if (t === 'filechange') {
    const list = Array.isArray(it.changes) ? it.changes : Object.entries(it.changes || {}).map(([p, c]) => ({ path: p, kind: c.type ?? kindOf(c), diff: c.unified_diff ?? c.content ?? '' }));
    return { role: 'tool', text: list.map((c) => c.path.split(/[\\/]/).pop()).join('、'), meta: { name: '改文件', k: 'edit', path: list.length === 1 ? list[0].path : undefined, diff: clip(list.map((c) => `▍${kindOf(c.kind)} ${c.path}\n${c.diff || ''}`).join('\n'), 5000), error: /fail|declin/i.test(it.status || '') } };
  }
  if (t === 'mcptoolcall') return { role: 'tool', text: toolTitle(it.tool, it.arguments || {}), meta: { ...toolMeta(`${it.server}·${it.tool}`, it.arguments, IN), output: clip(resText(it.result?.content ?? it.result ?? it.error?.message ?? ''), OUT), error: !!it.error }, shots: it.result?.content };
  if (t === 'dynamictoolcall') return { role: 'tool', text: toolTitle(it.tool, it.arguments || {}), meta: toolMeta(it.tool, it.arguments, IN) };
  if (t === 'websearch') return { role: 'tool', text: oneLine(it.query || it.action?.query || it.action?.url || '', 110), meta: { name: '搜网页', k: 'web' } };
  if (t === 'contextcompaction') return { role: 'event', text: '', meta: { kind: 'compact' } };
  if (t === 'imageview') return { role: 'tool', text: String(it.path || '').split(/[\\/]/).pop(), meta: { ...toolMeta('Read', { path: it.path }, IN), output: '[图片]' }, shots: [{ type: 'image', path: it.path }] };
  if (t === 'imagegeneration') return { role: 'tool', text: '生成图片', meta: { name: '图片' }, shots: [{ type: 'image', data: it.result, path: g('savedPath', 'saved_path') }] };
  return null;
}
const userText = (content) => (content || []).map((c) => c.text ?? (/image/i.test(c.type) ? '[图片]' : /audio/i.test(c.type) ? '[录音]' : c.name ? '@' + c.name : '')).join('\n').trim();

export async function parseCodex(file, { usageOnly = false } = {}) {
  const late = shotsLater();
  const r = { meta: { cwds: [], compactions: 0 }, msgs: [], usage: [] };
  const seen = new Set(); let model = null, paired = false, lastTotal = -1;
  await eachLine(file, (h) => {
    const m = h.match(/"type":"([^"]+)"/); if (!m) return false;
    return m[1] === 'session_meta' || m[1] === 'turn_context' || m[1] === 'token_usage_record' || (m[1] === 'event_msg' && CODEX_EV.test(h));
  }, (o) => {
    const p = o.payload || {}, ts = T(o.timestamp);
    if (o.type === 'session_meta') {
      if (r.meta.id) return;                            // 分叉的对话会带着上级的 session_meta，只认第一条
      r.meta.id = p.id; r.meta.created = T(p.timestamp) ?? ts; r.meta.cwds.push(p.cwd);
      r.meta.sub = !!(p.source && typeof p.source === 'object') || /subagent|guardian/.test(p.thread_source || '');
      return;
    }
    if (ts) r.meta.updated = ts;
    if (o.type === 'turn_context') { model = p.model || model; r.meta.model = model; r.meta.effort = p.effort; if (p.cwd && r.meta.cwds.at(-1) !== p.cwd) r.meta.cwds.push(p.cwd); return; }
    if (o.type === 'token_usage_record') { addUse(p.usage, 'cx:' + p.response_id, ts); paired = true; return; }
    if (p.type === 'token_count') {
      const u = p.info?.last_token_usage; if (!u) return;
      r.meta.ctx = u.total_tokens; r.meta.win = p.info.model_context_window || r.meta.win;
      const total = p.info.total_token_usage?.total_tokens;
      if (paired) paired = false; else if (total !== lastTotal) addUse(u, `cx:${o.timestamp}:${total}`, ts);
      lastTotal = total; return;
    }
    if (usageOnly) return;
    if (p.type === 'turn_aborted') { r.msgs.push({ role: 'event', text: '这一轮被中断', ts, meta: { kind: 'note' } }); return; }
    if (p.type === 'user_message') { addUser(p.message || '', ts, (p.local_images || []).map((x) => ({ type: 'local_image', path: x }))); return; }
    const it = p.item || {};
    if (it.id) { if (seen.has(it.id)) return; seen.add(it.id); }
    if (it.type === 'UserMessage') { addUser(userText(it.content), ts, it.content); return; }
    const { shots, ...m } = codexItem(it) || {}; if (!m.role) return; if (shots) late(m, shots);
    if (m.meta?.kind === 'compact') r.meta.compactions++;
    r.msgs.push({ ...m, model, ts });
  });
  late.save();
  return r;
  function addUse(u, key, ts) {
    if (!u) return; const c = u.cached_input_tokens || 0, w = u.cache_write_input_tokens || 0;
    r.usage.push({ key, model, ts, input: Math.max(0, (u.input_tokens || 0) - c - w), cached: c, cwrite: w, output: u.output_tokens || 0 });
  }
  function addUser(t, ts, c) {
    t = t.replace(/<ide_(opened_file|selection)>[\s\S]*?<\/ide_\1>/g, '').trim(); const l = r.msgs.at(-1);
    if (t && !(l?.role === 'user' && l.text === t)) { const g = picsOf(c); r.msgs.push({ role: 'user', text: t, ts, ...(g.length ? { meta: { images: g } } : {}) }); }
  }
}

// ───────────── Antigravity ─────────────
/** 最小 protobuf 读取：只取用量记录里需要的几个字段。 */
function pb(b) {
  const out = {}; let i = 0;
  const vi = () => { let r = 0n, s = 0n, x; do { x = b[i++]; if (x === undefined) throw new Error('eof'); r |= BigInt(x & 127) << s; s += 7n; } while (x > 127); return r; };
  while (i < b.length) {
    const t = Number(vi()), f = t >> 3, w = t & 7; let v;
    if (w === 0) v = Number(vi()); else if (w === 1) { v = null; i += 8; } else if (w === 5) { v = null; i += 4; }
    else if (w === 2) { const n = Number(vi()); v = b.subarray(i, i + n); i += n; } else throw new Error('wire');
    out[f] ??= v;
  }
  return out;
}
export function parseAgyUsage(dbFile) {
  const usage = [], meta = {}; if (!fs.existsSync(dbFile)) return { usage, meta };
  const id = path.basename(dbFile, '.db');
  const d = new DatabaseSync(dbFile, { readOnly: true }), when = new Map();
  try {
    // 新版本的用量记录里没有时间，要用同一次调用的编号去步骤表里对
    for (const s of d.prepare('SELECT metadata FROM steps').all()) try { const m = pb(Buffer.from(s.metadata)), k = m[12]?.toString(); if (k && !when.has(k)) when.set(k, pb(m[1])[1] * 1000); } catch { /* 跳过 */ }
    let near = null;
    for (const row of d.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx').all()) {
      try {
        const o = pb(Buffer.from(row.data)), g = pb(o[1]), u = pb(g[4]);
        const t = g[9] && pb(g[9]), at = t?.[4] && pb(t[4])[1], w = t?.[10] && pb(t[10]);
        const model = g[19] ? g[19].toString() : null;
        const x = { key: `ag:${u[11] ? u[11].toString() : id + ':' + row.idx}`,   // 用官方回复编号，复制或分叉出来的对话不会重复计数
          model, ts: near = when.get(o[4]?.toString()) ?? (at ? at * 1000 : near), input: u[2] || 0, cached: u[5] || 0, cwrite: 0, output: u[3] || 0 };
        usage.push(x); meta.ctx = x.input + x.cached + x.output; meta.model = model; if (w?.[4]) meta.win = w[4];
      } catch { /* 单条格式不认识就跳过 */ }
    }
  } finally { d.close(); }
  return { usage, meta };
}
export async function parseAgy(file) {     // file = brain/<id>/.system_generated/logs/transcript_full.jsonl
  const dir = path.resolve(file, '../../..'), id = path.basename(dir);
  const { usage, meta } = parseAgyUsage(path.join(path.resolve(dir, '../..'), 'conversations', id + '.db'));
  const r = { meta: { ...meta, id, cwds: [], compactions: 0 }, msgs: [], usage }; let open = [];
  await eachLine(file, () => true, (o) => {
    const ts = T(o.created_at); if (ts) { r.meta.created ??= ts; r.meta.updated = ts; }
    const c = o.content || '';
    if (o.type === 'USER_INPUT') { const m = c.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/); const t = (m ? m[1] : c).trim(); if (t) r.msgs.push({ role: 'user', text: t, ts }); open = []; return; }
    if (o.type === 'PLANNER_RESPONSE') {
      const model = o.model || r.meta.model; if (o.model) r.meta.model = o.model;
      if (c.trim()) r.msgs.push({ role: 'assistant', model, text: c, ts });
      open = [];
      for (const t of o.tool_calls || []) {
        const a = t.args || {}; if (t.name === 'update_focus') { open.push(null); continue; }
        const x = { role: 'tool', model, text: toolTitle(t.name, a), ts, meta: toolMeta(t.name, a, IN) }; r.msgs.push(x); open.push(x);
      }
      return;
    }
    if (o.type === 'CHECKPOINT') { r.meta.compactions++; r.msgs.push({ role: 'event', text: c, ts, meta: { kind: 'compact' } }); return; }
    if (o.source === 'MODEL' && o.status !== 'RUNNING') { const x = open.shift(); if (x && !x.meta.output) x.meta.output = clip(c, OUT); }
  });
  return r;
}
export { mapPath };
