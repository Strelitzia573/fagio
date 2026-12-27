// 建示例对话（项目名“示例”），供看界面和审稿用。会真实消耗少量额度。
import { get, post, listen, until, tmp } from './live.mjs'; await listen(); const cwd = tmp();
const talk = async (first, turns) => { const { conv } = await post('/api/new', { cwd, project: '示例', provider: first.provider }); for (const [w, text] of turns) { const d = until((e) => e.t === 'done' && e.conv === conv, 58000); await post('/api/send', { conv, ...w, perm: 'edit', text }); const r = await d; if (r.status !== 'completed') console.log('!!', text.slice(0, 12), r.status); } console.log(conv, turns[0][1].slice(0, 14)); };
const G = { provider: 'codex', model: 'gpt-6.1-sol', effort: 'low' }, A = { provider: 'agy', model: 'gemini-4-neon', effort: 'low' };
const only = process.argv[2]; await Promise.all([
  only || talk(G, [[G, '教我写一个 LRU 缓存：先用 Python 写完整版（带类型标注、注释和一段演示，40 行以上），再给一个 TypeScript 短版，最后用表格比较时间复杂度。不要用工具，直接在回复里写。']]),
  talk(A, [[A, '我在写一个古风小说，主角陆青崖是修伞匠。帮我写一段 300 字左右的开头，雨夜，有人来修一把不该存在的伞。只写正文，不要用工具，也不用查以前的设定。'], [G, '这段开头你觉得哪里最好、哪里可以改？直说，三点以内，并把最后一句改一版给我。不要用工具。']]),
  talk(A, [[A, '我在备考雅思口语，帮我改这句话并解释为什么：I very like read novel because it make me relax. 给一个自然版、一个 7 分版，再附 3 个可替换的表达，中英对照表格。不要用工具。']]),
]); process.exit();
