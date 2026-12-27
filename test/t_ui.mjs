// 摆好界面截图用的场景：一个停在权限弹窗的对话
import { get, post, listen, until, tmp } from './live.mjs'; await listen(); const { conv } = await post('/api/new', { cwd: tmp(), project: '__测试', provider: 'codex' });
const W = { conv, provider: 'codex', model: 'gpt-6-luna', effort: 'low' }; let d = until((e) => e.t === 'done' && e.conv === conv); await post('/api/send', { ...W, perm: 'edit', text: '建两个文件：伞骨.txt 写“竹”，伞面.txt 写“油纸”，再列一下目录。然后用两句话说说油纸伞怎么做。' }); await d;
const a = until((e) => e.t === 'ask' && e.conv === conv); await post('/api/send', { ...W, perm: 'ask', text: '把 伞骨.txt 的内容改成“钢”。' }); await a; console.log(conv); process.exit();
