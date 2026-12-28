import { esc } from './md.js';
/** 选中的原文 + 你说的话，拼成一条消息。三家都认这种写法。 */
export const quote = (src, say) => src.trim().split(/\r?\n/).map((l) => ('> ' + l).trimEnd()).join('\n') + '\n\n' + (say || '');
/** 你的消息里，引用的部分单独画成一块。 */
export const said = (t) => {
  const out = []; let q = null, p = null; const end = () => { if (q) out.push(`<blockquote>${esc(q.join('\n'))}</blockquote>`); if (p) { const s = p.join('\n'); out.push(esc(q || out.length ? s.replace(/^\n+/, '') : s)); } q = p = null; };
  for (const l of String(t ?? '').split('\n')) { const m = /^>(?: |$)(.*)$/.exec(l); if (m) { if (p) { while (p.length && !p.at(-1).trim()) p.pop(); end(); } (q ||= []).push(m[1]); } else { if (q) end(); (p ||= []).push(l); } } end(); return out.join('');
};
