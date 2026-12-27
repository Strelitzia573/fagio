// node test/t_perm.mjs <provider> [model]：聊天 → 记忆 → 拒绝一次 → 允许一次
import { get, post, listen, until, tmp, show } from './live.mjs'; import fs from 'node:fs';
const [provider, want] = process.argv.slice(2); await listen();
const ms = await get('/api/models?provider=' + provider); console.log(provider, 'models', ms.map((m) => `${m.id}${m.def ? '*' : ''}`).join(' '), '| efforts', ms[0]?.efforts.join(','));
const model = want || (ms.find((m) => /luna|flash|carbon|haiku/i.test(m.id)) || ms[0]).id, cwd = tmp(), base = { provider, model };
const { conv } = await post('/api/new', { cwd, project: '__测试', provider }); const mine = (e) => e.conv === conv;
const t = Date.now(); let d = until((e) => e.t === 'done' && mine(e), 60000); await post('/api/send', { conv, ...base, perm: 'edit', text: '我最喜欢的水果是杨梅。只回复“好的”。' }); console.log('第一轮', (await d).status, Date.now() - t, 'ms');
async function turn(text, allow) { let asked = 0; await post('/api/send', { conv, ...base, perm: 'ask', text }); for (;;) { const e = await until((e) => (e.t === 'ask' || e.t === 'done') && mine(e), 60000); if (e.t === 'done') return { status: e.status, asked }; asked++; console.log('  弹窗：', e.title, '|', (e.detail || '').replace(/\s+/g, ' ').slice(0, 120), e.diff ? '| 有改动预览' : ''); await post('/api/answer', { conv, id: e.id, allow }); } }
console.log('拒绝', await turn('在当前文件夹新建 no.txt，内容写我最喜欢的水果。如果我不同意就停下，不要换别的办法。', false), fs.readdirSync(cwd));
console.log('允许', await turn('现在我同意了：在当前文件夹新建 fruit.txt，内容写我最喜欢的水果。', true), fs.readdirSync(cwd).map((f) => f + '=' + fs.readFileSync(cwd + '/' + f, 'utf8').trim()));
await show(conv); process.exit();
