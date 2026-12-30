// Codex：一个常驻的 `codex app-server`，按官方 JSON-RPC 协议通信。
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { bareCmd, cleanEnv, clip, endSoft, killTree, winProxyEnv } from '../util.mjs';
import { codexItem } from '../parsers.mjs';
import { picsOf } from '../pics.mjs';
import { toolServers } from '../tools.mjs';

const PERM = {
  ask: { approvalPolicy: 'untrusted', sandbox: 'workspace-write' },
  edit: { approvalPolicy: 'on-request', sandbox: 'workspace-write' },
  full: { approvalPolicy: 'never', sandbox: 'danger-full-access' },
  none: { approvalPolicy: 'never', sandbox: 'read-only' },
};
const policy = (p, cwd) => p === 'full' ? { type: 'dangerFullAccess' } : { type: 'workspaceWrite', writableRoots: cwd ? [cwd] : [], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false };

export class Codex {
  constructor({ bin, args = ['app-server'], config }) { Object.assign(this, { bin, args, config, n: 0, wait: new Map(), threads: new Map(), asks: new Map(), loaded: new Set() }); }
  async up() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      const p = this.p = spawn(this.bin, this.args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: cleanEnv(winProxyEnv()) });
      let tail = ''; p.stderr.on('data', (d) => { tail = (tail + d).slice(-2000); });
      p.stdin.on('error', () => {});
      const dead = (why) => { if (this.p === p) this.drop(why); };
      p.on('error', (e) => dead('Codex 启动失败：' + e.message)); p.on('exit', (c) => dead(`Codex 进程退出（${c}）${tail ? '：' + tail.slice(-400) : ''}`));
      const rl = readline.createInterface({ input: p.stdout });
      rl.on('line', (l) => { if (this.p !== p) return; let m; try { m = JSON.parse(l); } catch { return; } this.on(m); });
      try {
        await this.req('initialize', { clientInfo: { name: 'switchboard', title: 'Switchboard', version: '0.1.0' }, capabilities: { experimentalApi: true, requestAttestation: false } });
        this.send({ method: 'initialized', params: {} });
      } catch (e) { rl.close(); if (this.p === p) this.drop(e.message); killTree(p); throw e; }
    })();
    this.ready.catch(() => { this.ready = null; });
    return this.ready;
  }
  /** 进程没了：所有等待中的请求和正在进行的回合都要有个了结，不能让界面一直转圈。 */
  drop(why) {
    this.p = null; this.ready = null; this.loaded.clear(); this.asks.clear();
    const ws = [...this.wait.values()], ts = [...this.threads.values()]; this.wait.clear(); this.threads.clear();
    for (const w of ws) w.rej(new Error(why)); for (const t of ts) if (t.busy) { t.busy = false; t.emit({ t: 'done', status: 'failed', error: why }); }
  }
  send(o) { this.p?.stdin.write(JSON.stringify(o) + '\n'); }
  req(method, params, ms = 60000) {
    return new Promise((res, rej) => {
      if (!this.p) return rej(new Error('Codex 没有运行')); const id = ++this.n;
      const tm = setTimeout(() => { if (this.wait.delete(id)) rej(new Error(`Codex 没有回应（${method}）`)); }, ms), end = (f) => (x) => { clearTimeout(tm); f(x); };
      this.wait.set(id, { res: end(res), rej: end(rej) }); this.send({ id, method, params });
    });
  }
  on(m) {
    if (m.id !== undefined && !m.method) { const w = this.wait.get(m.id); this.wait.delete(m.id); if (w) m.error ? w.rej(new Error(m.error.message || JSON.stringify(m.error))) : w.res(m.result); return; }
    const x = m.params || {}, t = this.threads.get(x.threadId);
    if (m.id !== undefined) return this.serverReq(m, x, t);
    if (!t) return;
    const e = t.emit;
    switch (m.method) {
      case 'turn/started': t.turn = x.turn?.id; t.busy = true; t.err = null; if (t.cancel) { this.interrupt(x.threadId, t); break; } e({ t: 'busy' }); break;
      case 'item/agentMessage/delta': e({ t: 'delta', id: x.itemId, text: x.delta }); break;
      case 'item/reasoning/summaryTextDelta': e({ t: 'think', text: x.delta }); break;
      case 'item/started': { const r = codexItem(x.item || {}); if (r?.role === 'tool') e({ t: 'tool-start', id: x.item.id, text: r.text, name: r.meta.name }); if (r?.meta?.kind === 'compact') e({ t: 'compacting' }); break; }
      case 'item/completed': {
        const r = codexItem(x.item || {}); if (!r) break; if (r.shots) { const g = picsOf(r.shots); if (g.length) r.meta.pics = g; } delete r.shots;
        if (r.meta?.kind === 'compact') r.meta.pre = t.ctx;
        e({ t: 'item', id: x.item.id, row: r }); break;
      }
      case 'thread/tokenUsage/updated': { const u = x.tokenUsage; t.ctx = u.last.totalTokens; e({ t: 'context', used: u.last.totalTokens, win: u.modelContextWindow, last: u.last }); break; }
      case 'turn/plan/updated': e({ t: 'plan', steps: (x.plan || []).map((s) => ({ text: s.step, status: s.status })) }); break;
      case 'thread/goal/updated': e({ t: 'goal', goal: { text: x.goal.objective, status: x.goal.status, used: x.goal.tokensUsed, budget: x.goal.tokenBudget, secs: x.goal.timeUsedSeconds } }); break;
      case 'thread/goal/cleared': e({ t: 'goal', goal: null }); break;
      case 'model/rerouted': e({ t: 'item', row: { role: 'event', text: `官方把这次请求转给了 ${x.toModel || '另一个模型'}`, meta: { kind: 'note' } } }); break;
      case 'error': if (!x.willRetry) t.err = x.error?.message; else e({ t: 'retry', text: x.error?.message }); break;
      case 'serverRequest/resolved': for (const [k, a] of this.asks) if (a.rpc === x.requestId) { this.asks.delete(k); e({ t: 'ask-gone', id: k }); } break;
      case 'turn/completed': t.busy = false; t.turn = null; t.cancel = false; e({ t: 'done', status: x.turn?.status || 'completed', error: x.turn?.error?.message || (x.turn?.status === 'failed' ? t.err : null) }); break;
    }
  }
  serverReq(m, x, t) {
    const ask = (o) => { if (!t) return this.send({ id: m.id, result: { decision: 'decline' } }); const id = 'cx' + m.id; this.asks.set(id, { rpc: m.id, method: m.method, x }); t.emit({ t: 'ask', id, ...o }); };
    if (m.method === 'item/commandExecution/requestApproval') return ask({ kind: 'approve', title: '运行命令', detail: bareCmd(x.command) || x.networkApprovalContext?.host || '', reason: x.reason, cwd: x.cwd, session: true });
    if (m.method === 'item/fileChange/requestApproval') return ask({ kind: 'approve', title: '修改文件', detail: x.grantRoot || '', reason: x.reason, item: x.itemId, session: true });
    if (m.method === 'item/permissions/requestApproval') return ask({ kind: 'approve', title: '申请更多权限', detail: JSON.stringify(x.permissions, null, 1), reason: x.reason });
    if (m.method === 'item/tool/requestUserInput') return ask({ kind: 'question', title: '需要你回答', questions: x.questions.map((q) => ({ id: q.id, text: q.question, header: q.header, options: (q.options || []).map((o) => ({ label: o.label, desc: o.description })) })) });
    // 用浏览器、操作电脑前的确认；别的弹窗请求一律不接
    if (m.method === 'mcpServer/elicitation/request' && x._meta?.codex_approval_kind === 'mcp_tool_call') return ask({ kind: 'approve', title: { browser: '使用浏览器', desk: '操作电脑' }[x.serverName] || '使用工具', detail: clip(x._meta.tool_params ? JSON.stringify(x._meta.tool_params, null, 1) : x.message || '', 3000), reason: x.message, session: [].concat(x._meta.persist || []).includes('session') });
    if (m.method === 'mcpServer/elicitation/request') return this.send({ id: m.id, result: { action: 'decline', content: null } });
    this.send({ id: m.id, error: { code: -32601, message: 'switchboard 不支持这个请求' } });
  }
  answer(id, a) {
    const k = this.asks.get(id); if (!k) return false; this.asks.delete(id);
    let result;
    if (k.method === 'item/tool/requestUserInput') result = { answers: Object.fromEntries(Object.entries(a.answers || {}).map(([q, v]) => [q, { answers: [].concat(v) }])) };
    else if (k.method === 'item/permissions/requestApproval') result = a.allow ? { permissions: k.x.permissions, scope: 'turn' } : { permissions: {}, scope: 'turn' };
    else if (k.method === 'mcpServer/elicitation/request') result = { action: a.allow ? 'accept' : 'decline', content: a.allow ? {} : null, _meta: a.allow && a.always ? { persist: 'session' } : null };
    else result = { decision: a.allow ? (a.always ? 'acceptForSession' : 'accept') : 'decline' };
    this.send({ id: k.rpc, result }); return true;
  }
  cfg(perm) {
    const n = this.config().autoCompact.codex;
    // 官方默认把“宣布目标完成”的工具设成按需查找，小模型常常找不到，会一直空转，所以直接给它
    // ChatGPT 自带的浏览器和电脑操作离开它自己的窗口用不了，GPT 却常先去试，失败就放弃。用我们自己的工具时，在这里关掉那几个（不改用户的设置）
    const tools = perm === 'none' ? {} : toolServers(this.config(), this.conv), own = Object.keys(tools).length ? Object.fromEntries(['browser', 'computer-use', 'unified-computer-use'].map((k) => [`plugins.${k}@openai-bundled.enabled`, false])) : {};
    return { 'features.defer_goal_tools': false, ...own, ...(n ? { model_auto_compact_token_limit: n } : {}), ...Object.fromEntries(Object.entries(tools).map(([k, v]) => [`mcp_servers.${k}`, { ...v, default_tools_approval_mode: { full: 'approve', ask: 'prompt' }[perm] || 'writes' }])) };
  }
  /** 准备好可用的线程：继续、分叉旧的、或新建。返回线程 id 和文件路径。 */
  async open({ native, fork, cwd, model, perm = 'edit', emit, ephemeral, base }) {
    await this.up();
    const o = { model: model || null, cwd: cwd || null, ...PERM[perm], config: this.cfg(perm) };
    if (native && this.loaded.has(native)) { const t = this.threads.get(native); t.emit = emit; return { native, path: t.path }; }
    const r = native ? await this.req('thread/resume', { threadId: native, ...o, excludeTurns: true })
      : fork ? await this.req('thread/fork', { threadId: fork, ...o, excludeTurns: true, ...(ephemeral ? { ephemeral } : {}) })
      : await this.req('thread/start', { ...o, ...(ephemeral ? { ephemeral } : {}), ...(base ? { baseInstructions: base } : {}) });
    const id = r.thread.id; this.loaded.add(id); this.threads.set(id, { emit, path: r.thread.path, busy: false });
    return { native: id, path: r.thread.path };
  }
  async turn({ native, text, images = [], audio, model, effort, perm = 'edit', cwd }) {
    const input = []; if (text) input.push({ type: 'text', text, text_elements: [] });
    for (const p of images) input.push({ type: 'localImage', path: p });
    if (audio) input.push({ type: 'localAudio', path: audio });
    const t = this.threads.get(native); if (!t) throw new Error('Codex 刚刚重启过，请再发一次'); t.busy = true; t.cancel = false;
    try { const r = await this.req('turn/start', { threadId: native, input, model: model || null, effort: effort || null, approvalPolicy: PERM[perm].approvalPolicy, sandboxPolicy: policy(perm, cwd), summary: 'auto' }); if (t.busy) t.turn ||= r?.turn?.id; if (t.cancel) await this.interrupt(native, t); }
    catch (e) { t.busy = false; throw e; }
  }
  async compact(native) { await this.req('thread/compact/start', { threadId: native }); }
  async goal(native, g) { if (g === null) return this.req('thread/goal/clear', { threadId: native }); return this.req('thread/goal/set', { threadId: native, objective: g.text ?? null, status: g.status || 'active', tokenBudget: g.budget ?? null }); }
  /** 正在回复时插一句，官方接口当场收下。 */
  async steer({ native, id, text, images = [] }) {
    const t = this.threads.get(native); if (!t?.busy || !t.turn || t.cancel) return false;
    await this.req('turn/steer', { threadId: native, clientUserMessageId: id, expectedTurnId: t.turn, input: [...(text ? [{ type: 'text', text, text_elements: [] }] : []), ...images.map((path) => ({ type: 'localImage', path }))] }, 15000); return 'in';
  }
  async interrupt(native, t) { if (t.turn) await this.req('turn/interrupt', { threadId: native, turnId: t.turn }, 15000).catch(() => {}); }
  /** 回合编号可能还没返回，先记下“要停”，等它一到就停。 */
  async stop(native) { const t = this.threads.get(native); if (!t?.busy) return; t.cancel = true; for (const [k, a] of this.asks) if (a.x.threadId === native) this.answer(k, { allow: false }); await this.interrupt(native, t); }
  async models() { await this.up(); const r = await this.req('model/list', { limit: 100 }); return r.data.filter((m) => !m.hidden).map((m) => ({ id: m.model, name: m.displayName, def: m.isDefault, efforts: m.supportedReasoningEfforts.map((e) => e.reasoningEffort), effort: m.defaultReasoningEffort, audio: m.inputModalities.includes('audio') })); }
  async limits() { await this.up(); const r = await this.req('account/rateLimits/read', {}); const w = (x) => x && { pct: x.usedPercent, mins: x.windowDurationMins, reset: x.resetsAt ? x.resetsAt * 1000 : null }; return { plan: r.rateLimits.planType, windows: [w(r.rateLimits.primary), w(r.rateLimits.secondary)].filter(Boolean) }; }
  /** 一次性的小任务（整理语音用）：不落盘、只读、不给权限。 */
  async oneShot({ text, audio, model, effort = 'low', base, cwd, ms = 90000 }) {
    let out = '', usage = null, done; const fin = new Promise((r) => { done = r; });
    const { native } = await this.open({ model, perm: 'none', cwd, ephemeral: true, base, emit: (e) => { if (e.t === 'item' && e.row.role === 'assistant') out = e.row.text; if (e.t === 'context') usage = e.last; if (e.t === 'ask') this.answer(e.id, { allow: false }); if (e.t === 'done') done(e); } });
    const t = this.threads.get(native), timer = setTimeout(() => done({ status: 'failed', error: '超时' }), ms);
    try {
      t.busy = true; await this.req('turn/start', { threadId: native, input: [...(text ? [{ type: 'text', text, text_elements: [] }] : []), ...(audio ? [{ type: 'localAudio', path: audio }] : [])], effort, approvalPolicy: 'never', sandboxPolicy: { type: 'readOnly', networkAccess: false } });
      const r = await fin; if (r.error === '超时') await this.stop(native).catch(() => {}); if (r.status !== 'completed') throw new Error(clip(r.error || r.status, 300));
      return { text: out.trim(), usage };
    } finally { clearTimeout(timer); this.threads.delete(native); this.loaded.delete(native); this.req('thread/unsubscribe', { threadId: native }).catch(() => {}); }
  }
  close(soft) { const p = this.p; this.drop('Codex 已关闭'); if (soft) return endSoft(p); killTree(p); }
}
