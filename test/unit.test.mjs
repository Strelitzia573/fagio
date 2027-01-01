import test from 'node:test'; import assert from 'node:assert/strict';
import { bareCmd, estTokens, mapPath, projectOf, HOME } from '../lib/util.mjs'; import { buildHandoff } from '../lib/handoff.mjs'; import { cleanClaudeUser, codexItem } from '../lib/parsers.mjs'; import { md } from '../public/md.js';
test('去掉命令外壳', () => { assert.equal(bareCmd(`"C:\\\\WINDOWS\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe" -Command "Set-Content -LiteralPath a.txt -Value \\"x\\""`), 'Set-Content -LiteralPath a.txt -Value "x"'); assert.equal(bareCmd('git status'), 'git status'); assert.equal(bareCmd("powershell.exe -Command 'Get-Location; ls'"), 'Get-Location; ls'); });
test('旧 Mac 路径换算和项目名', () => { assert.equal(mapPath('/Users/someone/Documents/x'), HOME + '\\Documents\\x'); assert.equal(projectOf('\\\\?\\C:\\a\\b'), 'b'); assert.equal(projectOf(HOME), '主目录'); assert.equal(projectOf('C:\\r\\.claude\\worktrees\\w1'), 'r'); });
const mk = (n, len) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', provider: 'claude', text: `第${i + 1}条` + '字'.repeat(len), meta: null, ts: 1 }));
test('短对话全部原文交接', () => { const h = buildHandoff({ conv: { id: 't:1', title: 't' }, msgs: mk(6, 20) }); assert.equal(h.stats.verbatim, 6); assert.match(h.text, /第1条/); });
test('长对话不超预算，最近的原文一定在，用户早先的话保留', () => { const h = buildHandoff({ conv: { id: 't:1', title: 't' }, msgs: mk(400, 400), budget: 30000 }); assert.ok(h.stats.tokens < 33000, String(h.stats.tokens)); assert.match(h.text, /第400条/); assert.ok(h.stats.mine > 5); assert.ok(h.stats.older > 0); });
test('回来时只补没看过的', () => { const h = buildHandoff({ conv: { id: 't:1', title: 't' }, msgs: mk(10, 5), since: 8 }); assert.equal(h.stats.talk, 2); assert.doesNotMatch(h.text, /第8条/); assert.equal(buildHandoff({ conv: { id: 't:1' }, msgs: mk(4, 5), since: 4 }), null); });
test('模型输出里的脚本不会执行', () => { const h = md('<img src=x onerror=alert(1)> [a](javascript:alert(1)) `<b>` ![p](https://e.com/x.png)'); assert.doesNotMatch(h, /<img|href="javascript/); assert.match(h, /&lt;img/); });
test('排版：表格、嵌套列表、代码、粗体', () => { assert.match(md('|a|b|\n|-|-|\n|1|2|'), /<td>1<\/td>/); assert.match(md('- a\n  - b\n- c'), /<ul><li>a<ul><li>b<\/li><\/ul><\/li><li>c/); assert.match(md('1. a\n2. b'), /<ol>/); assert.match(md('```js\n1<2\n```'), /1<\/span>&lt;<span class="h-n">2/); assert.match(md('**粗** 和 `x`'), /<b>粗<\/b> 和 <code>x/); });
test('清理系统注入的内容', () => { assert.equal(cleanClaudeUser('<system-reminder>x</system-reminder>你好'), '你好'); assert.equal(cleanClaudeUser('<command-name>/goal</command-name><command-args>写完</command-args>'), '/goal 写完'); });
test('Codex 新旧两种记录格式', () => { assert.equal(codexItem({ type: 'AgentMessage', content: [{ text: 'a' }] }).text, 'a'); assert.equal(codexItem({ type: 'agentMessage', text: 'a' }).text, 'a'); assert.equal(codexItem({ type: 'commandExecution', command: 'ls', exitCode: 1, aggregatedOutput: 'x' }).meta.error, true); });
test('代码高亮：不丢字、不漏转义', async () => { const { highlight } = await import('../public/hl.js'); const back = (h) => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const S = { python: '@dec\nasync def f(x: int = 0x1F) -> str:\n    """文档 <b>"""\n    return f"{x}" # 注释 "引号"\n', ts: 'const a = `x${1}`; // hi\nclass A<T> { b = /re/g; }', java: 'public static void main(String[] a) { System.out.println("你好 & <x>"); /* 未闭合', sql: "SELECT count(*) FROM t WHERE a = 'x''y' -- 备注", powershell: 'Get-ChildItem $env:PATH | ForEach-Object { "$_" }', bash: 'echo "$HOME" | grep -v x # c', json: '{"a": [1, true, "b"]}', yaml: 'key: "v" # c\n- a', css: '.a { color: #fff; --x: 1px }', html: '<div class="a" id=b>文<!-- c --><script>let x = "<b>"</script></div', 'c++': '#include <vector>\nint main() { return 0; }', unknown: '<x>' };
  for (const [l, s] of Object.entries(S)) { const h = highlight(s, l); assert.equal(back(h), s, l); assert.doesNotMatch(h, /<(?!\/?span)/, l); } assert.match(highlight('def f(): pass', 'py'), /h-k">def<\/span> <span class="h-f">f/); });
test('长代码折叠，无语言标记的文字自动换行', () => { assert.match(md('```py\n' + 'x=1\n'.repeat(40) + '```'), /class="code fold"/); assert.match(md('```\n一段文字\n```'), /class="code wrap"/); });

test('公式、金额和变量名分得清；占位符不能逃逸进属性', () => { assert.match(md('复杂度 \\(O(1)\\) 和 $n^2$'), /katex[\s\S]*katex/); assert.doesNotMatch(md('花了 $5 和 $10，$env:PATH 与 $x'), /katex/); assert.match(md('$$\n\\frac{a}{b}\n$$'), /katex-display/); const h = md('`x" onmouseover="a` [a](%00%30%00) [b](\u00000\u0000) [c](https://e.com/`q`)'); assert.doesNotMatch(h, /(href|title)="[^"]*<|\u0000/); });
test('行内根号完整', () => assert.doesNotMatch(md('所以 $\\sqrt{110/4}$ 对'), /<br>/));
test('英语例句按正文排，命令仍是代码', () => { assert.match(md('说 `I am really into it.`'), /class="say"/); assert.match(md('跑 `npm run dev`'), /<code>npm run dev/); });
test('工具记录说人话：三家格式和被截断的旧记录都能认', async () => {
  const { toolMeta, shapeOf } = await import('../public/tool.js'); let m = toolMeta('Write', { file_path: 'C:\\a\\b.py', content: 'x = "1"\n' }); assert.equal(m.k, 'write'); assert.equal(m.code, 'x = "1"\n'); assert.equal(m.path, 'C:\\a\\b.py');
  m = toolMeta('replace_file_content', { TargetFile: '"C:/a.md"', TargetContent: '旧', ReplacementContent: '新' }); assert.deepEqual([m.k, m.path, m.diff], ['edit', 'C:/a.md', '-旧\n+新']); assert.equal(toolMeta('run_command', { CommandLine: 'dir' }).cmd, 'dir');
  m = shapeOf({ meta: { name: 'Write', input: '{\n "file_path": "C:\\\\x\\\\s.py",\n "content": "import os\\nprint(1)\\nfor i in ra' } }); assert.equal(m.path, 'C:\\x\\s.py'); assert.match(m.code, /^import os\nprint\(1\)\nfor/);
  assert.deepEqual(toolMeta('update_steps', { steps: [{ status: 'done', title: '甲' }, { status: 'in_progress', title: '乙' }] }).steps.map((s) => s.status), ['completed', 'inProgress']);
});
test('旧对话标题跳过打招呼和自动附带的说明', async () => { const { titleFrom } = await import('../lib/util.mjs'); assert.equal(titleFrom(['你好', '帮我看看这段代码']), '帮我看看这段代码'); assert.equal(titleFrom(['/goal 读一下讲义']), '读一下讲义'); assert.equal(titleFrom(['你好']), '你好'); });
test('标题取得短而完整', async () => { const { shortTitle } = await import('../lib/util.mjs'); assert.equal(shortTitle('<交接说明>\n一大段\n</交接说明>\n帮我改英语作文'), '帮我改英语作文'); assert.equal(shortTitle('我在写一个古风小说，主角陆青崖是修伞匠。帮我写一段 300 字左右的开头'), '我在写一个古风小说，主角陆青崖是修伞匠'); assert.ok(shortTitle('啊'.repeat(300)).length <= 24); });
test('Claude 默认档位和官方文档一致', async () => { const { defEffort } = await import('../lib/engines/claude.mjs'); assert.deepEqual(['claude-opus-5-6', 'claude-haiku-5-5', 'claude-fable-5-1', 'claude-fable-5-2', 'claude-opus-4-7', 'claude-opus-5', 'claude-haiku-4-5-20251001'].map(defEffort), ['medium', 'medium', 'high', 'medium', 'xhigh', 'high', 'high']); });

test('原生会话只取上次之后的内容；被改过时按时间取', async () => { const { Importer } = await import('../lib/importer.mjs'), m = [1, 2, 3, 4].map((ts) => ({ ts })); assert.deepEqual(Importer.fresh(m, { n: 2, ts: 2 }).map((x) => x.ts), [3, 4]); assert.deepEqual(Importer.fresh(m, { n: 9, ts: 3 }).map((x) => x.ts), [4]); assert.deepEqual(Importer.fresh(m, null), []); });
test('能认出 Claude 桌面版正开着哪段，自己的进程不算', async () => {
  const { holder } = await import('../lib/holders.mjs'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-home-')), d = path.join(home, '.claude/sessions'); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, '1.json'), JSON.stringify({ pid: process.pid, sessionId: 'a', status: 'busy', entrypoint: 'claude-desktop' })); fs.writeFileSync(path.join(d, '3.json'), JSON.stringify({ pid: process.pid, sessionId: 'c', status: 'idle', entrypoint: 'claude-desktop' })); fs.writeFileSync(path.join(d, '4.json'), JSON.stringify({ pid: process.pid, sessionId: 'd', status: 'idle', entrypoint: 'cli' })); fs.writeFileSync(path.join(d, '2.json'), JSON.stringify({ pid: 99999999, sessionId: 'b' }));
  assert.equal(holder('claude', 'a', { home }).busy, true); assert.equal(holder('claude', 'a', { home, mine: [process.pid] }), null); assert.equal(holder('claude', 'b', { home }), null); assert.equal(holder('claude', 'c', { home }), null, '桌面版空闲不用等'); assert.equal(holder('claude', 'd', { home }).term, true); assert.equal(holder('codex', 'x', { home }), null); assert.equal(holder('agy', 'x', { home }), null);
});

test('复制出来是干净文字：去掉排版符号，序号、代码和公式原文都在', async () => {
  const { plain } = await import('../public/md.js'); const t = plain('## 小结\n\n1. **最好**的是 `x_i`\n2. 看[官网](https://a.com)\n\n- *轻*一点\n\n```python\na = "**不动**"\n```\n\n| 名 | 分 |\n|---|---|\n| 甲 | 9 |\n\n标准差 $\\sigma$，2 * 3 * 4');
  assert.equal(t, '小结\n\n1. 最好的是 x_i\n2. 看官网（https://a.com）\n\n- 轻一点\n\na = "**不动**"\n\n名\t分\n甲\t9\n\n标准差 $\\sigma$，2 * 3 * 4');
});
test('语音人名按读音纠正：给定的和对话里的写法都认，普通词语不误伤', async () => {
  const { fixer, namesFrom } = await import('../public/names.js'), f = fixer(['陆青崖', '听雨', '李想', '周砚']);
  assert.equal(f('呃，我在想啊，入轻崖，他回到修伞铺的时候'), '呃，我在想啊，陆青崖，他回到修伞铺的时候'); assert.equal(f('恶入清崖，他回来了'), '恶陆青崖，他回来了'); assert.equal(f('路清涯的伞'), '陆青崖的伞');
  assert.equal(f('还有Claude coat里面那个窗口'), '还有Claude Code里面那个窗口'); assert.equal(f('用 cloud code 和 anygravity 写'), '用 Claude Code 和 Antigravity 写'); assert.equal(f('两边 codes 不一样'), '两边 codes 不一样');
  for (const t of ['他的理想很远大', '我觉得这个开头节奏有点慢，你帮我看一下', '今天天气不错，我们去吃饭吧', 'I think the code is fine']) assert.equal(f(t), t);
  const N = namesFrom(['沈砚秋推开门。沈砚秋没有说话。', '他看着沈砚秋的背影，沈砚秋走了。我们的时候都是这样']); assert.ok(N.includes('沈砚秋'), N.join()); assert.equal(fixer([], N)('神彦秋走了'), '沈砚秋走了');
});
test('命令翻成人话；认不出的照旧显示原命令', async () => {
  const { brief } = await import('../public/tool.js');
  assert.equal(brief('Get-ChildItem -Force; if (Test-Path .git) { Write-Host "--- GIT STATUS ---"; git status --short; git log -n 10 --oneline }'), '查看文件夹、查看 git 记录');
  assert.equal(brief('Get-ChildItem -Path "C:\\a\\brain" | Sort-Object X; Write-Host "--- RECENT CLAUDE SESSIONS ---"; Get-ChildItem -Path "C:\\b\\projects"'), '查看文件夹 brain、查看文件夹 projects'); assert.equal(brief('cat 设定.md | head -5'), '读取 设定.md'); assert.equal(brief('sed -n 1,20p lib/hub.mjs'), '读取 hub.mjs');
  assert.equal(brief('cd x && npm test'), '跑测试'); assert.equal(brief('python main.py --a 1'), '运行 main.py'); assert.equal(brief('Remove-Item "C:\\t\\old.txt" -Force'), '删除 old.txt'); assert.equal(brief('foobar --x'), ''); assert.equal(brief(''), '');
});

test('操作摘要说人话：看了什么、改了什么；中途试错不提，最后没成才说', async () => {
  const { story, past, shapeOf } = await import('../public/tool.js'), R = (k, o = {}) => ({ meta: { k, name: k, ...o } });
  assert.equal(story([R('read', { path: 'C:/a/app.js' }), R('read', { path: 'C:/a/app.js' }), R('read', { path: 'C:/a/hub.mjs' })]), '看了 app.js 和 hub.mjs');
  assert.equal(story([R('read', { path: 'a.js' }), R('read', { path: 'b.js' }), R('read', { path: 'c.js' }), R('run', { cmd: 'npm test', error: true }), R('edit', { path: 'x/c.js' }), R('run', { cmd: 'npm test' })]), '看了 a.js 和 b.js，改了 c.js，跑了测试');
  assert.equal(story([R('run', { cmd: 'foo' }), R('run', { cmd: 'bar', error: true })]), '跑了段代码，最后一步没成'); assert.equal(story([R('run', { cmd: 'cat 设定.md' })]), '看了 设定.md');
  assert.equal(story([R('web', { q: '雅思口语' })]), '搜了“雅思口语”'); assert.equal(story([R('web'), R('web')]), '上网查了资料'); assert.equal(story([R('other', { name: 'other' })]), '准备了一下'); assert.equal(story([R('other', { name: 'cua_repl·js' })]), '操作了电脑');
  assert.equal(story([R('edit', { diff: '▍update C:/a/x.py\n+1\n▍add C:/a/y.py\n+2' })]), '改了 x.py 和 y.py'); assert.equal(past('查看文件夹 brain、运行 a.py'), '翻了文件夹 brain，运行了 a.py');
  assert.equal(story([R('run', { cmd: 'x', raw: '{"description":"查日志。"}' }), R('run', { cmd: 'y', raw: '{"toolSummary":"Check port"}' }), R('edit', { path: 'a.js' })]), '查日志，Check port，改了 a.js'); assert.equal(story([R('run', { cmd: "rg -n x 设定.md | head\npython3 - <<P" })]), '查了 设定.md');
  assert.equal(shapeOf({ meta: { k: 'other', name: 'run_command', raw: '{"CommandLine":"npm test"}' } }).cmd, 'npm test');
});

test('Claude 的进度说明挂在紧跟着的那一步上，行数不变；普通思考仍然不显示', async () => {
  const { parseClaude } = await import('../lib/parsers.mjs'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'say-')), 'a.jsonl');
  const A = (id, b, o = {}) => ({ type: 'assistant', timestamp: '2026-12-27T00:00:00Z', message: { id, model: 'claude-x', content: [b] }, ...o }), T = (id, n) => A(id, { type: 'tool_use', id: id + n, name: 'Bash', input: { command: 'x' } });
  fs.writeFileSync(f, [{ type: 'user', timestamp: '2026-12-27T00:00:00Z', message: { content: '做' } }, A('1', { type: 'thinking', thinking: '找到原因了。' }, { thinkingDisplay: 'updates' }), T('1', 'a'), T('1', 'b'), A('2', { type: 'thinking', thinking: 'secret' }), T('2', 'a')].map((x) => JSON.stringify(x)).join('\n'));
  const r = await parseClaude(f), t = r.msgs.filter((m) => m.role === 'tool'); assert.equal(r.msgs.length, 4); assert.deepEqual(t.map((m) => m.meta.say), ['找到原因了。', undefined, undefined]);
});

test('外部工具：开关管得住，GPT 的确认按权限来，名字认得出', async () => {
  const { toolServers } = await import('../lib/tools.mjs'), { Codex } = await import('../lib/engines/codex.mjs'), { cleanConfig } = await import('../lib/util.mjs'), { kindOf } = await import('../public/tool.js');
  assert.deepEqual(toolServers({ tools: { browser: false, desk: false } }), {}); assert.deepEqual(toolServers({}), {}); const on = toolServers({ tools: { browser: true, desk: true } }); for (const v of Object.values(on)) assert.ok(v.command && Array.isArray(v.args)); if (on.browser) assert.ok(on.browser.args.includes('--headless'), '不能弹窗');
  const c = new Codex({ bin: 'x', config: () => ({ autoCompact: { codex: 0 }, tools: { desk: true } }) }); if (on.desk) { assert.equal(c.cfg('full')['mcp_servers.desk'].default_tools_approval_mode, 'approve'); assert.equal(c.cfg('edit')['mcp_servers.desk'].default_tools_approval_mode, 'writes'); assert.equal(c.cfg('ask')['mcp_servers.desk'].default_tools_approval_mode, 'prompt'); } assert.equal(c.cfg('none')['mcp_servers.desk'], undefined, '听写和起标题不带工具');
  const got = [], sent = []; c.threads.set('t', { emit: (e) => got.push(e) }); c.send = (o) => sent.push(o); const rq = (id, meta) => c.serverReq({ id, method: 'mcpServer/elicitation/request' }, { threadId: 't', serverName: 'desk', mode: 'form', message: 'm', _meta: meta }, c.threads.get('t'));
  rq(1, null); assert.equal(sent[0].result.action, 'decline'); rq(2, { codex_approval_kind: 'mcp_tool_call', persist: ['session'], tool_params: { x: 1 } }); assert.equal(got[0].title, '操作电脑'); assert.equal(got[0].session, true); c.answer(got[0].id, { allow: true, always: true }); assert.deepEqual(sent[1].result, { action: 'accept', content: {}, _meta: { persist: 'session' } });
  assert.deepEqual(cleanConfig({ tools: { desk: false, chrome: 'x', z: true } }).tools, { desk: false }); assert.equal(kindOf('mcp__desk__click'), 'pc'); assert.equal(kindOf('desk·click'), 'pc'); assert.equal(kindOf('mcp__browser__browser_click'), 'browser'); assert.equal(kindOf('mcp__claude-in-chrome__navigate'), 'browser');
});

test('图片：存得下、认得出、不乱给', async () => {
  const { default: fs } = await import('node:fs'), { default: path } = await import('node:path'), { ROOT } = await import('../lib/util.mjs');
  const { picsOf, picPath } = await import('../lib/pics.mjs'), { md } = await import('../public/md.js'), { codexItem, parseClaude, parseCodex } = await import('../lib/parsers.mjs'), { DATA } = await import('../lib/util.mjs');
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', up = (n) => path.join(DATA, 'uploads', n);
  const a = picsOf([{ type: 'text', text: 'x' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png } }]), b = picsOf([{ type: 'image', data: png, mimeType: 'image/png' }]), c = picsOf([{ type: 'input_image', image_url: 'data:image/png;base64,' + png }]);
  assert.match(a[0], /^p[0-9a-f]{24}\.png$/); assert.deepEqual(a, b); assert.deepEqual(a, c); assert.ok(fs.existsSync(up(a[0])));
  assert.deepEqual(picsOf([{ type: 'image', data: Buffer.from('<html>').toString('base64') }]), []); assert.deepEqual(picsOf('文字'), []);
  assert.equal(picPath('\\\\server\\x\\a.png'), null); assert.equal(picPath('a.png'), null); assert.equal(picPath(path.join(ROOT, 'package.json')), null); assert.equal(picPath('file:///' + path.join(ROOT, 'public/icon.png').replaceAll('\\', '/')), path.join(ROOT, 'public/icon.png')); assert.equal(picPath('public/icon.png', ROOT), path.join(ROOT, 'public', 'icon.png'));
  assert.match(md('看 ![猫](C:/a/b.png)'), /data-pic="C:\/a\/b\.png"/); assert.doesNotMatch(md('[猫](C:/a/b.png) ![声音](C:/a/b.wav)'), /data-pic/);
  const v = codexItem({ type: 'ImageView', path: 'file:///C:/a/b.png' }); assert.equal(v.meta.k, 'read'); assert.equal(v.text, 'b.png'); assert.equal(v.shots.length, 1);
  const f = path.join(DATA, 'pics-test.jsonl'), img = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png } }, L = (o) => JSON.stringify({ sessionId: 's', timestamp: '2026-01-01T00:00:00Z', ...o });
  fs.writeFileSync(f, [L({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: '看图' }, img] } }), L({ type: 'assistant', message: { id: 'm', role: 'assistant', model: 'claude-x', content: [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'C:/a.png' } }] } }), L({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: [img] }] } })].join('\n'));
  const r = await parseClaude(f); assert.deepEqual(r.msgs[0].meta.images, a); assert.equal(r.msgs[0].text, '看图\n[图片 ×1]'); assert.deepEqual(r.msgs.find((m) => m.role === 'tool').meta.pics, a);
  const X = (p) => JSON.stringify({ timestamp: '2026-01-01T00:00:00Z', type: 'event_msg', payload: { type: 'item_completed', item: p } });
  fs.writeFileSync(f, [X({ type: 'UserMessage', id: '1', content: [{ type: 'text', text: '看' }, { type: 'local_image', path: path.join(ROOT, 'public/icon.png') }] }), X({ type: 'McpToolCall', id: '2', server: 's', tool: 'shot', arguments: {}, result: { content: [{ type: 'image', data: png, mimeType: 'image/png' }] } })].join('\n'));
  const x = await parseCodex(f); assert.equal(x.msgs[0].meta.images.length, 1); assert.deepEqual(x.msgs[1].meta.pics, a); assert.equal(x.msgs[1].shots, undefined); for (const y of [f, up(a[0]), up(x.msgs[0].meta.images[0])]) fs.rmSync(y, { force: true });
});
test('选中追问：引用拼得对，显示得对，不漏转义', async () => { const { quote, said } = await import('../public/quote.js'); assert.equal(quote('甲\n\n乙', '为什么'), '> 甲\n>\n> 乙\n\n为什么'); assert.equal(said(quote('甲\n\n<b>', '为什么')), '<blockquote>甲\n\n&lt;b&gt;</blockquote>为什么'); assert.equal(said('a > b\n\n  c'), 'a &gt; b\n\n  c'); assert.equal(said('先说\n\n> 甲\n\n再说'), '先说<blockquote>甲</blockquote>再说'); assert.equal(said('>_<'), '&gt;_&lt;'); });

test('右侧面板：按帧转发、标签交给界面开、只认自己的口令', async () => {
  const { framer, frame, tabAsk, roster, WebLink, webAddr } = await import('../lib/web.mjs'), { toolServers } = await import('../lib/tools.mjs'), http = await import('node:http'), net = await import('node:net'), os = await import('node:os'), fs = await import('node:fs'), path = await import('node:path');
  const big = frame('木'.repeat(400)), small = frame('{"id":1}'), out = [], seen = [], f = framer((x) => out.push(Buffer.from(x)), (s) => { seen.push(s); return s !== '{"id":1}'; });
  for (const b of Buffer.concat([big, small, big])) f(Buffer.from([b])); assert.equal(out.length, 2, '拆碎了也能拼回来，指定的那条被吞掉'); assert.deepEqual(out[0], big); assert.equal(seen[0], '木'.repeat(400));
  const body = Buffer.from('{"a":2}'), key = [1, 2, 3, 4], got = []; framer(() => {}, (s) => { got.push(s); })(Buffer.concat([Buffer.from([0x81, 0x80 | body.length, ...key]), Buffer.from(body.map((v, i) => v ^ key[i & 3]))])); assert.equal(got[0], '{"a":2}', '带掩码的能读');
  assert.equal(tabAsk('{"id":7,"method":"Target.createTarget","params":{}}').op, 'newtab'); assert.equal(tabAsk('{"id":7,"sessionId":"s","method":"Page.bringToFront"}').op, 'front'); assert.equal(tabAsk('{"id":7,"method":"Browser.setDownloadBehavior","params":{"behavior":"allowAndName"}}').op, 'saves'); assert.equal(tabAsk('{"id":8,"method":"Runtime.evaluate","params":{"expression":"\\"Target.createTarget\\""}}'), null);
  const sent = [], ro = roster('B', (x) => sent.push(x)), att = (t, k) => JSON.stringify({ method: 'Target.attachedToTarget', params: { sessionId: k, targetInfo: { targetId: t, type: 'page' } } }); ro.begin({ id: 3 }); ro.down('a', att('A', 's1')); ro.down('b', att('B', 's2')); assert.equal(sent.length, 0); ro.down('done', '{"id":3,"result":{}}'); assert.deepEqual(sent, ['b', 'a', 'done'], '眼前的标签排最前'); ro.down('c', att('C', 's3')); assert.equal(sent.at(-1), 'c', '之后的直接放行'); assert.equal(ro.target('s2'), 'B'); assert.ok(ro.seen.has('C'));
  assert.equal(webAddr('c'), null, '后台没开就用老办法'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fagio-web-')), told = [], sv = http.createServer(); await new Promise((r) => sv.listen(0, '127.0.0.1', r)); const port = sv.address().port;
  // 假的浏览器：握手之后把收到的帧数记下来，再回一句
  let hit = 0; const cdp = net.createServer((k) => { let up = false; const on = framer(() => { hit++; k.write(frame('{"id":1,"result":{}}')); }); k.on('error', () => {}); k.on('data', (d) => { if (up) return on(d); up = true; assert.ok(/^GET \/devtools\/browser\/abcdefgh-1 /.test(d.toString())); k.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\r\n'); }); }); await new Promise((r) => cdp.listen(0, '127.0.0.1', r));
  const link = new WebLink({ port, dir, edge: null, viewers: () => 1, busy: () => true, tell: (e) => { told.push(e); if (e.op === 'want') setImmediate(() => link.reply({ id: e.id, target: 'FRONT123', ep: e.conv === 'hub:1' ? `${cdp.address().port}/devtools/browser/abcdefgh-1` : 'evil.com/x' })); } }); sv.on('upgrade', (q, k) => link.upgrade(q, k));
  try {
    const at = webAddr('hub:1'); assert.ok(toolServers({ tools: { browser: true } }, 'hub:1').browser?.args.includes(at) ?? true); assert.ok(!toolServers({ tools: { browser: true } }).browser?.args.includes('--cdp-endpoint'));
    const dial = (p, h = {}) => new Promise((r) => { const k = net.connect(port, '127.0.0.1'), bits = []; k.on('error', () => {}); k.write(`GET ${p} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: eA==\r\n${Object.entries(h).map(([a, b]) => `${a}: ${b}\r\n`).join('')}\r\n`); k.on('data', (d) => { bits.push(d); r({ k, bits, code: +/^HTTP\/1\.1 (\d+)/.exec(bits[0].toString())?.[1] }); }); });
    const p = new URL(at).pathname; assert.equal((await dial('/cdp/wrong/hub%3A1')).code, 403); assert.equal((await dial(p, { Origin: 'http://evil.com' })).code, 403, '网页连不进来');
    const a = await dial(p); assert.equal(a.code, 101); assert.deepEqual(told.at(-1), { t: 'web', op: 'use', conv: 'hub:1' }); a.k.write(frame('{"id":5,"method":"Target.createTarget"}')); a.k.write(frame('{"id":6,"method":"Page.enable"}')); await new Promise((r) => setTimeout(r, 80)); assert.equal(hit, 1, '开标签没有传到浏览器'); const q = told.at(-1); assert.equal(q.op, 'newtab'); link.reply({ id: q.id, target: null }); await new Promise((r) => setTimeout(r, 40)); assert.ok(Buffer.concat(a.bits).toString().includes('Could not open a new tab')); a.k.write(frame('{"id":9,"method":"Target.closeTarget","params":{"targetId":"T9"}}')); await new Promise((r) => setTimeout(r, 40)); assert.deepEqual(told.at(-1), { t: 'web', op: 'closetab', conv: 'hub:1', target: 'T9' }); assert.ok(Buffer.concat(a.bits).toString().includes('"success":true')); assert.equal(hit, 1);
    const n = told.length; assert.equal((await dial(new URL(webAddr('other')).pathname)).code, 502, '右边正忙，又没有 Edge'); assert.equal(told.length, n, '别人在用时不去问界面'); a.k.destroy(); await new Promise((r) => setTimeout(r, 60)); assert.deepEqual(told.at(-1), { t: 'web', op: 'use', conv: null }); assert.equal((await dial(new URL(webAddr('other')).pathname)).code, 502, '不认乱写的地址');
  } finally { link.close(); sv.close(); cdp.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('文件预览：认路径、认编码、拆 Office、不碰网络共享', async () => {
  const { locate, peek, decode, unzip, docx, xlsx, ipynb, RUNS } = await import('../lib/peek.mjs'), { isPath } = await import('../public/paths.js'), { toUrl, csv, body, fromFile, isLocal } = await import('../public/panel.js'), os = await import('node:os'), fs = await import('node:fs'), path = await import('node:path'), z = await import('node:zlib');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fagio-peek-')), w = (n, t) => { const f = path.join(dir, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  try {
    const a = w('子目录/茶会.js', 'a\nb\n'), o = { dir, names: () => ['子目录/茶会.js', 'x/a.txt', 'y/a.txt'] }; w('x/a.txt', '1'); w('y/a.txt', '2');
    for (const q of [a, `"${a}"`, 'file:///' + encodeURI(a.replaceAll('\\', '/')), '子目录/茶会.js', './子目录/茶会.js', '茶会.js']) assert.equal(locate(q, o)?.path, a, q); assert.deepEqual([locate('茶会.js:2', o).line, locate('子目录/茶会.js#L12-L15', o).line, locate(a + ':7:3', o).line], [2, 12, 7]); assert.equal(locate('a.txt', o), null, '重名就不瞎猜');
    for (const q of ['\\\\evil\\share\\x', '//evil/share/x', 'file://evil/share/x', 'file:////evil/share/x', '', '没有.txt', 'a\0b']) assert.equal(locate(q, o), null, JSON.stringify(q)); assert.equal(locate('茶会.js', { base: path.dirname(a) }).path, a);
    assert.equal(decode(Buffer.from([0xc4, 0xbe, 0xc5, 0xbc])), '木偶'); assert.equal(decode(Buffer.from('木偶').subarray(0, 5)), '木'); for (const t of ['café déjà vu', 'привет', '木偶 café', 'plain']) assert.equal(decode(Buffer.from(t)), t); assert.equal(decode(Buffer.from('\ufeff木', 'utf16le')), '木');
    assert.equal(peek(locate(w('b.bin', Buffer.from([1, 0, 2])))).kind, 'none'); assert.equal(peek(locate(w('a.md', '\ufeff# 一\r\n二'))).text, '# 一\n二'); assert.match(peek(locate(w('网 页#1.html', ''))).url, /^file:\/\/\/.*%231\.html$/); const d = peek(locate(dir)); assert.equal(d.kind, 'dir'); assert.ok(d.items[0].d); assert.equal(peek(locate(w('坏.docx', '不是压缩包'))).kind, 'none');
    // 手工做一个压缩包
    const zip = (o) => { const L = [], C = []; let at = 0; for (const [n, t] of Object.entries(o)) { const N = Buffer.from(n), D = z.deflateRawSync(Buffer.from(t)), h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt16LE(N.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(2048, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(D.length, 20); c.writeUInt32LE(Buffer.byteLength(t), 24); c.writeUInt16LE(N.length, 28); c.writeUInt32LE(at, 42); L.push(h, N, D); C.push(c, N); at += 30 + N.length + D.length; } const cd = Buffer.concat(C), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(o).length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16); return unzip(Buffer.concat([...L, cd, e])); };
    const h = docx(zip({ 'word/styles.xml': '<w:style w:styleId="a1"><w:name w:val="heading 2"/></w:style>', 'word/document.xml': '<w:p><w:pPr><w:pStyle w:val="a1"/></w:pPr><w:r><w:t>题</w:t></w:r></w:p><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>&lt;script&gt;x</w:t></w:r><w:r><w:t>后</w:t></w:r></w:p><mc:Fallback><w:p><w:r><w:t>重复</w:t></w:r></w:p></mc:Fallback>' })); assert.equal(h, '<h2>题</h2><p><b>&lt;script&gt;x</b>后</p>');
    const [s1] = xlsx(zip({ 'xl/workbook.xml': '<x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheet name="一" r:id="r1"/></x:workbook>', 'xl/_rels/workbook.xml.rels': '<Relationship Id="r1" Target="/xl/s.xml"/>', 'xl/styles.xml': '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs>', 'xl/s.xml': '<row r="2"><c r="B2" s="1"><v>46386</v></c><c r="C2"><v>3</v></c><c r="D2"/></row>' })); assert.deepEqual(s1.rows, [[], ['', '2026-12-30', '3', '']]); assert.equal(s1.name, '一');
    assert.equal(ipynb('{"cells":[{"cell_type":"markdown","source":["# 一"]},{"cell_type":"code","source":"a","outputs":[{"text":["1\\n"]}]}]}'), '# 一\n\n```python\na\n```\n\n```text\n1\n```'); for (const f of ['a.exe', 'a.PS1', 'a.lnk', 'a.py']) assert.ok(RUNS.test(f)); assert.ok(!RUNS.test('a.docx'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  for (const s of ['lib/web.mjs', 'README.md', 'server.mjs:12', 'C:\\Users\\a b\\图 1.png', 'C:\\Users\\x', '名单.csv']) assert.ok(isPath(s), s); for (const s of ['console.log', 'npm test', 'node lib/restart.mjs', 'https://a.com/b.html', 'a/b', 'S.id', '*.md', 'f(x).js', '\\\\evil\\a.md', '.md', 'window.html']) assert.ok(!isPath(s), s);
  assert.equal(toUrl('localhost:3000/a'), 'http://localhost:3000/a'); assert.equal(toUrl('immi.homeaffairs.gov.au'), 'https://immi.homeaffairs.gov.au'); assert.match(toUrl('木偶 茶会'), /^https:\/\/www\.bing\.com\/search\?q=/); assert.ok(isLocal('"C:\\a b.txt"')); assert.ok(!isLocal('c.com')); assert.equal(fromFile('file:///C:/%E8%8C%B6/a%231.html#x'), 'C:\\茶\\a#1.html'); assert.deepEqual(csv('a,"b, ""c""\nd"\n1,', ',').rows, [['a', 'b, "c"\nd'], ['1', '']]);
  assert.ok(!body({ kind: 'text', text: '<img src=x onerror=1>' }).includes('<img')); assert.ok(!body({ kind: 'dir', path: 'C:\\', dir: 'C:\\', items: [{ n: '"><b>x' }] }).includes('<b>')); assert.ok(!body({ kind: 'slides', slides: [['<i>x</i>']] }).includes('<i>x'));
});

test('朗读：切句、选声音、连着念', async () => {
  const { sentences, pickVoice, breath } = await import('../public/read.js'), cut = (t, m) => sentences(t, m).map(([a, b]) => t.slice(a, b));
  assert.deepEqual(cut('你好。茶好了！\n\n……\n“进来吧。”她说'), ['你好。', '茶好了！', '“进来吧。”', '她说']); assert.deepEqual(cut('It costs 3.5 dollars. Sit down.'), ['It costs 3.5 dollars.', 'Sit down.']);
  const long = '一二三四五六七八九十一二三四五六七八九十一二三，'.repeat(20); assert.ok(cut(long, 60).every((x) => x.length <= 60)); assert.equal(cut(long, 60).join(''), long); assert.deepEqual(cut('———'), []); assert.equal(cut('a'.repeat(400)).join(''), 'a'.repeat(400));
  const v = (name, lang, localService = false) => ({ name, lang, localService }), all = [v('Huihui', 'zh-CN', true), v('Microsoft 晓晓 Online', 'zh-CN'), v('Microsoft Yunxi Online', 'zh-CN'), v('Ryan', 'en-GB'), v('Zira', 'en-US', true)];
  assert.equal(pickVoice(all, '你好 tea').name, 'Microsoft 晓晓 Online'); assert.equal(pickVoice(all, '你好', { zh: 'Yunxi' }).name, 'Microsoft Yunxi Online'); assert.equal(pickVoice(all, 'tea', { en: 'Sonia' }).name, 'Ryan'); assert.equal(pickVoice([all[0]], '你好').name, 'Huihui'); assert.equal(pickVoice([], 'x'), null);
  const it = ['一。', '二。', 'Tea.', 'Sit.', '三。'], b = breath(it, [1, 1, 1, 1, 2], 0); assert.deepEqual(b, { t: '一。二。', at: [0, 2], next: 2 }); assert.deepEqual(breath(it, [1, 1, 1, 1, 2], 2), { t: 'Tea. Sit.', at: [0, 5], next: 4 }); assert.equal(breath(it, null, 0).next, 1); assert.equal(breath(it, [1, 1, 1, 1, 2], 4).next, 5);
});

test('备份：一天一份，只留三份，坏了不顶替', async () => {
  const { backupNow, backups } = await import('../lib/backup.mjs'), { DatabaseSync } = await import('node:sqlite'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fagio-bak-')), src = path.join(dir, 'hub.db'), to = path.join(dir, 'backup');
  try {
    const db = new DatabaseSync(src); db.exec("PRAGMA journal_mode=WAL; CREATE TABLE conv(id TEXT); INSERT INTO conv VALUES('a'),('b')"); fs.mkdirSync(to); for (const d of ['20200101', '20200102', '20200103']) { const f = path.join(to, `hub-${d}.db`); fs.writeFileSync(f, 'x'); fs.utimesSync(f, 1e9, 1e9); } fs.writeFileSync(path.join(to, '别动.txt'), '1');
    const r = await backupNow({ src, dir: to }); assert.equal(r.convs, 2); assert.deepEqual(backups(to).map((b) => path.basename(b.file)), ['hub-20200102.db', 'hub-20200103.db', path.basename(r.file)]); assert.ok(fs.existsSync(path.join(to, '别动.txt'))); assert.equal(await backupNow({ src, dir: to }), null);
    const c = new DatabaseSync(r.file, { readOnly: true }); assert.equal(c.prepare('SELECT count(*) n FROM conv').get().n, 2); c.close(); db.close(); await assert.rejects(backupNow({ src: path.join(dir, '没有.db'), dir: to, force: true })); assert.equal(backups(to).length, 3);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Windows 系统代理转环境变量：开启才生效、支持分协议、保底放行本机', async () => {
  const { parseWinProxy, winProxyEnv } = await import('../lib/util.mjs');
  assert.deepEqual(parseWinProxy('    ProxyEnable    REG_DWORD    0x1\r\n    ProxyServer    REG_SZ    127.0.0.1:7897\r\n    ProxyOverride    REG_SZ    localhost;127.*;*.local;<local>\r\n'), { HTTP_PROXY: 'http://127.0.0.1:7897', HTTPS_PROXY: 'http://127.0.0.1:7897', NO_PROXY: 'localhost,127.0.0.1,::1,.local' });
  assert.deepEqual(parseWinProxy('    ProxyEnable    REG_DWORD    0x1\r\n    ProxyServer    REG_SZ    http=127.0.0.1:7899;https=127.0.0.1:7897;socks=127.0.0.1:7898\r\n'), { HTTP_PROXY: 'http://127.0.0.1:7899', HTTPS_PROXY: 'http://127.0.0.1:7897', NO_PROXY: 'localhost,127.0.0.1,::1' });
  assert.deepEqual(parseWinProxy('    ProxyEnable    REG_DWORD    0x1\r\n    ProxyServer    REG_SZ    socks=127.0.0.1:7898\r\n'), { HTTP_PROXY: 'socks5://127.0.0.1:7898', HTTPS_PROXY: 'socks5://127.0.0.1:7898', NO_PROXY: 'localhost,127.0.0.1,::1' });
  assert.deepEqual(parseWinProxy('    ProxyEnable    REG_DWORD    0x0\r\n    ProxyServer    REG_SZ    127.0.0.1:7897\r\n'), {});
  assert.deepEqual(parseWinProxy('    ProxyEnable    REG_DWORD    0x1\r\n    ProxyServer    REG_SZ    \r\n    ProxyOverride    REG_SZ    localhost\r\n'), {});
  assert.deepEqual(winProxyEnv({ HTTPS_PROXY: 'http://custom:8080' }), {});
});

test('Antigravity 的全自动用无沙盒标志，ask_question 转成可点选的选项消息', async () => {
  const { Agy } = await import('../lib/engines/agy.mjs');
  const a = new Agy({ bin: 'agy', config: () => ({}) });
  assert.ok(a.full.args.includes('--dangerously-skip-permissions'));
  assert.ok(!a.std.args.includes('--dangerously-skip-permissions'));
  const got = [];
  a.full.ses.set('s1', { emit: (e) => got.push(e), text: '', part: 0, tools: new Map(), muted: false });
  a.full.on({ method: 'session/update', params: { sessionId: 's1', update: { sessionUpdate: 'tool_call', toolCallId: 'c1', name: 'ask_question', status: 'in_progress', rawInput: { questions: [{ question: '选哪个？', is_multi_select: false, options: ['甲', '乙'] }] } } } });
  a.full.on({ method: 'session/update', params: { sessionId: 's1', update: { sessionUpdate: 'tool_call_update', toolCallId: 'c1', name: 'ask_question', status: 'pending', rawInput: { questions: [{ question: '选哪个？', is_multi_select: false, options: ['甲', '乙'] }] } } } });
  assert.equal(got.length, 1);
  assert.equal(got[0].row.meta.kind, 'choices');
  assert.deepEqual(got[0].row.meta.questions[0].options.map((o) => o.label), ['甲', '乙']);
});

test('外部 AI 调起的 [Subagent] 子代理对话直接隐藏，正常对话不受影响', async () => {
  const { Importer, isSubagentText } = await import('../lib/importer.mjs'), { openDB } = await import('../lib/db.mjs'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  assert.equal(isSubagentText('[Subagent] 帮我查日志'), true); assert.equal(isSubagentText('  [subagent:codex] 核对一下'), true); assert.equal(isSubagentText('聊聊 [Subagent] 是什么'), false);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-sub-')), db = openDB(path.join(home, 'hub.db'));
  const mkAgy = (id, lines) => { const d = path.join(home, '.gemini/antigravity-cli/brain', id, '.system_generated/logs'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'transcript_full.jsonl'), lines.map((x) => JSON.stringify(x)).join('\n') + '\n'); };
  try {
    const many = [{ type: 'USER_INPUT', created_at: '2027-01-01T00:00:00Z', content: '<USER_REQUEST>\n[Subagent] 查十个文件\n</USER_REQUEST>' }];
    for (let i = 0; i < 6; i++) many.push({ type: 'PLANNER_RESPONSE', created_at: '2027-01-01T00:00:01Z', model: 'gemini-test', content: '步骤 ' + i, tool_calls: [{ name: 'read_file', args: { Path: 'a.txt' } }] });
    mkAgy('sub-long', many);
    mkAgy('sub-tagged', [{ type: 'USER_INPUT', created_at: '2027-01-01T00:00:00Z', content: '[Subagent:codex] 审代码' }, { type: 'PLANNER_RESPONSE', created_at: '2027-01-01T00:00:01Z', model: 'gemini-test', content: '没问题' }]);
    mkAgy('normal-chat', [{ type: 'USER_INPUT', created_at: '2027-01-01T00:00:00Z', content: '<USER_REQUEST>\n帮我解释一下 [Subagent] 标签\n</USER_REQUEST>' }, { type: 'PLANNER_RESPONSE', created_at: '2027-01-01T00:00:01Z', model: 'gemini-test', content: '它是标记' }]);
    const imp = new Importer(db, home); await imp.scan(() => {}, 'agy');
    const row = (id) => db.prepare('SELECT hidden FROM conv WHERE id=?').get('agy:' + id)?.hidden;
    assert.equal(row('sub-long'), 1); assert.equal(row('sub-tagged'), 1); assert.equal(row('normal-chat'), 0);
  } finally { db.close(); fs.rmSync(home, { recursive: true, force: true }); }
});

test('Antigravity 编排模式：按模型探测思考档位，不向无思考档位模型发送 thought_level', async () => {
  const { Agy } = await import('../lib/engines/agy.mjs');
  const a = new Agy({ bin: 'agy', config: () => ({}) }), c = a.std;
  const models = [
    { value: 'gemini-4-neon', name: 'Gemini Neon' },
    { value: 'gemini-4-carbon', name: 'Gemini Carbon' },
    { value: 'gemini-helium', name: 'Gemini Helium' },
    { value: 'gemini-4-hydrogen', name: 'Gemini Hydrogen' },
    { value: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)' },
    { value: 'gemini-pro-orchestrator', name: 'Orchestrator (Carbon)' },
    { value: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
  ];
  const optsFor = (m) => [
    { id: 'model', currentValue: m, options: models },
    ...(/orchestrator/.test(m) ? [] : [{ id: 'thought_level', currentValue: /claude/.test(m) ? 'medium' : 'high', options: (/carbon|claude/.test(m) ? ['low', 'medium', 'high'] : ['low', 'medium', 'high', 'xhigh']).map((v) => ({ value: v })) }]),
    { id: 'mode', currentValue: 'default', options: [{ value: 'default' }, { value: 'accept-edits' }] },
  ];
  const calls = []; let cur = 'gemini-4-neon', n = 0;
  c.up = async () => {}; c.p = {};
  c.req = async (method, params) => {
    calls.push([method, params]);
    if (method === 'session/new') { cur = 'gemini-4-neon'; return { sessionId: 's' + ++n, configOptions: optsFor(cur) }; }
    if (method === 'session/set_config_option') {
      if (params.configId === 'model') cur = params.value;
      if (params.configId === 'thought_level' && /orchestrator/.test(cur)) throw new Error('Thinking level not offered');
      return { configOptions: optsFor(cur) };
    }
    return {};
  };
  const list = await a.models(true);
  const orch = list.find((m) => m.id === 'gemini-pro-orchestrator-neon');
  const carbon = list.find((m) => m.id === 'gemini-4-carbon');
  const hydrogen = list.find((m) => m.id === 'gemini-4-hydrogen');
  const claude = list.find((m) => m.id === 'claude-opus-5-5');
  assert.deepEqual(orch.efforts, []); assert.equal(orch.effort, undefined); assert.equal(orch.main, true); assert.equal(orch.note, '编排');
  assert.deepEqual(carbon.efforts, ['low', 'medium', 'high']); assert.equal(carbon.main, true);
  assert.equal(hydrogen.main, false); assert.equal(claude.main, false); assert.equal(claude.effort, 'medium');

  calls.length = 0;
  const { native } = await c.open({ cwd: 'C:\\tmp', model: 'gemini-pro-orchestrator-neon', effort: 'high', perm: 'edit', emit: () => {} });
  assert.ok(!calls.some(([m, p]) => m === 'session/set_config_option' && p.configId === 'thought_level'));
  // 同一会话切回普通模型时，重新设置思考档位
  calls.length = 0;
  await c.open({ native, cwd: 'C:\\tmp', model: 'gemini-4-neon', effort: 'low', perm: 'edit', emit: () => {} });
  assert.ok(calls.some(([m, p]) => m === 'session/set_config_option' && p.configId === 'thought_level' && p.value === 'low'));
});
