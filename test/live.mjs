// 真机测试工具：node test/live.mjs <provider> <场景>   会真实消耗少量额度
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const B = process.env.SB_BASE || 'http://127.0.0.1:4317', H = { 'content-type': 'application/json', 'x-switchboard': '1' };
export const get = async (p) => { const r = await fetch(B + p), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
export const post = async (p, b) => { const r = await fetch(B + p, { method: 'POST', headers: H, body: JSON.stringify(b) }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
const evs = []; const wait = [];
export async function listen() { const r = await fetch(B + '/api/events'); let s = ''; (async () => { for await (const c of r.body) { s += Buffer.from(c).toString(); let i; while ((i = s.indexOf('\n\n')) >= 0) { const l = s.slice(0, i); s = s.slice(i + 2); if (l.startsWith('data: ')) { const e = JSON.parse(l.slice(6)); evs.push(e); for (const w of [...wait]) if (w.f(e)) { wait.splice(wait.indexOf(w), 1); w.r(e); } } } } })().catch(() => {}); }
export const until = (f, ms = 90000) => new Promise((r, j) => { const w = { f, r }; wait.push(w); setTimeout(() => { if (wait.includes(w)) j(new Error('等待超时')); }, ms).unref(); });
export const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sb-'));
export const show = async (id, n = 12) => { const c = await get('/api/conv?id=' + encodeURIComponent(id)); for (const m of c.msgs.slice(-n)) console.log(`  [${m.seq}] ${m.role}/${m.provider || '-'}/${m.model || '-'} ${m.meta?.kind || m.meta?.name || ''} | ${m.text.replace(/\s+/g, ' ').slice(0, 160)}${m.meta?.output ? ' => ' + m.meta.output.slice(0, 80).replace(/\s+/g, ' ') : ''}`); console.log('  ctx', c.conv.ctx, '/', c.conv.win, 'binds', c.binds.map((b) => b.provider + ':' + b.synced).join(' ')); return c; };
