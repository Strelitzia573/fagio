import { get, post, listen, until, tmp, show } from './live.mjs'; import fs from 'node:fs'; import path from 'node:path';
await listen(); const ms = await get('/api/models?provider=codex'); console.log('models', ms.map((m) => m.id + (m.audio ? '(听)' : '')).join(' '));
const model = 'gpt-6-luna', cwd = tmp(), base = { provider: 'codex', model, effort: 'low' };
const { conv } = await post('/api/new', { cwd, project: '__测试', provider: 'codex' });
let t = Date.now(), first; until((e) => e.t === 'delta' && e.conv === conv).then(() => { first = Date.now() - t; });
await post('/api/send', { conv, ...base, perm: 'edit', text: '记住暗号：青梅煮酒。只回复“记住了”。' }); await until((e) => e.t === 'done' && e.conv === conv); console.log('首字', first, 'ms 总', Date.now() - t);
const ask = until((e) => e.t === 'ask' && e.conv === conv); await post('/api/send', { conv, ...base, perm: 'ask', text: '新建文件 a.txt，内容是我的暗号。只做这一步。' });
const a = await Promise.race([ask, until((e) => e.t === 'done' && e.conv === conv)]); console.log('权限弹窗', a.t, a.title, (a.detail || '').slice(0, 120));
const done = until((e) => e.t === 'done' && e.conv === conv);
if (a.t === 'ask') { await post('/api/answer', { conv, id: a.id, allow: true }); const again = async () => { for (;;) { const e = await until((e) => (e.t === 'ask' || e.t === 'done') && e.conv === conv).catch(() => null); if (!e || e.t === 'done') return; await post('/api/answer', { conv, id: e.id, allow: true }); } }; again(); await done; }
console.log('文件', fs.readdirSync(cwd).map((f) => f + '=' + fs.readFileSync(path.join(cwd, f), 'utf8').trim()));
const d2 = until((e) => e.t === 'done' && e.conv === conv, 60000); await post('/api/compact', { conv }); console.log('压缩', (await d2).status);
await show(conv); console.log('CONV', conv);
process.exit();
