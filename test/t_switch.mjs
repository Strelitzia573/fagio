// 同一个对话里 GPT → Gemini → GPT，看交接和回来时的补看
import { get, post, listen, until, tmp, show } from './live.mjs'; await listen();
const { conv } = await post('/api/new', { cwd: tmp(), project: '__测试', provider: 'codex' }), G = { provider: 'codex', model: 'gpt-6-luna', effort: 'low', perm: 'edit' }, A = { provider: 'agy', model: 'gemini-4-carbon', perm: 'edit' };
const say = async (w, text) => { const d = until((e) => e.t === 'done' && e.conv === conv, 60000); await post('/api/send', { conv, ...w, text }); return (await d).status; };
console.log(await say(G, '我们写小说：主角叫陆青崖，是个修伞匠。只回复“好”。'));
const h = await get(`/api/handoff?id=${conv}&provider=agy`); console.log('交接包', JSON.stringify(h.stats));
console.log(await say(A, '主角叫什么、做什么的？再给他加一只宠物，名字你定。一句话。'));
console.log(await say(G, '主角的宠物叫什么？是什么动物？一句话，不要用工具。')); await show(conv); process.exit();
