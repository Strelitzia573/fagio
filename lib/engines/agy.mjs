// Antigravity：官方 `agy acp`，标准 Agent Client Protocol（stdin/stdout 上的 JSON-RPC 2.0）。
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import readline from 'node:readline';
import { chatDir, cleanEnv, clip, endSoft, HOME, killTree } from '../util.mjs';
import { toolTitle } from '../parsers.mjs';
import { steps, toolMeta } from '../../public/tool.js';
import { toolServers } from '../tools.mjs';

const MODE = { ask: 'default', edit: 'accept-edits', full: 'default' };
/** 它把外部工具包了一层 { ServerName, ToolName, Arguments }，拆开才知道用的是什么。 */
const ext = (r) => r?.ServerName && r.ToolName ? { name: `${r.ServerName}·${r.ToolName}`, input: { ...(typeof r.Arguments === 'object' ? r.Arguments : {}), ...(r.toolSummary ? { toolSummary: r.toolSummary } : {}) } } : null;
const flat = (o) => (o || []).flatMap((x) => x.options ? x.options : [x]);
const body = (c) => (c || []).map((x) => x.type === 'content' ? x.content?.text ?? '' : x.type === 'diff' ? '' : '').filter(Boolean).join('\n');
const diffs = (c) => (c || []).filter((x) => x.type === 'diff').map((d) => `▍${d.path}\n${d.oldText ? d.oldText.replace(/^/gm, '-') + '\n' : ''}${(d.newText || '').replace(/^/gm, '+')}`).join('\n');

class Conn {
  constructor({ bin, args, cwd, config }) { Object.assign(this, { bin, args, cwd, config, n: 0, wait: new Map(), ses: new Map(), asks: new Map(), opts: null }); }
  async up() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      // 它会把启动时所在的文件夹也算进工作区，所以必须从对话自己的文件夹启动，不能用主目录
      const p = this.p = spawn(this.bin, this.args, { cwd: this.cwd || chatDir(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: cleanEnv() }); let tail = '';
      p.stdin.on('error', () => {}); p.stderr.on('data', (d) => { tail = (tail + d).slice(-2000); });
      const dead = (why) => { if (this.p === p) this.fall(why); };
      p.on('error', (e) => dead('Antigravity 启动失败：' + e.message)); p.on('exit', (c) => dead(`Antigravity 进程退出（${c}）${tail ? '：' + tail.slice(-400) : ''}`));
      const rl = readline.createInterface({ input: p.stdout });
      rl.on('line', (l) => { if (this.p !== p) return; let m; try { m = JSON.parse(l); } catch { return; } this.on(m); });
      try {
        const r = await this.req('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'switchboard', title: 'Switchboard', version: '0.1.0' } });
        this.caps = r.agentCapabilities || {};
      } catch (e) { rl.close(); if (this.p === p) this.fall(e.message); killTree(p); throw e; }
    })();
    this.ready.catch(() => { this.ready = null; });
    return this.ready;
  }
  /** 进程没了：等待中的提问会报错，对应的回合随之结束。 */
  fall(why) { this.p = null; this.ready = null; this.asks.clear(); const ws = [...this.wait.values()]; this.wait.clear(); for (const w of ws) w.rej(new Error(why)); this.ses.clear(); }
  send(o) { this.p?.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n'); }
  req(method, params, ms = 60000) { return new Promise((res, rej) => { if (!this.p) return rej(new Error('Antigravity 没有运行')); const id = ++this.n, tm = ms && setTimeout(() => { if (this.wait.delete(id)) rej(new Error(`Antigravity 没有回应（${method}）`)); }, ms), end = (f) => (x) => { clearTimeout(tm); f(x); }; this.wait.set(id, { res: end(res), rej: end(rej) }); this.send({ id, method, params }); }); }
  on(m) {
    if (m.id !== undefined && !m.method) { const w = this.wait.get(m.id); this.wait.delete(m.id); if (w) m.error ? w.rej(Object.assign(new Error(m.error.code === -32000 ? 'Antigravity 还没登录' : m.error.message), { code: m.error.code })) : w.res(m.result || {}); return; }
    const x = m.params || {}, s = this.ses.get(x.sessionId);
    if (m.method === 'session/request_permission') {
      if (!s) return this.send({ id: m.id, result: { outcome: { outcome: 'cancelled' } } });
      const id = 'ag' + this.args.length + '-' + m.id, t = x.toolCall || {}; this.asks.set(id, { rpc: m.id, options: x.options || [], sid: x.sessionId });
      const mx = ext(t.rawInput); return s.emit({ t: 'ask', id, kind: 'approve', title: mx ? { browser: '使用浏览器', desk: '操作电脑' }[t.rawInput.ServerName] || '使用工具' : { execute: '运行命令', edit: '修改文件', read: '读取文件', fetch: '访问网页', search: '搜索' }[t.kind] || t.title || '执行操作', detail: clip(t.rawInput ? (t.rawInput.CommandLine || t.rawInput.command || t.rawInput.Path || t.rawInput.AbsolutePath || t.rawInput.TargetFile || t.rawInput.Url || JSON.stringify(t.rawInput, null, 1)) : body(t.content), 3000), diff: diffs(t.content) || null, session: (x.options || []).some((o) => o.kind === 'allow_always') });
    }
    if (m.id !== undefined) return this.send({ id: m.id, error: { code: -32601, message: 'Method not found' } });
    if (m.method !== 'session/update' || !s) return;
    const u = x.update || {}, e = s.emit;
    if (s.muted) { if (u.sessionUpdate === 'usage_update') s.win = u.size; return; }        // 载入旧会话时会重放历史，不要重复显示
    switch (u.sessionUpdate) {
      case 'agent_message_chunk': if (u.content?.type === 'text') { s.text += u.content.text; e({ t: 'delta', id: 'ag' + s.part, text: u.content.text }); } break;
      case 'agent_thought_chunk': e({ t: 'think', text: u.content?.text || '' }); break;
      case 'tool_call': case 'tool_call_update': {
        if (Array.isArray(u.rawInput?.steps) && u.rawInput.steps[0]?.title) { this.flush(s); s.tools.set(u.toolCallId, { done: true }); e({ t: 'plan', steps: steps(u.rawInput.steps) }); break; }      // 它自己的“更新步骤”
        if (u.name === 'ask_question' && Array.isArray(u.rawInput?.questions) && u.rawInput.questions.length) {
          if (s.tools.get(u.toolCallId)?.done) break;
          this.flush(s); s.tools.set(u.toolCallId, { done: true });
          const qs = u.rawInput.questions.map((q, i) => ({ id: String(i), text: q.question || '', multi: !!q.is_multi_select, options: (q.options || []).map((o) => typeof o === 'string' ? { label: o } : { label: o.label || String(o), desc: o.description || '' }) }));
          e({ t: 'item', id: u.toolCallId, row: { role: 'event', text: '请选择', meta: { kind: 'choices', questions: qs } } });
          break;
        }
        if (s.tools.get(u.toolCallId)?.done) break; this.flush(s);
        const t = { ...(s.tools.get(u.toolCallId) || {}), ...Object.fromEntries(Object.entries(u).filter(([, v]) => v != null)) }; s.tools.set(u.toolCallId, t);
        if (t.done) break;
        if (/completed|failed/.test(t.status || '')) {
          t.done = true; const d = diffs(t.content), out = body(t.content) || (typeof t.rawOutput === 'string' ? t.rawOutput : t.rawOutput ? JSON.stringify(t.rawOutput, null, 1) : '').replace(/^\{\}$/, '');
          e({ t: 'item', id: u.toolCallId, row: { role: 'tool', text: t.title || toolTitle('', t.rawInput || {}), meta: { ...(ext(t.rawInput) ? toolMeta(ext(t.rawInput).name, ext(t.rawInput).input) : toolMeta({ execute: '命令', edit: '改文件', read: '读文件', search: '搜索', fetch: '抓网页' }[t.kind] || t.kind || '工具', { ...(t.locations?.[0]?.path ? { path: t.locations[0].path } : {}), ...(t.rawInput || {}) })), ...(d ? { diff: clip(d, 8000) } : {}), output: clip(out, 4000), error: t.status === 'failed' } } });
        } else e({ t: 'tool-start', id: u.toolCallId, name: ext(t.rawInput)?.name || t.kind || '工具', text: t.title || '' });
        break;
      }
      case 'plan': e({ t: 'plan', steps: (u.entries || []).map((p) => ({ text: p.content, status: { in_progress: 'inProgress' }[p.status] || p.status })) }); break;
      case 'usage_update': s.win = u.size; e({ t: 'context', used: u.used, win: u.size }); break;
      case 'config_option_update': if (u.configOptions) s.opts = this.opts = u.configOptions; break;
    }
  }
  mcp() { return Object.entries(toolServers(this.config?.(), this.conv)).map(([name, v]) => ({ name, ...v, env: [] })); }
  flush(s) { if (s.text.trim()) s.emit({ t: 'item', id: 'ag' + s.part, row: { role: 'assistant', text: s.text.trim() } }); s.text = ''; s.part++; }
  async open({ native, fork, cwd, model, effort, perm = 'edit', emit }) {
    await this.up(); cwd ||= chatDir();
    let s = native && this.ses.get(native), id = native;
    if (s) s.emit = emit;
    else {
      s = { emit, text: '', part: 0, tools: new Map(), muted: !!(native || fork) }; let r;
      if (native) {
        this.ses.set(native, s); const sc = this.caps.sessionCapabilities || {};
        try { r = await this.req(sc.resume ? 'session/resume' : 'session/load', { sessionId: native, cwd, mcpServers: this.mcp() }); } catch (e) { this.ses.delete(native); throw e; }
      } else if (fork) { r = await this.req('session/fork', { sessionId: fork, cwd, mcpServers: this.mcp() }); id = r.sessionId; this.ses.set(id, s); }
      else { r = await this.req('session/new', { cwd, mcpServers: this.mcp() }); id = r.sessionId; this.ses.set(id, s); }
      s.muted = false; if (r.configOptions) this.opts = r.configOptions; s.opts = r.configOptions || this.opts; s.cfg = {};
    }
    for (const [k, v] of [['model', model], ['thought_level', effort], ['mode', MODE[perm]]]) {
      if (!v || s.cfg[k] === v) continue;
      const opts = s.opts || this.opts, o = opts?.find((x) => x.id === k);
      if (opts && !o) { if (k !== 'model') continue; }
      if (o && !flat(o.options).some((x) => x.value === v)) { if (k === 'mode' && v === 'auto') continue; if (k !== 'model') continue; throw new Error(`Antigravity 没有模型 ${v}`); }
      const r = await this.req('session/set_config_option', { sessionId: id, configId: k, value: v });
      if (r.configOptions) { s.opts = this.opts = r.configOptions; if (k === 'model') s.cfg.thought_level = s.opts.find((x) => x.id === 'thought_level')?.currentValue; }
      s.cfg[k] = v;
    }
    return { native: id };
  }
  turn({ native, text, images = [] }) {
    const s = this.ses.get(native); if (!s) throw new Error('Antigravity 刚刚重启过，请再发一次'); s.text = ''; s.tools.clear();
    const prompt = [{ type: 'text', text }, ...images.map((f) => ({ type: 'image', data: fs.readFileSync(f).toString('base64'), mimeType: { '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' }[path.extname(f)] || 'image/jpeg' }))];
    this.req('session/prompt', { sessionId: native, prompt }, 0).then((r) => { this.flush(s); s.emit({ t: 'done', status: r.stopReason === 'cancelled' ? 'interrupted' : 'completed', error: /refusal|max_/.test(r.stopReason || '') ? `提前停下：${r.stopReason}` : null }); },
      (e) => { this.flush(s); s.emit({ t: 'done', status: 'failed', error: e.message }); });
  }
  answer(id, a) {
    const k = this.asks.get(id); if (!k) return false; this.asks.delete(id);
    const pick = (...ks) => ks.map((x) => k.options.find((o) => o.kind === x)).find(Boolean);
    const o = a.allow ? (a.always ? pick('allow_always', 'allow_once') : pick('allow_once', 'allow_always')) : pick('reject_once', 'reject_always');
    this.send({ id: k.rpc, result: { outcome: o ? { outcome: 'selected', optionId: o.optionId } : { outcome: 'cancelled' } } }); return true;
  }
  async stop(native) { for (const [k, a] of this.asks) if (a.sid === native) { this.asks.delete(k); this.send({ id: a.rpc, result: { outcome: { outcome: 'cancelled' } } }); } this.send({ method: 'session/cancel', params: { sessionId: native } }); }
  /** 会话选项里带模型列表；新开一个空会话逐个核对各模型支持的思考档位，不发送消息、不消耗额度。 */
  async models(fresh) {
    if (!fresh && this.modelList?.length) return this.modelList;
    const c = this.config; this.config = null; let sid = null;
    try { sid = (await this.open({ cwd: chatDir(), emit: () => {} })).native; } finally { this.config = c; }      // 只问模型列表，不用带工具
    const opts0 = this.opts, o = opts0?.find((x) => x.id === 'model' || x.category === 'model'), raw = flat(o?.options), out = [];
    const isOrch = (id) => /orchestrator/i.test(id);
    const mains = new Set([...raw.filter((m) => !/^claude-/i.test(m.value) && !isOrch(m.value)).slice(0, 3), ...raw.filter((m) => isOrch(m.value))].map((m) => m.value));
    try {
      for (const m of raw) {
        let opts = opts0;
        if (sid && m.value !== o.currentValue) {
          const r = await this.req('session/set_config_option', { sessionId: sid, configId: 'model', value: m.value }).catch(() => null);
          if (r?.configOptions) opts = r.configOptions;
        }
        const t = opts?.find((x) => x.id === 'thought_level'), efforts = flat(t?.options).map((x) => x.value);
        out.push({ id: m.value, name: m.name, desc: m.description, main: mains.has(m.value), ...(isOrch(m.value) ? { note: '编排 · 省额度' } : {}), def: m.value === o.currentValue, efforts, ...(efforts.length ? { effort: t?.currentValue } : {}) });
      }
    } finally { this.opts = opts0; if (sid) await this.drop(sid); }
    return this.modelList = out;
  }
  async drop(native) { if (!this.ses.delete(native)) return; if (this.p) await this.req('session/close', { sessionId: native }).catch(() => {}); }
  close(soft) { const p = this.p; this.fall('Antigravity 已关闭'); if (soft) return endSoft(p); killTree(p); }
}

/** 官方的 default 模式不会为“项目内改文件”弹窗，要靠权限规则；auto 模式会强制启用 Windows 终端沙盒拦截工作区外目录。
 *  所以“每次都问”用独立设置子目录，“全自动”用官方 --dangerously-skip-permissions（对应桌面版 Turbo，不锁沙盒）。 */
export class Agy {
  constructor({ bin, cwd, config, dir = 'antigravity-cli', args = ['acp', '--app-data-dir', dir] }) {
    this.bin = bin; this.dir = dir; this.at = new Map();
    this.std = new Conn({ bin, args, cwd, config }); this.strict = new Conn({ bin, cwd, config, args: [...args, '--cli_dir_name', 'switchboard-ask'] }); this.full = new Conn({ bin, cwd, config, args: [...args, '--dangerously-skip-permissions'] });
  }
  async open(o) {
    const c = o.perm === 'ask' ? this.strict : o.perm === 'full' ? this.full : this.std, id = o.native || o.fork;
    if (c === this.strict) { const d = path.join(HOME, '.gemini', this.dir, 'switchboard-ask'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ permissions: { ask: ['write_file(*)', 'edit_file(*)'] } }, null, 2)); }
    c.conv = this.conv; const was = o.native && this.at.get(id); if (was && was !== c) await was.drop(id);
    const r = await c.open(o); this.at.set(r.native, c); return r;
  }
  turn(o) { const c = this.at.get(o.native); if (!c) throw new Error('Antigravity 刚刚重启过，请再发一次'); c.turn(o); }
  answer(id, a) { return this.std.answer(id, a) || this.strict.answer(id, a) || this.full.answer(id, a); }
  async stop(native) { await this.at.get(native)?.stop(native); }
  models(fresh) { return this.std.models(fresh); }
  /** 官方的 /usage 命令：不调用模型，不消耗额度。 */
  limits() { return this.asking ||= this.usage().catch((e) => { this.util = null; throw e; }).finally(() => { this.asking = null; }); }
  async usage() {
    let text = '', done; const fin = new Promise((r) => { done = r; });
    const { native } = await this.std.open({ cwd: chatDir(), native: this.util, emit: (e) => { if (e.t === 'item') text += e.row.text + '\n'; if (e.t === 'done') done(); } }); this.util = native;
    this.std.turn({ native, text: '/usage' }); await Promise.race([fin, new Promise((r) => setTimeout(r, 15000))]);
    const g = text.split(/\*\*Claude/)[0], pick = (re, mins) => { const m = g.match(re); return m && { mins, pct: 100 - Number(m[1]), resetText: (m[2] || '').replace(/^\d{4}-/, '').replace(/ [A-Z]{3,5}$/, '') }; };
    return { windows: [pick(/Five Hour[^:]*:\s*(\d+)%(?:\s*\(resets ([^)]+)\))?/i, 300), pick(/Weekly[^:]*:\s*(\d+)%(?:\s*\(resets ([^)]+)\))?/i, 10080)].filter(Boolean) };
  }
  close(soft) { return Promise.all([this.std.close(soft), this.strict.close(soft), this.full.close(soft)]); }
  /** 桌面版和命令行版各有一个数据文件夹。对话在哪边就用哪边；新对话放桌面版那边，在官方软件里也看得到。 */
  static dirOf(native, home = HOME) { const has = (a) => native && fs.existsSync(path.join(home, '.gemini', a, 'conversations', native + '.db')); return !has('antigravity') && has('antigravity-cli') ? 'antigravity-cli' : 'antigravity'; }
  static file(native, home = HOME) { const a = Agy.dirOf(native, home); return [a, 'antigravity-cli', 'antigravity'].map((a) => path.join(home, '.gemini', a, 'brain', native, '.system_generated/logs/transcript_full.jsonl')).find((f) => fs.existsSync(f)); }
}
