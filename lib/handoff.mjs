// 同一个对话换到另一家时的“交接包”。
// 三家的内部记忆互不相通，所以这里交接的是文字：近期原文 + 你说过的话 + 已有的压缩摘要，
// 完整记录另存成文件，新接手的 agent 需要时可以自己去翻，这样没有内容真正丢掉。
import fs from 'node:fs';
import path from 'node:path';
import { DATA, LABEL, estTokens, clip } from './util.mjs';

const who = (m) => m.role === 'user' ? '用户' : m.role === 'assistant' ? `${LABEL[m.provider] || '助手'}${m.model ? `（${m.model}）` : ''}` : '';
const toolLine = (m) => { const x = m.meta || {}; return `  · [操作] ${x.name || '工具'}：${m.text}${x.error ? '（失败）' : ''}`; };

export function writeTranscript(conv, msgs) {
  const f = path.join(DATA, 'handoff', conv.id.replace(/[^\w-]/g, '_') + '.md');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const L = [`# ${conv.title || '对话'} · 完整记录`, ''];
  for (const m of msgs) {
    if (m.role === 'tool') { L.push(toolLine(m)); if (m.meta?.diff) L.push('```diff', m.meta.diff, '```'); else if (m.meta?.output) L.push('```', clip(m.meta.output, 1500), '```'); }
    else if (m.role === 'event') { if (m.meta?.kind === 'compact' && m.text) L.push('', '## 早先内容的压缩摘要', '', m.text, ''); }
    else L.push('', `## ${who(m)}${m.ts ? ' · ' + new Date(m.ts).toLocaleString('zh-CN') : ''}`, '', m.text, '');
  }
  fs.writeFileSync(f, L.join('\n'));
  return f;
}

/** msgs：完整对话；since：对方已经看过的最后一条序号（0 = 从没看过）。 */
export function buildHandoff({ conv, msgs, since = 0, budget = 60000, branch = false, to = '' }) {
  const fresh = msgs.filter((m) => m.seq > since && m.meta?.kind !== 'handoff' && !m.meta?.failed && !(to && m.meta?.ext === to));       // 对方在官方软件里自己聊的，不用再转告它
  const talk = fresh.filter((m) => m.role === 'user' || m.role === 'assistant');
  if (!talk.length) return null;
  const file = writeTranscript(conv, msgs);
  // 从最新往回装，工具操作只留一行
  const recent = []; let used = 0, cut = 0; const cap = budget * 0.65;
  for (let i = fresh.length - 1; i >= 0; i--) {
    const m = fresh[i]; if (m.role === 'event') continue;
    const s = m.role === 'tool' ? toolLine(m) : `【${who(m)}】\n${m.text}`;
    const t = estTokens(s) + 2;
    if (used + t > cap && recent.length) { cut = i + 1; break; }
    if (t > cap) { const keep = clip(s, Math.floor(cap)); recent.unshift(keep); used += estTokens(keep); cut = i; break; }
    recent.unshift(s); used += t;
  }
  const older = fresh.slice(0, cut), out = [];
  let summary = '', mine = [], dropped = 0;
  if (older.some((m) => m.role !== 'event')) {
    const c = older.findLast((m) => m.meta?.kind === 'compact' && m.text);
    if (c) { summary = clip(c.text, Math.floor(budget * 0.4)); used += estTokens(summary); }
    for (const m of older.filter((x) => x.role === 'user').reverse()) {
      const s = '- ' + clip(m.text, 500).replace(/\n+/g, '\n  '), t = estTokens(s);
      if (used + t > budget) { dropped++; continue; }
      mine.unshift(s); used += t;
    }
  }
  const olderTalk = older.filter((m) => m.role === 'user' || m.role === 'assistant').length;
  out.push(branch ? `<交接说明>\n用户从这个对话之前的某一处重新开始。下面是那一处之前的内容，之后聊过的都不算数。` : since ? `<交接说明>\n你之前参与过这个对话。你离开期间，用户换了别的模型继续聊，下面是你没看到的部分。` : `<交接说明>\n用户在同一个对话里换成由你接手。下面是此前的对话，由其他模型完成。`);
  out.push(`请直接接着往下做，不用复述或确认收到。记录里的助手发言不是你说的，拿不准就去核实。`);
  if (olderTalk || fresh.some((m) => m.role === 'tool')) out.push(`完整记录（含每步操作的输出）在这个文件，需要更早或更细的内容时，用读取文件的工具打开它（不要用命令行）：${file}`);
  if (summary) out.push(`\n── 早先内容的摘要 ──\n${summary}`);
  if (mine.length) out.push(`\n── 用户早先说过的话（原文，过长的有截断）──\n${mine.join('\n')}`);
  out.push(`\n── 最近的对话原文 ──\n${recent.join('\n\n')}\n</交接说明>`);
  const text = out.join('\n');
  return { text, stats: { talk: talk.length, verbatim: talk.length - olderTalk, older: olderTalk, mine: mine.length, dropped, summary: !!summary, tokens: estTokens(text), file, since, branch } };
}
