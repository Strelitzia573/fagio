import fs from 'node:fs'; import { get, post } from './live.mjs';
const cfg = (await get('/api/boot')).cfg; const f = fs.readFileSync(process.argv[2]);
for (const tidy of (process.argv[3] || '1,0').split(',')) { const t = Date.now(); const r = await fetch((process.env.SB_BASE || 'http://127.0.0.1:4317') + '/api/voice?project=__测试&tidy=' + tidy, { method: 'POST', headers: { 'x-switchboard': '1' }, body: f }); console.log(tidy === '1' ? '整理' : '原样', r.status, Date.now() - t, 'ms', JSON.stringify(await r.json())); }
