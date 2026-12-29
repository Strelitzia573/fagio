// 用假引擎测对话核心：不联网，不花额度，数据放临时文件夹
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.SWITCHBOARD_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-hub-'));
const { Hub } = await import('../lib/hub.mjs'); const { cleanConfig } = await import('../lib/util.mjs');
const nap = (ms = 15) => new Promise((r) => setTimeout(r, ms));
class Fake { constructor() { this.sent = []; this.stops = 0; this.n = 0; } async open(o) { this.emit = o.emit; if (this.gate) await this.gate; if (this.boom) throw new Error(this.boom); return { native: o.native || (this.tag ||= Math.random().toString(36).slice(2, 6)) + ++this.n }; } async turn(o) { this.sent.push(o.text); if (this.hold) return; this.say('好'); } say(t) { this.emit({ t: 'item', row: { role: 'assistant', text: t } }); this.emit({ t: 'done', status: 'completed' }); } async stop() { this.stops++; if (!this.deaf) this.emit({ t: 'done', status: 'interrupted' }); } async goal() {} close() {} }
const E = { claude: new Fake(), codex: new Fake(), agy: new Fake() }, hub = new Hub({ importer: false, engines: E });
const fresh = (p = 'codex') => { for (const e of Object.values(E)) Object.assign(e, { gate: null, boom: null, hold: false, deaf: false, sent: [], stops: 0 }); return hub.create({ provider: p, cwd: os.tmpdir(), project: 't' }); };
const rows = (id) => hub.get(id).msgs, say = (id, text, provider = 'codex', o = {}) => hub.send(id, { text, provider, perm: 'edit', images: [], ...o });
after(() => hub.close());

test('启动失败：原文还在，标成没送达，重试后只剩一份', async () => {
  const id = fresh(); E.codex.boom = '程序打不开'; await say(id, '几千字的小说'); await nap();
  let m = rows(id); assert.equal(m[0].text, '几千字的小说'); assert.equal(m[0].meta.failed, true); assert.equal(m[1].meta.kind, 'error'); assert.equal(hub.L(id).busy, false);
  E.codex.boom = null; await hub.send(id, { retry: m[0].seq, text: '', provider: 'codex', perm: 'edit', now: true }); await nap();
  m = rows(id); assert.deepEqual(m.map((x) => x.role), ['user', 'assistant']); assert.equal(m[0].text, '几千字的小说'); assert.equal(m[0].meta?.failed, undefined);
});
test('还在启动时点停止：立刻停下，之后也不会偷偷发出去', async () => {
  const id = fresh(); let go; E.codex.gate = new Promise((r) => { go = r; }); await say(id, '别发'); await hub.stop(id); assert.equal(hub.L(id).busy, false); go(); await nap(); assert.deepEqual(E.codex.sent, []); assert.equal(rows(id)[0].meta.failed, true);
});
test('回复中点停止只收尾一次；失败后排队的消息先停住', async () => {
  const id = fresh(); E.codex.hold = true; await say(id, '一'); await nap(); await say(id, '二'); assert.equal(hub.state(id).queue.length, 1); E.codex.emit({ t: 'done', status: 'failed', error: '断了' }); await nap();
  assert.equal(hub.state(id).paused, true); assert.deepEqual(E.codex.sent, ['一']); hub.resume(id); await nap(); assert.deepEqual(E.codex.sent, ['一', '二']); await hub.stop(id); await hub.stop(id); assert.equal(rows(id).filter((x) => x.text === '你中断了这一轮').length, 1);
});
test('换模型：交接排在用户消息前面，失败不改归属，换回来不重复交接', async () => {
  const id = fresh(); await say(id, '主角叫陆青崖'); await nap(); E.claude.boom = 'x'; await say(id, '他是谁', 'claude'); await nap(); assert.equal(hub.get(id).conv.area, 'codex'); assert.ok(hub.handoffFor(id, 'claude'), '失败后还要重新交接');
  E.claude.boom = null; const f = rows(id).find((x) => x.meta?.failed); await hub.send(id, { retry: f.seq, text: '', provider: 'claude', perm: 'edit', now: true }); await nap(); assert.match(E.claude.sent[0], /主角叫陆青崖[\s\S]*他是谁$/); assert.equal(hub.get(id).conv.area, 'claude');
  const m = rows(id), h = m.findIndex((x) => x.meta?.kind === 'handoff'); assert.equal(m[h + 1].text, '他是谁'); assert.match(hub.note(id, m[h].seq).text, /陆青崖/); assert.equal(hub.handoffFor(id, 'claude'), null);
});
test('改过的交接内容在目标模式下也会送到', async () => {
  const id = fresh(); await say(id, '你好'); await nap(); await say(id, '写完第一章', 'claude', { goal: true, handoff: '我改过的交接' }); await nap(); const file = E.claude.sent[0].match(/在 (.+?\.md)/)[1]; assert.equal(fs.readFileSync(file, 'utf8'), '我改过的交接'); assert.equal(hub.get(id).conv.goal.status, 'complete');
});
test('GPT 目标空转两轮就自动暂停，还在干活时不打断', async () => {
  const id = fresh(), calls = [], e = E.codex; e.hold = true; e.goal = async (n, g) => { calls.push(g.status || 'set'); }; await say(id, '建文件', 'codex', { goal: true }); await nap(); e.emit({ t: 'goal', goal: { text: '建文件', status: 'active' } });
  const round = async (...items) => { e.emit({ t: 'busy' }); for (const r of items) e.emit({ t: 'item', row: r }); e.emit({ t: 'done', status: 'completed' }); await nap(2); }, tool = (t) => ({ role: 'tool', text: t, meta: { name: '命令' } }), ok = { role: 'assistant', text: '做好了' };
  await round(tool('写 1'), ok); await round(ok); await round(tool('写 2'), ok); await round(tool('写 1'), ok); assert.ok(!calls.includes('paused')); await round(ok); assert.equal(calls.filter((x) => x === 'paused').length, 1); assert.match(rows(id).at(-1).text, /自动暂停/); delete e.goal;
});
test('网页改不了程序路径，乱填的设置不生效', () => {
  assert.deepEqual(cleanConfig({ bins: { codex: 'C:/bad.exe' }, port: 1, defaults: null, voice: { tidy: 'x' } }), { voice: {} }); hub.setConfig({ bins: { codex: 'C:/bad.exe' }, defaults: null }); assert.ok(!hub.cfg.bins.codex); assert.ok(hub.cfg.defaults.provider);
  assert.equal(hub.setProject('t', { pinned: 1, alias: ' 小说 ' }).t.alias, '小说');
});
test('停止只停当前这句，排队的话还在，可以继续或清空', async () => {
  const id = fresh(); E.codex.hold = true; await say(id, '一'); await nap(); await say(id, '二'); await say(id, '三'); await hub.stop(id); await nap(); assert.deepEqual([hub.state(id).queue.length, hub.state(id).paused], [2, true]); hub.unqueue(id); assert.deepEqual([hub.state(id).queue.length, hub.state(id).paused], [0, false]);
});
test('文件夹不在了：不发送、不偷偷换地方，重新选择后恢复', async () => {
  const gone = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-gone-')), to = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-new-')); fresh(); const id = hub.create({ provider: 'codex', cwd: gone, project: 't' }); fs.rmdirSync(gone);
  await assert.rejects(say(id, '改文件'), /找不到这个对话的文件夹/); assert.equal(rows(id).length, 0); assert.equal(hub.get(id).missing, gone); hub.relocate(id, to); assert.equal(hub.get(id).missing, null); await say(id, '改文件'); await nap(); assert.equal(E.codex.sent.length, 1); assert.throws(() => hub.create({ provider: 'codex', cwd: gone }), /不存在/);
});
test('改一句重来：旧版本归档留底，当前对话退回去并重新带上前文', async () => {
  const id = fresh(); let killed = 0; E.claude.kill = () => killed++; await say(id, '甲', 'claude'); await nap(); await say(id, '乙', 'claude'); await nap(); const u = rows(id).filter((x) => x.role === 'user')[1]; await say(id, '丙', 'claude', { edit: u.seq }); await nap();
  assert.deepEqual(rows(id).filter((x) => x.role === 'user').map((x) => x.text), ['甲', '丙']); assert.match(E.claude.sent.at(-1), /甲[\s\S]*丙$/); assert.doesNotMatch(E.claude.sent.at(-1), /乙/); assert.equal(killed, 1); const old = hub.list().find((c) => /改之前/.test(c.title)); assert.equal(old.archived, 1); assert.equal(old.msgs, 4);
});
test('规则只跟着自己的项目走，改动后才重发', async () => {
  hub.setConfig({ rules: { '*': '说中文', t: '别改设定' } }); const id = fresh(), o = hub.create({ provider: 'agy', cwd: os.tmpdir(), project: '英语' }); await say(id, '一'); await nap(); await say(id, '二'); await nap(); await say(o, '三', 'agy'); await nap();
  assert.match(E.codex.sent[0], /说中文[\s\S]*别改设定[\s\S]*一$/); assert.equal(E.codex.sent[1], '二'); assert.doesNotMatch(E.agy.sent[0], /别改设定/); hub.setConfig({ rules: {} }); await say(id, '四'); await nap(); assert.match(E.codex.sent[2], /已经取消/);
});

test('官方软件正开着：先排队不发送，放手后自动发，可以撤回', async () => {
  const id = fresh(); await say(id, '一'); await nap(); let on = true; hub.holder = () => on ? { provider: 'codex', busy: false } : null; hub.holdMs = 20;
  await say(id, '二'); await nap(30); assert.deepEqual(E.codex.sent, ['一']); assert.match(hub.state(id).hold, /ChatGPT/); assert.equal(rows(id).length, 2); await say(id, '三'); await nap(30); assert.equal(hub.state(id).queue.length, 2);
  on = false; await nap(80); assert.deepEqual(E.codex.sent, ['一', '二', '三']); assert.equal(hub.state(id).hold, undefined); on = true; await say(id, '四'); hub.unqueue(id); on = false; await nap(60); assert.equal(E.codex.sent.length, 3); hub.holder = () => null;
});
test('官方软件里新聊的内容会补进来，不重复；换模型时能交接，自己不用再看', async () => {
  const id = fresh(); await say(id, '主角叫陆青崖'); await nap(); const mark = { n: 2, ts: 1 }; hub.q.mark.run(JSON.stringify(mark), id, 'codex');
  const add = [{ role: 'assistant', text: '好' }, { role: 'user', text: '他养了只猫叫听雨', ts: 5 }, { role: 'assistant', text: '记住了', ts: 6 }]; assert.equal(hub.merge(id, 'codex', { mark: { n: 5, ts: 6 }, rows: add }), 2);
  assert.deepEqual(rows(id).map((x) => x.text), ['主角叫陆青崖', '好', '他养了只猫叫听雨', '记住了']); assert.equal(hub.handoffFor(id, 'codex'), null); assert.match(hub.handoffFor(id, 'claude').text, /听雨/); assert.equal(hub.merge(id, 'codex', { mark: { n: 5, ts: 6 }, rows: [] }), 0);
});
test('末尾分叉当场分开：原对话之后再聊，不会带进分叉', async () => {
  const id = fresh(); await say(id, '甲'); await nap(); const { conv: b } = await hub.fork(id, rows(id).at(-1).seq), n1 = hub.q.bind.get(id, 'codex').native, n2 = hub.q.bind.get(b, 'codex').native; assert.ok(n2); assert.notEqual(n1, n2); await say(id, '乙'); await nap(); await say(b, '丙'); await nap();
  assert.equal(hub.q.bind.get(b, 'codex').native, n2); assert.deepEqual(rows(b).filter((x) => x.role === 'user').map((x) => x.text), ['甲', '丙']); assert.equal(E.codex.sent.at(-1), '丙');
});
test('改一句重来时，之前改过的交接内容作废；暂停的队列不会被带着跑', async () => {
  const id = fresh(); await say(id, '甲'); await nap(); await say(id, '乙'); await nap(); const u = rows(id).filter((x) => x.role === 'user')[1]; hub.L(id).paused = true; hub.L(id).queue = [{ id: 'q', text: '排队', provider: 'codex', images: [] }];
  await say(id, '丙', 'claude', { edit: u.seq, handoff: '里面有乙' }); await nap(); assert.doesNotMatch(E.claude.sent.at(-1), /乙/); assert.match(E.claude.sent.at(-1), /甲[\s\S]*丙$/); assert.deepEqual([hub.state(id).queue.length, hub.state(id).paused], [1, true]);
});
test('两个同名文件夹的规则互不影响', async () => {
  const mk = () => { const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sb-same-')), '素材'); fs.mkdirSync(d); return d; }, A = mk(), B = mk(), { projKey } = await import('../lib/util.mjs'); fresh(); hub.setConfig({ rules: { [projKey('素材', A)]: '写古风' } });
  const a = hub.create({ provider: 'codex', cwd: A }), b = hub.create({ provider: 'agy', cwd: B }); await say(a, '一'); await say(b, '二', 'agy'); await nap(); assert.match(E.codex.sent[0], /写古风/); assert.doesNotMatch(E.agy.sent[0], /写古风/); hub.setConfig({ rules: {} });
});

test('不想等：完整分出一份，排队的话按顺序发到新对话', async () => {
  const id = fresh(); await say(id, '一'); await nap(); const n = hub.q.bind.get(id, 'codex').native; hub.holder = (p, x) => x === n ? { provider: 'codex', busy: false } : null; await say(id, '二'); await say(id, '三'); const { conv } = await hub.split(id); await nap(40);
  assert.deepEqual(rows(conv).filter((x) => x.role === 'user').map((x) => x.text), ['一', '二', '三']); assert.equal(rows(id).length, 2); assert.equal(hub.state(id).queue.length, 0); hub.holder = () => null;
});
test('编辑重发后无原生绑定时，官方同步进来的历史不会被跳过', async () => {
  const id = fresh(); await say(id, '一'); await nap(); hub.q.mark.run(JSON.stringify({ n: 2, ts: 1 }), id, 'codex');
  hub.merge(id, 'codex', { mark: { n: 4, ts: 6 }, rows: [{ role: 'user', text: '官方里加的设定', ts: 5 }, { role: 'assistant', text: '收到', ts: 6 }] });
  await say(id, '末尾错误消息'); await nap(); const u = rows(id).filter((x) => x.role === 'user').at(-1);
  await say(id, '改正后的消息', 'codex', { edit: u.seq }); await nap();
  assert.match(E.codex.sent.at(-1), /官方里加的设定[\s\S]*改正后的消息$/);
});
test('官方同步连续重叠去重：去重尾首延迟重复，但不吞掉新发的相同短句“继续”', async () => {
  const id = fresh(); await say(id, '继续'); await nap(); hub.q.mark.run(JSON.stringify({ n: 2, ts: 1 }), id, 'codex');
  const n = hub.merge(id, 'codex', { mark: { n: 4, ts: 10 }, rows: [{ role: 'user', text: '继续', ts: 9 }, { role: 'assistant', text: '第二段', ts: 10 }] });
  assert.equal(n, 2); assert.deepEqual(rows(id).filter((x) => x.role === 'user').map((x) => x.text), ['继续', '继续']);
});
test('快速切引擎时，上一家的 own 标记会正常清掉且定时器互不取消', async () => {
  const id = fresh(); await say(id, '先问GPT', 'codex'); await nap();
  E.claude.hold = true; await say(id, '马上切Claude', 'claude'); await nap();
  await hub.index(id, 'codex'); assert.equal(hub.L(id).own.codex, false);
  await hub.stop(id); await nap();
});
test('Claude 延迟分叉后先换 GPT 聊，再回 Claude 会补交中间剧情', async () => {
  const id = fresh('claude'); await say(id, '第一章', 'claude'); await nap();
  const fakeFile = path.join(os.tmpdir(), `sb-cl-${Date.now()}.jsonl`); fs.writeFileSync(fakeFile, '{"type":"assistant","uuid":"u-1"}\n');
  const nid = hub.copyConv(id, { src_provider: 'claude', src_id: 'fake-cl', src_path: fakeFile, fork_at: 'u-1', fork_seq: 2, title: '分叉测试' }, 2);
  hub.db.prepare('INSERT INTO conv(id,title,cwd,project,area,created,updated,src_provider,src_id,src_path,msgs,hidden) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)').run('claude:fake-cl', '源', os.tmpdir(), 't', 'claude', 1, 1, 'claude', 'fake-cl', fakeFile, 2);
  assert.equal(hub.handoffFor(nid, 'claude'), null);
  await say(nid, 'GPT加的新剧情', 'codex'); await nap();
  const h = hub.handoffFor(nid, 'claude'); assert.ok(h); assert.match(h.text, /GPT加的新剧情/); assert.doesNotMatch(h.text, /第一章/);
  fs.rmSync(fakeFile, { force: true });
});
test('存在两个同名目录时，禁止回退继承旧的按名称存放的规则', async () => {
  const mk = () => { const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sb-dup-')), '共名'); fs.mkdirSync(d); return d; }, A = mk(), B = mk(); fresh();
  hub.setConfig({ rules: { 共名: '旧规则' } }); const a = hub.create({ provider: 'codex', cwd: A }), b = hub.create({ provider: 'agy', cwd: B });
  await say(a, '测试A'); await say(b, '测试B', 'agy'); await nap();
  assert.doesNotMatch(E.codex.sent[0], /旧规则/); assert.doesNotMatch(E.agy.sent[0], /旧规则/); hub.setConfig({ rules: {} });
});
test('分流 split 失败时保留未发送消息并暂停队列', async () => {
  const id = fresh(); await say(id, '一'); await nap(); const n = hub.q.bind.get(id, 'codex').native; hub.holder = (p, x) => x === n ? { provider: 'codex', busy: false } : null;
  const pic = path.join(process.env.SWITCHBOARD_DATA, 'uploads', '会丢的图.png'); fs.mkdirSync(path.dirname(pic), { recursive: true }); fs.writeFileSync(pic, 'x'); const before = hub.list().length;
  await say(id, '二', 'codex', { images: ['会丢的图.png'] }); await say(id, '三'); fs.rmSync(pic);
  await assert.rejects(hub.split(id), /图片已失效/);
  assert.deepEqual(hub.state(id).queue.map((x) => x.text), ['二', '三']); assert.equal(hub.list().length, before);      // 也没留下空的分叉
  hub.holder = () => null; hub.unqueue(id);
});
test('重试带失效图片的消息时不删除原消息；unqueue 返回完整条目', async () => {
  const id = fresh(); E.codex.boom = '挂了'; await say(id, '重要正文'); await nap();
  const m = rows(id)[0]; hub.q.setMeta.run(JSON.stringify({ failed: true, images: ['丢失.png'] }), id, m.seq);
  E.codex.boom = null; await assert.rejects(hub.send(id, { retry: m.seq, text: '', provider: 'codex', perm: 'edit', now: true }), /图片已失效/);
  assert.equal(rows(id)[0].text, '重要正文');
  E.codex.hold = true; await say(id, '先发'); await nap(); await say(id, '排队草稿');
  const qid = hub.state(id).queue[0].id, got = hub.unqueue(id, qid);
  assert.equal(got.text, '排队草稿'); assert.equal(got.provider, 'codex'); await hub.stop(id); await nap();
});
test('停止后立即切引擎：旧引擎迟到启动或迟到 done 不会覆盖或打断新回合', async () => {
  const id = fresh('codex'); let goOld; E.codex.gate = new Promise((r) => { goOld = r; });
  await say(id, '旧话', 'codex'); await hub.stop(id);
  E.agy.hold = true; await say(id, '新话', 'agy'); await nap();
  goOld(); await nap();
  assert.equal(hub.L(id).provider, 'agy'); assert.equal(hub.L(id).busy, true);
  E.codex.emit({ t: 'done', status: 'completed' }); await nap();
  assert.equal(hub.L(id).busy, true);
  E.agy.say('新回复'); await nap(); assert.equal(hub.L(id).busy, false);
});
test('项目名为 constructor 时不因原型链崩溃，且同名工具不同输出不被误吞', async () => {
  fresh(); const id = hub.create({ provider: 'codex', cwd: os.tmpdir(), project: 'constructor' });
  hub.setConfig({ rules: {} }); await say(id, '测试原型链'); await nap();
  assert.equal(E.codex.sent[0], '测试原型链');
  hub.q.mark.run(JSON.stringify({ n: 2, ts: 1 }), id, 'codex');
  hub.add(id, { role: 'tool', provider: 'codex', text: 'run', meta: { name: 'Bash', output: 'out1' }, ts: 2 });
  const added = hub.merge(id, 'codex', { mark: { n: 4, ts: 5 }, rows: [{ role: 'tool', text: 'run', meta: { name: 'Bash', output: 'out2' }, ts: 5 }] });
  assert.equal(added, 1);
});

// ── 和官方软件互通：用假的读取器模拟“原生会话文件”，走真正的同步和记账 ──
const world = (p = 'codex') => {
  const id = fresh(p), file = path.join(os.tmpdir(), `sb-native-${Math.random().toString(36).slice(2)}`), N = []; fs.writeFileSync(file, '');
  const put = (role, text, dt = 0, more = {}) => { N.push({ role, text, ts: Date.now() + dt, ...more }); fs.appendFileSync(file, 'x'); };
  const old = { worker: hub.worker, ask: hub.ask, pathOf: hub.pathOf }; let gate = null;
  hub.worker = { postMessage() {}, on() {}, terminate() {} }; hub.pathOf = () => file;
  hub.ask = async (o) => { const s = fs.statSync(file), all = [...N], { Importer } = await import('../lib/importer.mjs'); if (gate) { if (gate === 'timeout') return null; await gate; } else await nap(5); return { mark: { n: all.length, ts: all.at(-1)?.ts ?? null, size: s.size, mt: Math.floor(s.mtimeMs) }, rows: Importer.fresh(all, o.mark) }; };
  return { id, put, N, gate: (g) => { gate = g; }, end: () => { Object.assign(hub, { ask: old.ask, pathOf: old.pathOf, worker: old.worker }); fs.rmSync(file, { force: true }); } };
};
const talk = (id) => hub.get(id, { limit: 400 }).msgs.filter((x) => x.role === 'user' || x.role === 'assistant').map((x) => x.text);
test('官方新增很多条时，两次同步同时来也只补一遍', async () => {
  const w = world(); try {
    await say(w.id, '开头'); await nap(); w.put('user', '开头'); w.put('assistant', '好'); await hub.index(w.id, 'codex'); assert.equal(talk(w.id).length, 2);
    for (let i = 0; i < 40; i++) { w.put('user', `问${i}`, 6e5 + i); w.put('assistant', `答${i}`, 6e5 + i); }
    await Promise.all([hub.pull(w.id), hub.pull(w.id), hub.pull(w.id)]); assert.equal(talk(w.id).length, 82); assert.equal(await hub.pull(w.id), 0);
  } finally { w.end(); }
});
test('首轮聊完还没记账就关掉、又去官方接着聊：回来能补上，自己那轮不重复', async () => {
  const w = world(); try {
    await say(w.id, '主角叫陆青崖'); await nap(); hub.L(w.id).own = {};      // 相当于重启：内存里的标记没了，记账也没做
    w.put('user', '<用户的长期要求>\n短句\n</用户的长期要求>\n\n主角叫陆青崖'); w.put('tool', 'ls', 0, { meta: { name: '命令' } }); w.put('assistant', '好'); w.put('user', '他养了猫', 9e5); w.put('assistant', '记住了', 9e5);
    assert.equal(await hub.pull(w.id), 2); assert.deepEqual(talk(w.id), ['主角叫陆青崖', '好', '他养了猫', '记住了']); assert.match(hub.handoffFor(w.id, 'claude').text, /他养了猫/); assert.equal(hub.handoffFor(w.id, 'codex'), null);
  } finally { w.end(); }
});
test('发送前读取超时：官方那段之后仍会补上，自己这轮（含工具）不重复', async () => {
  const w = world(); try {
    await say(w.id, '一'); await nap(); w.put('user', '一'); w.put('assistant', '好'); await hub.index(w.id, 'codex');
    w.put('user', '官方问', -9e5); w.put('assistant', '官方答', -9e5); w.gate('timeout'); await say(w.id, '二'); await nap(); w.gate(null);
    w.put('user', '二'); w.put('tool', 'dir', 0, { meta: { name: '命令', output: 'x' } }); w.put('assistant', '好'); await hub.index(w.id, 'codex'); await hub.pull(w.id);
    assert.deepEqual([...talk(w.id)].sort(), ['一', '二', '好', '好', '官方答', '官方问'].sort()); assert.equal(rows(w.id).filter((x) => x.role === 'tool').length, 0);
  } finally { w.end(); }
});
test('官方里聊过 → 改写重发 → 第一次没发出去 → 重试：官方那段仍会交接', async () => {
  const id = fresh(); await say(id, '一'); await nap(); hub.q.mark.run(JSON.stringify({ n: 2, ts: 1 }), id, 'codex');
  hub.merge(id, 'codex', { mark: { n: 4, ts: 6 }, rows: [{ role: 'user', text: '他叫听雨', ts: 5 }, { role: 'assistant', text: '收到', ts: 6 }] }); await say(id, '写错的'); await nap();
  const turn = E.codex.turn; E.codex.turn = async () => { throw new Error('断网'); }; await say(id, '改好的', 'codex', { edit: rows(id).findLast((x) => x.role === 'user').seq }); await nap(); E.codex.turn = turn;
  const f = rows(id).find((x) => x.meta?.failed), again = () => hub.send(id, { retry: f.seq, text: '', provider: 'codex', perm: 'edit', now: true }), r = await Promise.allSettled([again(), again()]); await nap();
  assert.match(E.codex.sent.at(-1), /他叫听雨[\s\S]*改好的$/); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1); assert.equal(rows(id).filter((x) => x.role === 'user' && !x.text).length, 0); assert.equal(hub.state(id).queue.length, 0);
});
test('GPT 的目标在跑时给 Claude 排一句：等目标做完再发，目标不会被误标完成', async () => {
  const id = fresh(), e = E.codex, goal = (status) => e.emit({ t: 'goal', goal: { text: '写完', status } }); e.hold = true; await say(id, '写完', 'codex', { goal: true }); await nap(); goal('active'); await say(id, '你看看', 'claude');
  e.say('第一轮写了很多'); await nap(); assert.equal(E.claude.sent.length, 0); assert.equal(hub.get(id).conv.goal.status, 'active'); assert.match(hub.state(id).hold, /目标/); await say(id, '再看看', 'claude'); assert.equal(hub.state(id).queue.length, 2);
  e.emit({ t: 'busy' }); e.say('第二轮'); goal('complete'); await nap(260); assert.equal(E.claude.sent.length, 2); assert.equal(hub.get(id).conv.goal.status, 'complete'); assert.ok(talk(id).includes('第二轮')); assert.equal(hub.state(id).hold, undefined);
});
test('自己的进程正在退出时，不误报成官方软件占着', async () => {
  const { Pool } = await import('../lib/engines/pool.mjs'); let out; const x = { open: async () => ({ native: 'n' }), close: (soft) => soft ? new Promise((r) => { out = r; }) : 0 }, P = new Pool(() => x);
  await P.open({ conv: 'c', emit() {} }); const p = P.release('c'); assert.equal(P.has('c'), true); out(); await p; assert.equal(P.has('c'), false);
});
test('GPT 换着写法反复核实同一件事，不算新进展', async () => {
  const { progress } = await import('../lib/hub.mjs'), seen = new Set(), t = (cmd, output = '', k = 'run') => progress(seen, { role: 'tool', text: cmd, meta: { k, cmd, output } });
  assert.equal(t("$names = 'g1','g2'; foreach ($n in $names) { Set-Content -LiteralPath \"$n.txt\" -Value $n }"), true); assert.equal(t('Get-Content g1.txt,g2.txt', 'g1\r\ng2'), false); assert.equal(t('Get-Item g1.txt,g2.txt | Select-Object Name', 'Name\r\n----\r\ng1.txt\r\ng2.txt'), false);
  assert.equal(t("foreach ($n in 'g1') { if (-not (Test-Path $n)) { throw 'x' } }"), false); assert.equal(t('cat 设定.md', '陆青崖住在修伞铺，十五年前旧城失火，师父留下一把伞，柄上刻着半枚字，门外常有雨声，猫叫听雨，灯焰会变矮。'), true); assert.equal(t('type 设定.md', '陆青崖住在修伞铺，十五年前旧城失火'), false); assert.equal(t('', '', 'edit'), true);
});
test('只放行读取这段对话自己的交接记录', async () => {
  const { ownNote } = await import('../lib/engines/claude.mjs'), D = process.env.SWITCHBOARD_DATA, h = (...x) => path.join(D, 'handoff', ...x);
  assert.equal(ownNote('hub:a1', h('hub_a1.md')), true); assert.equal(ownNote('hub:a1', h('sent', 'hub_a1_123.md')), true); assert.equal(ownNote('hub:a1', h('hub_b2.md')), false); assert.equal(ownNote('hub:a1', h('..', 'config.json')), false); assert.equal(ownNote('hub:a1', h('hub_a1.md', '..', '..', 'hub.db')), false); assert.equal(ownNote('hub:a1', null), false);
});
test('排队的话存盘：重开后还在，先停着；取回时全部交还', async () => {
  const id = fresh(); E.codex.hold = true; await say(id, '一'); await nap(); await say(id, '二'); await say(id, '三', 'claude'); const h2 = new Hub({ importer: false, engines: {} });
  assert.deepEqual(h2.state(id).queue.map((x) => x.text), ['二', '三']); assert.equal(h2.state(id).paused, true); for (const t of h2.timers) clearTimeout(t); h2.db.close();
  assert.deepEqual(hub.unqueue(id).map((x) => x.text), ['二', '三']); assert.equal(hub.db.prepare('SELECT count(*) n FROM queue').get().n, 0); await hub.stop(id); await nap();
});
test('跑到一半切到全自动：正在等的和之后的权限都不再弹；提问仍然要你回答；切回来恢复弹窗', async () => {
  const id = fresh('agy'), e = E.agy, got = []; e.answer = (i, a) => { got.push([i, a.allow]); return true; }; e.hold = true; await say(id, '干活', 'agy'); await nap(); const ask = (i, kind = 'approve') => e.emit({ t: 'ask', id: i, kind, title: '运行命令' });
  ask('a1'); assert.equal(hub.state(id).asks.length, 1); assert.deepEqual(await hub.setPerm(id, 'full'), { now: true }); assert.deepEqual(got, [['a1', true]]); assert.equal(hub.state(id).asks.length, 0); ask('a2'); assert.deepEqual(got.at(-1), ['a2', true]); assert.equal(hub.state(id).asks.length, 0);
  ask('q1', 'question'); assert.equal(hub.state(id).asks.length, 1); await hub.setPerm(id, 'edit'); ask('a3'); assert.equal(hub.state(id).asks.length, 2); assert.equal(hub.get(id).conv.perm, 'edit'); await assert.rejects(hub.setPerm(id, 'root'), /没有这种权限/);
  await hub.setPerm(id, 'full'); await hub.stop(id); await nap(); e.hold = true; await say(id, '再来', 'agy', { perm: 'edit' }); await nap(); ask('a4'); assert.equal(hub.state(id).asks.length, 1); await hub.stop(id); await nap(); delete e.answer;
});
test('压缩线按模型各算各的；自己设了更低的以自己为准；Gemini 可以单独记默认权限', async () => {
  fresh(); hub.fileCache = { '.claude/settings.json': 0 }; const real = hub.ctxLimit, j = { '.claude/settings.json': { autoCompactWindow: 600000, modelSettings: { 'claude-x': { autoCompactWindow: 300000 } } }, '.codex/models_cache.json': { models: [{ slug: 'g-big', context_window: 500000, effective_context_window_percent: 95 }, { slug: 'g-small', context_window: 272000, effective_context_window_percent: 95 }] } };
  const st = fs.statSync; for (const f of Object.keys(j)) hub.fileCache[f] = { t: st(path.join(os.homedir(), f), { throwIfNoEntry: false })?.mtimeMs || 0, j: j[f] };
  assert.equal(real.call(hub, 'claude', 'claude-y', 1e6), 600000); assert.equal(real.call(hub, 'claude', 'claude-x', 1e6), 300000); assert.equal(real.call(hub, 'claude', 'claude-y', 200000), 200000); assert.equal(real.call(hub, 'codex', 'g-big', 258400), 475000); assert.equal(real.call(hub, 'codex', 'g-small'), 258400); assert.equal(real.call(hub, 'agy', 'gemini-4-neon', 1048576), 512000); assert.equal(real.call(hub, 'agy', 'gemini-3.8-flash'), 256000);
  hub.db.prepare("INSERT INTO conv(id,title,area,model,win,updated) VALUES('agy:lim','x','agy','gemini-9-neon-high',430000,1)").run(); assert.equal(real.call(hub, 'agy', 'gemini-9-neon', 1048576), 430000); assert.equal(real.call(hub, 'agy', 'gemini-9-neon-low'), 430000); hub.db.prepare("DELETE FROM conv WHERE id='agy:lim'").run();
  hub.setConfig({ autoCompact: { claude: 120000 } }); assert.equal(real.call(hub, 'claude', 'claude-y', 1e6), 120000); hub.setConfig({ autoCompact: { claude: 0 } }); hub.fileCache = {};
  assert.deepEqual(cleanConfig({ defaults: { perms: { agy: 'full', codex: 'root', x: 'full' } } }).defaults, { perms: { agy: 'full' } });
});

test('官方出了新模型、更新了程序：列表自己跟上；正在回复时先不换程序，答完再换', async () => {
  let ver = '1.0', made = []; const list = { claude: ['a'], codex: ['g1'], agy: ['n1'] }, mk = (p, i) => { const e = new Fake(); e.v = i.version; e.close = () => { e.closed = true; }; e.models = async () => list[p].map((id) => ({ id, name: id.toUpperCase(), efforts: [] })); made.push(p + i.version); return e; };
  const h = new Hub({ importer: false, find: async (p) => ({ installed: true, login: true, bin: p + '.exe', version: p === 'agy' ? ver : '1.0' }), make: mk }), ev = []; h.on('ev', (e) => e.t === 'models' && ev.push(e));
  try {
    await h.detectAll(); await h.checkNew(true); assert.deepEqual((await h.models('codex')).map((m) => m.id), ['g1']); ev.length = 0;
    list.codex.push('g2'); await h.checkNew(); assert.equal(ev.length, 0, '半小时内不重复问'); await h.checkNew(true); assert.deepEqual(ev, [{ t: 'models', provider: 'codex', fresh: ['G2'] }]); assert.deepEqual((await h.models('codex')).map((m) => m.id), ['g1', 'g2']);
    const id = h.create({ provider: 'agy', cwd: os.tmpdir(), project: 't' }), old = h.eng.agy; old.hold = true; await h.send(id, { text: '写', provider: 'agy', perm: 'edit', images: [] }); await nap(); ver = '2.0'; list.agy.push('n2'); ev.length = 0; h.newAt = {}; await h.checkNew(); assert.equal(h.eng.agy, old); assert.ok(!old.closed);
    old.say('好'); await nap(); h.newAt.ver = 0; await h.checkNew(); assert.equal(h.eng.agy.v, '2.0'); assert.equal(old.closed, true); assert.ok((await h.models('agy')).some((m) => m.id === 'n2'));
  } finally { await h.close(); }
});

test('停用 Claude：一次也不启动它的程序，发送、压缩、打开都拦下，旧对话能换别家接着聊；再启用就恢复', async () => {
  const asked = [], made = [], mk = (p) => { const e = new Fake(); e.close = () => { e.closed = true; }; e.models = async () => [{ id: p, name: p, efforts: [] }]; e.limits = async () => ({ windows: [] }); made.push(p); return e; };
  const h = new Hub({ importer: false, find: async (p) => { asked.push(p); return { installed: true, login: true, bin: p + '.exe', version: '1.0' }; }, make: mk });
  try {
    await h.detectAll(); const id = h.create({ provider: 'claude', cwd: os.tmpdir(), project: 't' }), old = h.eng.claude, m = (provider) => ({ text: '你好', provider, perm: 'edit', images: [] });
    old.hold = true; await h.send(id, m('claude')); await nap(); assert.throws(() => h.setConfig({ off: { claude: true } }), /正在回复/); assert.ok(!old.closed); old.say('在'); await nap();
    h.setConfig({ off: { claude: true } }); assert.equal(old.closed, true); assert.equal(h.eng.claude, undefined); assert.equal(h.info.claude.off, true); asked.length = made.length = 0;
    await h.detectAll(); await h.checkNew(true); await h.limits(); assert.ok(!asked.includes('claude')); assert.ok(!made.includes('claude')); assert.deepEqual(await h.models('claude', true), []); assert.ok(!('claude' in await h.limits()));
    await assert.rejects(h.send(id, m('claude')), /已停用/); await assert.rejects(h.compact(id), /已停用/); await assert.rejects(h.openIn(id), /已停用/);
    await h.send(id, m('codex')); await nap(); assert.equal(h.q.conv.get(id).area, 'codex'); assert.ok(h.db.prepare("SELECT count(*) n FROM msg WHERE conv=? AND provider='claude'").get(id).n > 0, '旧内容还在');
    h.setConfig({ off: { claude: false } }); await nap(); assert.ok(h.eng.claude); assert.equal(h.info.claude.login, true); assert.deepEqual(cleanConfig({ off: { claude: 'x' } }), {});
  } finally { h.setConfig({ off: { claude: false } }); await h.close(); }
});

test('正在回复时插话：能插就直接送进去，看到后变成正式消息；换了模型或停下时照旧排队，不丢', async () => {
  const id = fresh('claude'), e = E.claude, got = []; e.steer = (o) => { got.push(o); return true; }; e.hold = true;
  try {
    await say(id, '做事', 'claude'); await nap(); await say(id, '补一句', 'claude'); await nap(); assert.equal(got[0].text, '补一句'); assert.equal(hub.state(id).queue[0].steer, true); assert.throws(() => hub.unqueue(id, got[0].id), /已经送到/);
    e.emit({ t: 'steered', id: got[0].id }); assert.equal(hub.state(id).queue.length, 0); assert.equal(rows(id).at(-1).text, '补一句'); assert.equal(rows(id).at(-1).role, 'user');
    await say(id, '换个模型', 'claude', { model: 'other' }); await nap(); assert.equal(got.length, 1); assert.equal(hub.state(id).queue[0].steer, false); hub.unqueue(id);
    await say(id, '还没看到就停了', 'claude'); await nap(); assert.equal(got.length, 2); await hub.stop(id); await nap(); assert.equal(hub.state(id).queue[0].text, '还没看到就停了'); assert.equal(hub.state(id).queue[0].steer, false); assert.equal(hub.state(id).paused, true); hub.unqueue(id);
  } finally { delete e.steer; }
});

test('Gemini 一开始就是全自动：外部工具的确认不再弹；提问照样问；Claude 的高风险确认仍留给用户', async () => {
  for (const [p, n] of [['agy', 0], ['claude', 1]]) { const id = fresh(p), e = E[p], got = []; e.answer = (i, a) => { got.push(a.allow); return true; }; e.hold = true; await say(id, '看网页', p, { perm: 'full' }); await nap(); e.emit({ t: 'ask', id: 'x1', kind: 'approve', title: '使用浏览器' }); assert.equal(hub.state(id).asks.length, n); assert.equal(got.length, 1 - n); e.emit({ t: 'ask', id: 'x2', kind: 'question', title: '问' }); assert.equal(hub.state(id).asks.length, n + 1); await hub.stop(id); await nap(); delete e.answer; }
});

test('后台还有活：显示在忙；自己接着干时算新一轮，不丢内容，也不误标上一句', async () => {
  const id = fresh('claude'); await say(id, '去查一下', 'claude'); await nap(); const e = E.claude.emit, c = () => hub.list().find((x) => x.id === id); assert.equal(hub.L(id).busy, false);
  e({ t: 'bg', tasks: [{ id: 'a', text: '审代码' }] }); assert.equal(c().bg, 1); assert.equal(hub.state(id).bg[0].text, '审代码'); await assert.rejects(hub.openIn(id), /后台还有事/);
  e({ t: 'bg', tasks: [] }); e({ t: 'busy', self: true }); assert.equal(c().busy, true); assert.equal(c().bg, 0); e({ t: 'item', row: { role: 'assistant', text: '查完了' } });
  await say(id, '然后呢', 'claude'); assert.equal(hub.state(id).queue.length, 1, '它自己在说时，新的话要排队或插进去'); hub.L(id).queue = [];
  e({ t: 'done', status: 'failed', error: '断了' }); await nap(); assert.equal(c().busy, false); assert.deepEqual(rows(id).map((x) => x.text), ['去查一下', '好', '查完了', '断了']); assert.ok(!rows(id)[0].meta?.failed);
  await say(id, '再来', 'claude'); await nap(); hub.L(id).busy = false; const run = E.claude.emit; hub.L(id).run = null; run({ t: 'busy', self: true }); run({ t: 'done', status: 'completed' }); assert.equal(hub.L(id).busy, false);
});

test('Claude 后台有活时：换别家先排队，做完再发；权限改了马上算数', async () => {
  const id = fresh('claude'), was = hub.holdMs; hub.holdMs = 20; await say(id, '去查一下', 'claude', { perm: 'full' }); await nap(); const e = E.claude.emit, set = [], ans = []; E.claude.setPerm = async (_, p) => set.push(p); E.claude.answer = (i, a) => { ans.push(a); return true; };
  e({ t: 'bg', tasks: [{ id: 'a', text: '审代码' }] }); hub.L(id).run = null; await say(id, '你来说', 'codex'); assert.equal(hub.state(id).queue.length, 1); assert.match(hub.state(id).hold, /后台还有事/); assert.equal(E.codex.sent.length, 0);
  await hub.setPerm(id, 'ask'); assert.deepEqual(set, ['ask']);
  e({ t: 'bg', tasks: [] }); e({ t: 'busy', self: true }); e({ t: 'ask', id: 'q1', kind: 'approve', title: '写文件' }); assert.equal(ans.length, 0); assert.equal(hub.state(id).asks.length, 1); hub.answer(id, 'q1', { allow: false });
  e({ t: 'item', row: { role: 'assistant', text: '查完了' } }); e({ t: 'done', status: 'completed' }); hub.L(id).bgAt = 0; await nap(120); assert.equal(E.codex.sent.length, 1); assert.ok(rows(id).some((x) => x.text === '查完了')); hub.holdMs = was; delete E.claude.setPerm; delete E.claude.answer;
});
test('图片路径要整条对上才给；GPT 的步骤图不会把后台弄崩', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-pic-')), png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); fs.mkdirSync(path.join(dir, 'in')); for (const f of ['in/a.png', 'a.png']) fs.writeFileSync(path.join(dir, f), png); fs.writeFileSync(path.join(dir, 'fake.png'), 'secret');
  fresh(); const id = hub.create({ provider: 'codex', cwd: dir, project: 't' }); await say(id, '看 ![图](in/a.png) 和 ![假](fake.png)'); await nap(); const at = (p) => hub.picFile(id, 1, p); assert.equal(at('in/a.png'), path.join(dir, 'in/a.png').replaceAll('/', path.sep)); assert.equal(at('a.png'), null); assert.equal(at('fake.png'), null);
  const { Codex } = await import('../lib/engines/codex.mjs'), c = new Codex({ bin: 'x', config: () => ({}) }), got = []; c.threads.set('t', { emit: (x) => got.push(x) });
  c.on({ method: 'item/completed', params: { threadId: 't', item: { id: 'i', type: 'mcpToolCall', server: 's', tool: 'shot', arguments: {}, result: { content: [{ type: 'image', data: png.toString('base64'), mimeType: 'image/png' }] } } } }); assert.equal(got[0].row.meta.pics.length, 1);
});

test('在官方 Claude 里跑着：这边也亮灯，等批准时变黄，跑完灭掉；自己在跑时不重复算', async () => {
  const id = fresh('claude'); await say(id, '一', 'claude'); await nap(); const n = hub.q.bind.get(id, 'claude').native, ev = [], on = (e) => { if (e.t === 'out') ev.push(e.out && e.out.wait); }, c = () => hub.list().find((x) => x.id === id).out; hub.on('ev', on);
  const m = new Map([[n, { since: 5, wait: false }]]); hub.running = () => m; hub.watchOut(); hub.watchOut(); assert.equal(c().since, 5); assert.equal(hub.state(id).out.wait, false); m.set(n, { since: 6, wait: true }); hub.watchOut(); assert.equal(c().wait, true);
  hub.L(id).busy = true; hub.watchOut(); assert.equal(c(), null); hub.L(id).busy = false; hub.watchOut(); m.clear(); hub.watchOut(); assert.equal(c(), null); assert.deepEqual(ev, [false, true, null, true, null]); hub.off('ev', on); delete hub.running;
});

test('今日用量：总数包含缓存，命中率按 token 算', () => {
  const add = hub.db.prepare("INSERT INTO usage VALUES(?,'agy','m',?,date('now','localtime'),'n','t',?,?,?,?)"); add.run('t1', Date.now(), 10, 900, 90, 50); add.run('t2', Date.now(), 0, 100, 0, 50);
  const t = hub.today().agy; assert.equal(t.n, 200); assert.equal(t.all, 1200); assert.equal(t.hit, 1000 / 1100); hub.db.prepare("DELETE FROM usage WHERE key IN ('t1','t2')").run();
});
