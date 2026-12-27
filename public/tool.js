// 把三家五花八门的工具记录整理成同一种样子，界面据此显示“读取文件 scores.csv”而不是一坨 JSON。服务端和网页共用。
const pick = (o, ...ks) => { for (const k of ks) { const v = o?.[k]; if (v !== undefined && v !== null && v !== '') return typeof v === 'string' ? unq(v) : v; } return undefined; };
const unq = (s) => { if (s.length > 1 && s[0] === '"' && s.at(-1) === '"') try { const v = JSON.parse(s); if (typeof v === 'string') return v; } catch { /* 原样 */ } return s; };
const cut = (s, n) => s.length > n ? s.slice(0, n) + '\n…（太长，只留了开头）' : s;
const text = (v) => typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v, null, 1);
export const KIND = { run: '运行了', read: '看了', write: '新建了', edit: '改了', find: '找了', grep: '搜了', web: '搜了', fetch: '打开了', plan: '列了计划', agent: '找了帮手', ask: '问了你', img: '画了图', skill: '用了技能', browser: '用了浏览器', pc: '操作了电脑', git: '查了 GitHub', send: '发来了文件', quiet: '准备了一下', other: '用了' };
const RULES = [[/^(命令|Bash|PowerShell|run_command|exec|execute|send_command_input)$/i, 'run'], [/update_plan|TodoWrite|TaskCreate|TaskUpdate|update_steps|manage_task/i, 'plan'], [/^(改文件|Edit|MultiEdit|NotebookEdit|edit_file|replace_file_content|multi_replace_file_content|edit)$/i, 'edit'], [/^(Write|write_to_file|write_file|create_file)$/i, 'write'], [/^(读文件|Read|view_file|read_file|view_file_outline|read)$/i, 'read'], [/^(Glob|find_by_name|list_dir|LS)$/i, 'find'], [/^(搜索|Grep|grep_search|codebase_search|search)$/i, 'grep'], [/^(搜网页|WebSearch|search_web|web_search)$|web_run/i, 'web'], [/^(抓网页|WebFetch|read_url_content|fetch)$/i, 'fetch'], [/^(Task|Agent|send_message|invoke_subagent)$/i, 'agent'], [/AskUserQuestion/i, 'ask'], [/^(图片|generate_image)$/i, 'img'], [/^Skill$/i, 'skill'], [/browser|chrome/i, 'browser'], [/cua_repl|computer|^(mcp__)?desk(__|·|_|$)/i, 'pc'], [/node_repl|terminal__run|compile_/i, 'run'], [/github/i, 'git'], [/SendUserFile/i, 'send'], [/^(other|finish|schedule|ToolSearch|TaskStop|Monitor)$|wrap_up|running_summary|workspace_dependencies|read_terminal|list_(events|threads)|open_in_codex/i, 'quiet']];
export const kindOf = (name) => RULES.find(([r]) => r.test(name || ''))?.[1] || 'other';

export function toolMeta(name, input, max = 20000) {
  const i = input && typeof input === 'object' ? input : {}, k = kindOf(name), m = { name, k };
  const p = pick(i, 'file_path', 'path', 'AbsolutePath', 'TargetFile', 'notebook_path', 'DirectoryPath', 'SearchPath', 'Path', 'filePath'); if (typeof p === 'string') m.path = p.replace(/^file:\/+(?=[A-Za-z]:)/, '').replace(/^\/(?=[A-Za-z]:)/, '');
  const cmd = pick(i, 'command', 'CommandLine', 'cmd'); if (k === 'run' && cmd) m.cmd = cut(text(cmd), max);
  const old = pick(i, 'old_string', 'TargetContent', 'oldText'), neu = pick(i, 'new_string', 'ReplacementContent', 'newText', 'new_source'), body = pick(i, 'content', 'CodeContent', 'file_text');
  const list = [].concat(pick(i, 'edits', 'ReplacementChunks') || []).filter((x) => x && typeof x === 'object'), pm = (a, b) => (a ? text(a).replace(/^/gm, '-') + '\n' : '') + text(b).replace(/^/gm, '+');
  if (old !== undefined || k === 'edit' && neu !== undefined) m.diff = cut(pm(old, neu ?? ''), max); else if (list.length) m.diff = cut(list.map((x) => pm(pick(x, 'old_string', 'TargetContent'), pick(x, 'new_string', 'ReplacementContent') ?? '')).join('\n@@\n'), max); else if ((k === 'write' || k === 'edit') && body !== undefined) m.code = cut(text(body), max);
  const q = pick(i, 'pattern', 'Pattern', 'query', 'Query', 'url', 'Url', 'skill', 'description', 'prompt', 'Prompt'); if (q !== undefined && !['run', 'read', 'write', 'edit'].includes(k)) m.q = cut(text(q), 300);
  const st = pick(i, 'todos', 'items', 'steps', 'plan'); if (k === 'plan' && Array.isArray(st)) m.steps = steps(st);
  const rest = Object.fromEntries(Object.entries(i).map(([a, v]) => [a, typeof v === 'string' && v.length > 200 ? `（${v.length} 字，见上）` : v])); if (Object.keys(rest).length) m.raw = cut(JSON.stringify(rest, null, 1), 1200);
  return m;
}
export const steps = (l) => l.filter((x) => x && typeof x === 'object').map((x) => ({ text: String(x.content ?? x.text ?? x.step ?? x.title ?? x.subject ?? ''), status: { in_progress: 'inProgress', inProgress: 'inProgress', completed: 'completed', done: 'completed' }[x.status] || 'pending' })).filter((x) => x.text);
/** 早先存的记录里参数被截断过，JSON 不完整，尽量把能认的字段捞回来。 */
export function salvage(s) {
  if (!s) return {}; try { return JSON.parse(s); } catch { /* 往下捞 */ }
  const o = {}; for (const m of s.matchAll(/"(\w+)":\s*"((?:\\.|[^"\\])*)("|$)?/g)) { let v = m[2].replace(/\\$/, ''); try { v = JSON.parse('"' + v.replace(/\n/g, '\\n') + '"'); } catch { /* 原样 */ } o[m[1]] ??= v; } return o;
}
export function shapeOf(r) { const m = r.meta || {}; if (m.k === 'other' && kindOf(m.name) !== 'other') { const k = kindOf(m.name), i = salvage(m.raw || m.input); return { ...toolMeta(m.name, i), ...m, k }; } if (m.k) return m; const s = toolMeta(m.name, m.name === '命令' ? { command: m.input } : salvage(m.input)); return { ...s, ...m, diff: m.diff || s.diff, raw: m.name === '命令' ? undefined : s.raw }; }

/** 把命令翻成一句人话。认不出来就返回空，界面照旧显示原命令。原文点开都能看到。 */
const leaf = (p) => String(p || '').replace(/["'`,;)]+/g, '').replace(/[\\/]+$/, '').split(/[\\/]/).pop();
const arg = (c) => { const q = c.match(/(?:-(?:Literal)?Path|-FilePath)\s+("[^"]+"|'[^']+'|[^\s|;]+)/i)?.[1] ?? c.replace(/^\S+\s*/, '').split('|')[0].match(/"[^"]+"|'[^']+'|(?<=^|\s)(?!-)[^\s"']+/)?.[0]; const n = leaf(q); return n && !/^[.$~*%]|^\d+$|[{}()]/.test(n) ? n : ''; };
const SAY = [[/^git\s+(status|log|diff|show|branch)/i, () => '查看 git 记录'], [/^git\s+commit/i, () => '提交 git'], [/^git\s/i, () => '操作 git'], [/^(npm|pnpm|yarn)\s+(run\s+)?test|^(pytest|vitest|jest)\b|^node\s.*--test|^cargo test/i, () => '跑测试'], [/^(npm|pnpm|yarn|pip3?|uv|cargo)\s+(i|install|add|ci)\b/i, () => '安装依赖'],
  [/^(Get-ChildItem|gci|ls|dir|tree|find)\b/i, (c) => `查看文件夹 ${arg(c)}`], [/^(Get-Content|gc|cat|type|head|tail|sed\s+-n)\b/i, (c) => `读取 ${/^sed/i.test(c) ? leaf(c.split('|')[0].trim().split(/\s+/).pop()) : arg(c) || '文件'}`], [/^(Select-String|sls|grep|rg|findstr)\b/i, (c) => '查找资料'], [/^(Set-Content|Add-Content|Out-File)\b/i, (c) => `写入 ${arg(c)}`], [/^(New-Item|mkdir|md|touch)\b/i, (c) => `新建 ${arg(c)}`], [/^(Remove-Item|rm|del|rmdir)\b/i, (c) => `删除 ${arg(c)}`], [/^(Copy-Item|cp|copy)\b/i, (c) => `复制 ${arg(c)}`], [/^(Move-Item|mv|move|Rename-Item)\b/i, (c) => `移动 ${arg(c)}`],
  [/^(python3?|py|node|npx|bash|powershell|pwsh)\s/i, (c) => { const f = c.match(/[\w.\u4e00-\u9fff-]+\.(py|m?js|ts|sh|ps1)\b/i)?.[0]; return f ? `运行 ${f}` : '运行一段脚本'; }], [/^(curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b/i, () => '访问网址'], [/^(Get-Date|date|hostname|whoami|Get-Location|pwd)\b/i, () => '查看系统信息']];
export function brief(cmd) {
  const out = []; for (let c of String(cmd || '').replace(/\r/g, '').split(/\n|;|&&|\|\|/)) { c = c.trim().replace(/^(if\s*\(.*?\)\s*\{|\{|\}|&\s+)\s*/i, '').replace(/^\$\w+\s*=\s*/, ''); if (!c || /^(Write-Host|echo|printf|cd|Set-Location|\$|#|\}|exit|sleep|else)/i.test(c)) continue; const k = SAY.find(([r]) => r.test(c)); if (!k) return ''; const t = k[1](c).trim(); if (!out.includes(t)) out.push(t); }
  return out.length ? out.slice(0, 2).join('、') + (out.length > 2 ? `等 ${out.length} 件事` : '') : '';
}

/** 把“正在做”的说法变成“做过了”。 */
export const past = (t) => t.split('、').map((x) => x.replace(/^(查看|读取)文件夹/, '翻了文件夹').replace(/^(查看|读取) ?/, '看了 ').replace(/^跑测试/, '跑了测试').replace(/^运行一段脚本/, '运行了脚本').replace(/^(运行|查找|写入|新建|删除|复制|移动|安装|访问|提交|操作)(?!了)/, '$1了').trim()).join('，');
/** 三家执行时模型自己写的那句说明（Claude 的 description、反重力的 toolSummary、GPT 的 title），官方界面显示的就是它。 */
export const noteOf = (m) => { if (!['run', 'browser', 'pc', 'other', 'agent'].includes(m.k)) return ''; const i = salvage(m.raw || m.input), t = i.description || i.toolSummary || i.title; return typeof t === 'string' && !/^（\d+ 字/.test(t) ? t.replace(/\s+/g, ' ').replace(/[。.]$/, '').trim() : ''; };
/** 命令里提到的文档，给没有说明的命令兜底。 */
const DOC = /[\w\u4e00-\u9fff-]+\.(?:md|txt|html?|json|csv|xlsx|docx|pdf|py|m?js|css)\b/gi;
const some = (l) => l.length < 3 ? l.filter((x, _, a) => x !== '文件' || a.length === 1).join(' 和 ') : `${l[0]}、${l[1]} 等 ${l.length} 个文件`;
/** 一串操作说成一句人话：看了什么、改了什么。不报次数；中途试错不提，最后一步没成才说。 */
export function story(rows, end = true) {
  const L = rows.map(shapeOf), F = { read: new Set(), edit: new Set(), write: new Set() }, did = new Set(), web = [], notes = [], docs = new Set(), T = new Set(); let runs = 0;
  for (const m of L) {
    if (m.error && !['run', 'read'].includes(m.k)) continue;
    if (F[m.k]) { const heads = m.k === 'edit' ? [...(m.diff || '').matchAll(/^▍(\w+)? ?(.*)$/gm)].map((x) => x[2]) : []; for (const f of heads.length ? heads : [m.path]) F[m.k === 'write' && /updated|overw/i.test(m.output || '') ? 'edit' : m.k].add(leaf(f) || '文件'); }
    else if (noteOf(m)) { const t = noteOf(m); if (!notes.includes(t)) notes.push(t); }
    else if (m.k === 'run') { const b = brief(m.cmd), one = b && !b.includes('、') ? b.match(/^读取 (.+\.\w+)$/) : null; if (one) F.read.add(one[1]); else if (/^跑测试$/.test(b)) did.add('跑了测试'); else if (b && !/等 \d+ 件事$/.test(b) && !b.split('、').every((x) => /^(查找资料|运行一段脚本)$/.test(x))) for (const x of past(b).split('，')) did.add(x); else { if (b === '查找资料' && !(m.cmd || '').match(DOC)) T.add('grep'); else runs++; for (const f of (m.cmd || '').match(DOC) || []) docs.add(f); } }
    else if (m.k === 'web') web.push(m.q); else T.add(m.k);
  }
  for (const f of F.edit) F.read.delete(f); for (const f of F.write) { F.read.delete(f); F.edit.delete(f); }
  const out = [], add = (w, x) => out.push([w, x]);
  if (F.read.size) add(3, `看了 ${some([...F.read])}`); if (T.has('grep') || T.has('find')) add(1, '翻了翻文件');
  if (web.length) add(4, web.length === 1 && web[0] && web[0].length < 24 ? `搜了“${web[0]}”` : '上网查了资料'); else if (T.has('fetch')) add(4, '看了网页');
  if (notes.length) { add(7, notes[0]); if (notes.length > 1) add(7, notes.at(-1)); }
  if (F.edit.size) add(9, `改了 ${some([...F.edit])}`); if (F.write.size) add(9, `写好了 ${some([...F.write])}`);
  const d = [...did]; if (d.includes('跑了测试')) add(8, '跑了测试'); const o = d.filter((x) => x !== '跑了测试'); if (o.length && o.length < 3) for (const x of o) add(2, x); else if (o.length) runs++;
  if (runs) add(2, docs.size ? `${/\.(py|m?js)$/i.test([...docs][0]) ? '运行了' : '查了'} ${docs.size < 3 ? [...docs].join(' 和 ') : `${[...docs][0]} 等`}` : notes.length ? '跑了代码' : '跑了段代码');
  for (const k of ['pc', 'browser', 'git', 'agent', 'img', 'skill', 'send', 'ask']) if (T.has(k)) add(5, KIND[k]);
  if (!out.length) out.push([0, T.has('plan') ? KIND.plan : KIND.quiet]);
  const keep = new Set([...out].sort((a, b) => b[0] - a[0]).slice(0, 3)); return out.filter((x) => keep.has(x)).map((x) => x[1]).join('，') + (end && L.at(-1)?.error ? '，最后一步没成' : '');
}
