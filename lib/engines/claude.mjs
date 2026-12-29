// Claude Code：每个对话一个原版 `claude -p`，双向流式 JSON（和官方 SDK 用的是同一套入口）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { randomUUID } from 'node:crypto';
import { cleanEnv, clip, DATA, endSoft, HOME, killTree } from '../util.mjs';
import { toolTitle } from '../parsers.mjs';
import { picsOf } from '../pics.mjs';
import { fileURLToPath } from 'node:url';
import { toolServers } from '../tools.mjs';
import { steps, toolMeta } from '../../public/tool.js';

const PLAN = 'mcp__switchboard__update_plan', MCP = (cfg, conv) => JSON.stringify({ mcpServers: { ...Object.fromEntries(Object.entries(toolServers(cfg, conv)).map(([k, v]) => [k, { type: 'stdio', ...v }])), switchboard: { type: 'stdio', command: process.execPath, args: [fileURLToPath(new URL('../plan-mcp.mjs', import.meta.url))] } } });

const pics = (l) => l.map((f) => ({ type: 'image', source: { type: 'base64', media_type: { '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' }[path.extname(f)] || 'image/jpeg', data: fs.readFileSync(f).toString('base64') } }));
const MODE = { ask: 'manual', edit: 'acceptEdits', full: 'auto' };
const IDLE = 90 * 1000, BGMAX = 2 * 3600e3, str = (x) => typeof x === 'string' ? x : x == null ? '' : JSON.stringify(x);
/** 官方把最新一代写成 opus、sonnet 这样的简称，换算成完整编号，才能和旧对话里记的对上。 */
const fullId = (m) => m.value === 'default' || m.value.startsWith('claude-') || !/^[A-Z][a-z]+ \d/.test(m.displayName || '') ? m.value : 'claude-' + m.displayName.toLowerCase().replace(/[ .]+/g, '-');
/** 官方文档写的各模型默认档位（接口里不给）。 */
export const defEffort = (id) => { const m = id?.match(/(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2}))?(?!\d)/); if (!m) return 'high'; const v = +m[2] + (+m[3] || 0) / 10; return v >= (m[1] === 'fable' ? 5.2 : 5.5) ? 'medium' : m[1] === 'opus' && v === 4.7 ? 'xhigh' : 'high'; };
const resText = (c) => typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => x.text ?? (x.type === 'image' ? '[图片]' : '')).join('\n') : '';

export const ownNote = (conv, f) => { if (typeof f !== 'string') return false; const p = path.resolve(f).toLowerCase(), root = path.resolve(DATA, 'handoff').toLowerCase(), n = conv.replace(/[^\w-]/g, '_').toLowerCase(); return p === path.join(root, n + '.md') || path.dirname(p) === path.join(root, 'sent') && path.basename(p).startsWith(n + '_'); };
export class Claude {
  constructor({ bin, config, env = {} }) { Object.assign(this, { bin, config, env, s: new Map(), asks: new Map(), dying: new Set() }); }
  async open({ conv, native, fork, at, cwd, model, effort, perm = 'edit', emit, rules = '', bare }) {
    let s = this.s.get(conv); const key = [effort || '', cwd, rules, this.config().autoCompact.claude, JSON.stringify(this.config().tools || {})].join('|');
    if (s && s.key !== key && !s.busy && !s.bg.length) { this.kill(conv); native = s.native || native; fork = null; s = null; }
    if (s) { s.emit = emit; if ((s.model || '') !== (model || '')) { await this.ctl(s, { subtype: 'set_model', model: model || 'default' }); s.model = model; } if (s.perm !== perm) { await this.ctl(s, { subtype: 'set_permission_mode', mode: MODE[perm] }); s.perm = perm; } return { native: s.native }; }
    const sid = native || randomUUID();
    const a = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--replay-user-messages', '--permission-prompt-tool', 'stdio', '--permission-mode', MODE[perm]];
    if (native) a.push('--resume', native); else if (fork) a.push('--resume', fork, '--fork-session', '--session-id', sid, ...(at ? ['--resume-session-at', at] : [])); else a.push('--session-id', sid);
    if (!bare) a.push(this.config().tools?.chrome ? '--chrome' : '--no-chrome', '--mcp-config', MCP(this.config(), conv), '--allowedTools', PLAN); else a.push('--no-chrome'); if (rules) a.push('--append-system-prompt', rules);
    if (model) a.push('--model', model); if (effort) a.push('--effort', effort);
    const n = this.config().autoCompact.claude; if (n) a.push('--autocompact', String(Math.max(100000, n)));
    const p = spawn(this.bin, a, { cwd: cwd || HOME, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: cleanEnv(this.env) });
    s = { p, key, emit, native: sid, model, perm, busy: false, n: 0, wait: new Map(), tools: new Map(), err: '', win: null, bg: [], at: Date.now() }; this.s.set(conv, s);
    p.stdin.on('error', () => {}); p.stderr.on('data', (d) => { s.err = (s.err + d).slice(-2000); });
    const dead = (why) => { for (const w of s.wait.values()) w.rej(new Error(why)); s.wait.clear(); for (const [k, a] of this.asks) if (a.s === s) this.asks.delete(k); clearTimeout(s.idle); if (s.bg.length && this.s.get(conv) === s) s.emit({ t: 'bg', tasks: s.bg = [] }); if (this.s.get(conv) === s) this.s.delete(conv); if (s.busy) { s.busy = false; s.emit({ t: 'done', status: 'failed', error: why }); } };
    p.on('error', (e) => dead('Claude Code 启动失败：' + e.message)); p.on('exit', (c) => dead(`Claude Code 退出（${c}）${s.err ? '：' + s.err.trim().slice(-500) : ''}`));
    readline.createInterface({ input: p.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return; } this.on(conv, s, m); });
    try { s.init = await this.ctl(s, { subtype: 'initialize', hooks: null }); } catch (e) { this.kill(conv); throw e; }
    this.touch(conv, s);
    return { native: sid };
  }
  /** 我们自己启动的进程号，判断“别处是否开着”时要排除。 */
  pids() { return [...[...this.s.values()].map((s) => s.p), ...this.dying].filter((p) => p.exitCode === null).map((p) => p.pid); }
  send(s, o) { s.p.stdin.write(JSON.stringify(o) + '\n'); }
  async setPerm(conv, perm) { const s = this.s.get(conv); if (!s || s.perm === perm) return; await this.ctl(s, { subtype: 'set_permission_mode', mode: MODE[perm] }, 8000); s.perm = perm; }
  ctl(s, request, ms = 60000) { return new Promise((res, rej) => { const id = 'sb' + ++s.n, tm = setTimeout(() => { if (s.wait.delete(id)) rej(new Error('Claude Code 没有回应')); }, ms), end = (f) => (x) => { clearTimeout(tm); f(x); }; s.wait.set(id, { res: end(res), rej: end(rej) }); this.send(s, { type: 'control_request', request_id: id, request }); }); }
  /** 闲下来一会儿就收掉进程。后台还有活（子代理、长命令）时不能收，否则活也跟着没了；两小时毫无动静才算它忘了关。 */
  touch(conv, s) { clearTimeout(s.idle); s.idle = setTimeout(() => { if (s.busy || this.s.get(conv) !== s) return; if (s.bg.length && Date.now() - s.at < BGMAX) return this.touch(conv, s); this.kill(conv); }, this.idleMs || IDLE); s.idle.unref?.(); }
  on(conv, s, m) {
    const e = s.emit; s.at = Date.now();
    if (m.type === 'control_response') { const r = m.response || {}, w = s.wait.get(r.request_id); s.wait.delete(r.request_id); if (w) r.subtype === 'error' ? w.rej(new Error(r.error)) : w.res(r.response); return; }
    if (this.s.get(conv) !== s) return;       // 已经换掉的旧进程，临走前说的不算数
    if (m.type === 'control_cancel_request') { for (const [k, a] of this.asks) if (a.rid === m.request_id) { this.asks.delete(k); e({ t: 'ask-gone', id: k }); } return; }
    if (m.type === 'control_request') {
      const q = m.request || {};
      if (q.subtype !== 'can_use_tool') return this.send(s, { type: 'control_response', response: { subtype: 'error', request_id: m.request_id, error: 'unsupported' } });
      // 这段对话自己的交接记录是我们刚交给它的，只读它不用再问；别的文件、别的操作照常确认
      if (q.tool_name === 'Read' && ownNote(conv, q.input?.file_path)) return this.send(s, { type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: { behavior: 'allow', updatedInput: q.input } } });
      const id = 'cl' + m.request_id; this.asks.set(id, { s, rid: m.request_id, q });
      if (q.tool_name === 'AskUserQuestion') return e({ t: 'ask', id, kind: 'question', title: '需要你回答', questions: ([].concat(q.input?.questions || [])).map((x) => ({ id: x.question, text: x.question, header: x.header, multi: x.multiSelect, options: (x.options || []).map((o) => ({ label: o.label, desc: o.description })) })) });
      const i = q.input || {}; return e({ t: 'ask', id, kind: 'approve', title: { Bash: '运行命令', PowerShell: '运行命令', Write: '写入文件', Edit: '修改文件', WebFetch: '访问网页', WebSearch: '搜索网页', Read: '读取文件' }[q.tool_name] || q.tool_name, detail: clip(str(i.command || i.file_path) || JSON.stringify(i, null, 1), 3000), diff: i.old_string !== undefined ? clip(str(i.old_string).replace(/^/gm, '-') + '\n' + str(i.new_string).replace(/^/gm, '+'), 6000) : i.content ? clip(str(i.content).replace(/^/gm, '+'), 6000) : null, reason: str(q.decision_reason || i.description), session: !!q.permission_suggestions?.length });
    }
    if (m.session_id && m.type === 'system' && m.subtype === 'init') { s.native = m.session_id; s.cmds = m.slash_commands; e({ t: 'native', id: m.session_id }); }
    if (m.parent_tool_use_id) return;       // 子 agent 的内部过程不铺到主对话里
    if (m.type === 'system') {
      if (m.subtype === 'background_tasks_changed') { s.bg = (m.tasks || []).map((x) => ({ id: x.task_id, text: clip(str(x.description), 80), agent: /agent/.test(x.task_type || '') })); e({ t: 'bg', tasks: s.bg }); if (!s.busy) this.touch(conv, s); }
      // 后台的活做完了，它会自己接着说，这也算在忙
      if (m.subtype === 'status' && m.status === 'requesting' && !s.busy) { s.busy = true; clearTimeout(s.idle); e({ t: 'busy', self: true }); }
      if (m.subtype === 'status' && m.status === 'compacting') e({ t: 'compacting' });
      if (m.subtype === 'compact_boundary') { const c = m.compact_metadata || {}; e({ t: 'item', row: { role: 'event', text: '', meta: { kind: 'compact', trigger: c.trigger, pre: c.pre_tokens, post: c.post_tokens } } }); if (c.post_tokens) e({ t: 'context', used: c.post_tokens, win: s.win }); }
      return;
    }
    if (m.type === 'stream_event') { const v = m.event || {}; if (v.type === 'message_start') s.mid = v.message?.id; if (v.type === 'content_block_delta') { if (v.delta?.type === 'text_delta') e({ t: 'delta', id: s.mid + ':' + v.index, text: v.delta.text }); if (v.delta?.type === 'thinking_delta') e({ t: 'think', text: v.delta.thinking }); } return; }
    if (m.type === 'assistant') {
      const x = m.message || {};
      for (const b of x.content || []) {
        if (b.type === 'text' && str(b.text).trim()) e(x.model === '<synthetic>' ? { t: 'item', row: { role: 'event', text: str(b.text).replace(/^Goal set: /, '目标已设定：'), meta: { kind: 'note' } } } : { t: 'item', id: x.id, row: { role: 'assistant', model: x.model, text: b.text } });
        if (b.type === 'thinking' && str(b.thinking).trim() && b.thinking.length < 800) s.say = [s.say, b.thinking.trim()].filter(Boolean).join('\n\n');      // 进度说明：官方界面照常显示
        if (b.type === 'tool_use' && b.name === PLAN) e({ t: 'plan', steps: steps([].concat(b.input?.steps || [])) });
        else if (b.type === 'tool_use') { const r = { role: 'tool', text: toolTitle(b.name, b.input), meta: { ...toolMeta(b.name, b.input), ...(s.say ? { say: s.say } : {}) } }; s.tools.set(b.id, r); e({ t: 'tool-start', id: b.id, name: b.name, text: r.text, say: s.say }); s.say = ''; }
      }
      const u = x.usage; if (u && x.model !== '<synthetic>') { s.ctx = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0); e({ t: 'context', used: s.ctx, win: s.win }); }
      return;
    }
    if (m.type === 'user' && s.pend?.delete(m.uuid)) return e({ t: 'steered', id: m.uuid });       // 中途插的话，它看到了
    if (m.type === 'user') { const c = m.message?.content; if (Array.isArray(c)) for (const b of c) if (b.type === 'tool_result') { const r = s.tools.get(b.tool_use_id); if (r) { s.tools.delete(b.tool_use_id); r.meta.output = clip(resText(b.content), 4000); const g = picsOf(b.content); if (g.length) r.meta.pics = g; if (b.is_error) r.meta.error = true; e({ t: 'item', id: b.tool_use_id, row: r }); } } return; }
    if (m.type === 'rate_limit_event') { e({ t: 'limits', info: m.rate_limit_info }); return; }
    if (m.type === 'result') {
      for (const [k, v] of Object.entries(m.modelUsage || {})) if (v.contextWindow && (!s.model || k.startsWith(s.model.replace(/\[.*/, '')) || !s.win)) s.win = v.contextWindow;
      if (s.ctx) e({ t: 'context', used: s.ctx, win: s.win });
      const bad = m.is_error || /^error/.test(m.subtype || ''), left = s.pend?.size; s.say = ''; clearTimeout(s.wait2);
      // 快说完时插的话，官方程序会紧接着再答一轮，这时还不算完
      if (left && !bad && !s.stopping && !m._late) { s.wait2 = setTimeout(() => { if (s.busy && s.pend.size) this.on(conv, s, { ...m, _late: true }); }, 20000); return; }
      s.pend?.clear(); s.busy = false; this.touch(conv, s);
      e({ t: 'done', status: s.stopping ? 'interrupted' : bad ? 'failed' : 'completed', error: bad && !s.stopping ? clip(m.result || (m.errors || []).join('；') || m.subtype, 800) : null, local: m.num_turns === 0 ? m.result : null }); s.stopping = false; if (left) this.kill(conv);        // 停下时还有没送到的话：关掉这个进程，免得它自己接着答；那句话退回排队
    }
  }
  turn({ conv, text, images = [] }) {
    const s = this.s.get(conv); s.busy = true; clearTimeout(s.idle);
    const content = pics(images);
    this.send(s, { type: 'user', message: { role: 'user', content: images.length ? [...content, { type: 'text', text }] : text }, parent_tool_use_id: null, session_id: s.native });
  }
  answer(id, a) {
    const k = this.asks.get(id); if (!k) return false; this.asks.delete(id);
    let r = a.allow ? { behavior: 'allow', updatedInput: k.q.input } : { behavior: 'deny', message: a.note || '用户没有同意这一步' };
    if (k.q.tool_name === 'AskUserQuestion' && a.answers) r = { behavior: 'allow', updatedInput: { ...k.q.input, answers: Object.fromEntries(Object.entries(a.answers).map(([q, v]) => [q, [].concat(v).join(', ')])) } };
    if (a.allow && a.always && k.q.permission_suggestions) r.updatedPermissions = k.q.permission_suggestions.map((x) => ({ ...x, destination: 'session' }));
    this.send(k.s, { type: 'control_response', response: { subtype: 'success', request_id: k.rid, response: r } }); return true;
  }
  /** 正在回复时插一句。它做完手头这一步就会看到，看到后回一个 steered。 */
  steer({ conv, id, text, images = [] }) {
    const s = this.s.get(conv); if (!s?.busy || s.stopping) return false; (s.pend ||= new Set()).add(id);
    this.send(s, { type: 'user', uuid: id, message: { role: 'user', content: images.length ? [...pics(images), { type: 'text', text }] : text }, parent_tool_use_id: null, session_id: s.native }); return true;
  }
  async stop(conv) {
    const s = this.s.get(conv); if (!s?.busy) return; s.stopping = true;
    for (const [k, a] of this.asks) if (a.s === s) { this.asks.delete(k); this.send(s, { type: 'control_response', response: { subtype: 'success', request_id: a.rid, response: { behavior: 'deny', message: '用户停下了这一轮', interrupt: true } } }); }
    await this.ctl(s, { subtype: 'interrupt' }, 10000).catch(() => {});
  }
  kill(conv, soft) { const s = this.s.get(conv); if (!s) return; if (s.bg.length) s.emit({ t: 'bg', tasks: s.bg = [] }); this.s.delete(conv); this.dying.add(s.p); s.p.once('exit', () => this.dying.delete(s.p)); clearTimeout(s.idle); for (const [k, a] of this.asks) if (a.s === s) this.asks.delete(k); if (s.busy) { s.busy = false; s.emit({ t: 'done', status: 'failed', error: 'Claude Code 已关闭' }); } if (soft) return endSoft(s.p, 3000); s.p.stdin.end(); setTimeout(() => killTree(s.p), 3000).unref?.(); }
  close() { for (const [c, s] of [...this.s]) { this.kill(c); killTree(s.p); } }
  /** 用官方初始化接口问可用模型；不发送消息，不产生用量。 */
  async models() {
    const k = '__models:' + randomUUID(); try { await this.open({ conv: k, cwd: HOME, emit: () => {}, bare: true }); const l = this.s.get(k).init?.models || []; return l.map((m) => ({ id: fullId(m), name: m.value === 'default' ? '默认' : m.displayName, desc: m.description, main: m.value !== 'default' && !m.value.startsWith('claude-'), def: m.value === 'default', efforts: [...(m.supportedEffortLevels || []), ...(m.supportedEffortLevels?.includes('xhigh') ? ['ultracode'] : [])], ...(m.supportedEffortLevels?.length ? { effort: defEffort(m.resolvedModel || fullId(m)) } : {}) })); } finally { this.kill(k); }
  }
}
