import { fixer, namesFrom } from './names.js';
import { md, esc, diff, code, plain } from './md.js';
import { quote, said } from './quote.js';
import { body, row, toUrl, isLocal, fromFile } from './panel.js';
import { ZH, EN, RATES, gather, sentences, spotsOf } from './read.js';
import { known } from './hl.js';
import { KIND, kindOf, shapeOf, brief, past, story, noteOf } from './tool.js';
const $ = (s, r = document) => r.querySelector(s), ALL = ['claude', 'codex', 'agy'], ORDER = ['claude', 'agy', 'codex'], LABEL = { claude: 'Claude', codex: 'Codex', agy: 'Antigravity' };
const APPS = { gemini: { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app', area: 'agy', pill: '网页' }, chatgpt: { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', area: 'codex', pill: '网页' } };
const A = { can: false, cur: '', rect: '0,0,800,600', st: { gemini: {}, chatgpt: {} } };
/** 正在用的几家。停用的不在里面，过去的用量和对话仍用 ALL、ORDER 显示。 */
let P = ALL; const isOff = (p) => !!S.cfg?.off?.[p];
const I = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const IC = { say: I('<path d="M4 10v4h3.500l4.500 4V6l-4.500 4zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>'), pause: I('<path d="M9 6v12M15 6v12" stroke-width="2.4"/>'), play: I('<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>'), prev: I('<path d="M7 6v12M18 6.500v11L10 12z"/>'), next: I('<path d="M17 6v12M6 6.500v11l8-5.500z"/>'), give: I('<path d="M20 5v7a3 3 0 0 1-3 3H5M9 11l-4 4 4 4"/>'), panel: I('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M14.500 4v16"/>'), globe: I('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>'), fwd: I('<path d="M5 12h14M13 6l6 6-6 6"/>'), reload: I('<path d="M19 12a7 7 0 1 1-2.2-5.100M19.500 4v4h-4"/>'), x: I('<path d="m6 6 12 12M18 6 6 18"/>'), side: I('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>'), plus: I('<path d="M12 5v14M5 12h14"/>'), search: I('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>'), chev: I('<path d="m9 6 6 6-6 6"/>'), down: I('<path d="m6 9 6 6 6-6"/>'), chart: I('<path d="M5 20V11M12 20V4M19 20v-6"/>'), gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'), mic: I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'), up: I('<path d="M12 19V5M6 11l6-6 6 6"/>'), stop: I('<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>'), img: I('<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="m4 17 5-4 4 3 3-2 4 3"/>'), dots: I('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>'), check: I('<path d="m5 12 5 5 9-10"/>'), shield: I('<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z"/>'), chat: I('<path d="M5 5h14a1.500 1.500 0 0 1 1.500 1.500v9a1.500 1.500 0 0 1-1.500 1.500h-7l-4.500 3.500V17H5a1.500 1.500 0 0 1-1.500-1.500v-9A1.500 1.500 0 0 1 5 5z"/>'), out: I('<path d="M14 4h6v6M20 4l-9 9M18 14v4.500a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 4 18.500v-11A1.500 1.500 0 0 1 5.500 6H10"/>'), copy: I('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'), txt: I('<path d="M4 6h16M4 12h16M4 18h10"/>'), fork: I('<circle cx="6" cy="5" r="2.2"/><circle cx="18" cy="5" r="2.2"/><circle cx="12" cy="19" r="2.2"/><path d="M6 7.2v1.3a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V7.200M12 11.500v5.300"/>'), save: I('<path d="M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14"/>'), rule: I('<path d="M6 4h9l4 4v12H6zM9.500 11h6M9.500 15h6"/>'), pin: I('<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>'), pen: I('<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>'), box: I('<path d="M4 5h16v4H4zM6 9v10h12V9M10 13h4"/>'), back: I('<path d="m15 6-6 6 6 6"/>'), folder: I('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'), undo: I('<path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2"/>'), goal: I('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>') };
/** 右侧面板的状态，和它里面放文件的那块。用在好几处，所以先定义。 */
const W = { can: false, on: false, tabs: [], cur: '', dev: '', use: null, no: {}, n: 0, rect: '0,0,800,600' }; const D = $('#wdoc');
const stored = (k, d) => { try { return JSON.parse(localStorage[k]) ?? d; } catch { return d; } };
const S = { convs: [], projects: {}, info: {}, cfg: null, scan: {}, area: localStorage.area || 'all', nav: { v: 'home' }, show: 30, id: null, d: null, page: 'chat', draft: {}, pics: [], pick: null, hand: null, goal: false, hits: null, days: 30, metric: 'new' };
const PERM = { ask: ['逐步确认', '每次操作前询问'], edit: ['自动编辑', '敏感操作前询问'], full: ['全自动', '不再询问，请留意重要文件'] };
const narrow = () => innerWidth < 768;

const GONE = '连接已断开。请重新打开 Fagio，内容已保留';
async function api(p, b) { const r = await fetch(p, b === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-switchboard': '1' }, body: JSON.stringify(b) }).catch(() => { throw new Error(GONE); }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || '请求失败'); return j; }
const safe = (f) => async (...a) => { try { return await f(...a); } catch (e) { toast(e.message); } };
let tt; function toast(s) { const t = $('#toast'); t.textContent = s; t.hidden = false; try { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch { /* 旧浏览器回退普通固定定位 */ } clearTimeout(tt); tt = setTimeout(() => { try { if (t.matches(':popover-open')) t.hidePopover(); } catch {} t.hidden = true; }, 4200); }
const K = (n) => n == null ? '–' : n < 1000 ? String(Math.round(n)) : n < 1e6 ? Math.round(n / 1000) + 'K' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'M';
const fmt = (n) => n == null ? '–' : n < 1e4 ? Math.round(n).toLocaleString() : n < 1e8 ? (n / 1e4).toFixed(n < 1e5 ? 1 : 0) + ' 万' : (n / 1e8).toFixed(2) + ' 亿';
const dot = (a) => `<i class="dot ${a || ''}"></i>`, base = (m) => (m || '').replace(/-(low|medium|high|xhigh|max)$/, '');
const theme = () => { const t = localStorage.theme || 'auto'; document.documentElement.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light') : t; $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue(document.documentElement.classList.contains('bare') ? '--bg' : '--side').trim(); window.chrome?.webview?.postMessage('bg' + $('meta[name=theme-color]').content); };        // 窗口最上面那条标题栏跟着界面变色
/* 在自己的窗口外壳里：左上角画红黄绿三个按钮，点了告诉外壳去做 */
const HOST = window.chrome?.webview; if (HOST) { document.documentElement.classList.add('shell'); $('#lights').hidden = $('#edge').hidden = false; $('#lights').onclick = (e) => { const b = e.target.closest('[data-w]'); if (b) HOST.postMessage(b.dataset.w); }; $('#edge').onmousedown = (e) => { if (e.button === 0) HOST.postMessage('top'); }; HOST.addEventListener('message', (e) => { const s = String(e.data); if (s.startsWith('web ')) return fromShell(JSON.parse(s.slice(4))); if (s.startsWith('app ')) return fromApp(JSON.parse(s.slice(4))); const [z, a, w, ap] = s.split(' '); if (w === 'tabs' && !W.can) { W.can = true; document.documentElement.classList.add('wp'); wsay('closeall'); top(); } if (ap === 'apps' && !A.can) { A.can = true; asay('closeall'); if (S.page === 'app' && A.cur) launchApp(A.cur); appBar(); appSpot(); } document.documentElement.classList.toggle('max', z === 'max'); document.documentElement.classList.toggle('away', a === 'off'); }); }
const BARE = matchMedia('(display-mode: window-controls-overlay)'), skin = () => { const R = document.documentElement.classList; R.toggle('bare', BARE.matches); R.toggle('app', !BARE.matches && matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches); theme(); }; skin(); BARE.onchange = skin; matchMedia('(prefers-color-scheme:dark)').onchange = theme;

/* ── 侧栏 ── */
$('#b-side').innerHTML = IC.side; $('#b-new').innerHTML = IC.plus + '新对话'; $('.search span').innerHTML = IC.search; $('#b-usage').innerHTML = IC.chart + '用量'; $('#b-set').innerHTML = IC.gear + '设置';
const toggleSide = () => { $('#pop').hidden = true; W.fold = false; document.body.classList.toggle(narrow() ? 'showside' : 'noside'); top(); appBar(); appSpot(); }; $('#shade').onclick = () => { document.body.classList.remove('showside'); top(); appBar(); appSpot(); };
const closeDrawer = () => document.body.classList.remove('showside');
// 首页只放置顶和最近，其余项目收进“全部项目”。示例和测试不打扰首页。
const isDemo = (p) => p === '示例' || /^_+测试/.test(p), isNoise = (c) => isDemo(c.project) || /AppData[\\/]Local[\\/]Temp/i.test(c.cwd || ''), pj = (n) => S.projects[n] || {}, pname = (n) => pj(n).alias || (n === '随便聊' ? '日常' : n);
const LOOSE = ['Antigravity 对话', 'Codex 临时对话', '主目录', '随便聊'];      // 不算正经项目的归类
const mine = () => S.convs.filter((c) => !c.archived && (S.area === 'all' || c.area === S.area));
const acts = (l) => `<span class="acts">${l.map(([a, ic, t]) => `<a role="button" tabindex="0" data-act="${a}" title="${t}">${IC[ic]}</a>`).join('')}</span>`;
/** 状态灯：闪烁=正在做，黄=等你处理，蓝=做完了你还没看。平时什么都不显示。 */
const fresh = () => stored('unread', {}), mark = (id, v) => { const u = fresh(); if (v) u[id] = v; else if (!u[id]) return; else delete u[id]; const k = Object.keys(u); for (const x of k.slice(0, Math.max(0, k.length - 60))) delete u[x]; localStorage.unread = JSON.stringify(u); };
const state = (c, u = fresh()[c.id]) => c.asking ? ['ask', 'Waiting for you'] : c.busy ? ['run', 'Working'] : c.bg ? ['run', 'Working in background'] : c.out ? c.out.wait ? ['ask', 'Waiting for you in Claude Code'] : ['run', 'Working in Claude Code'] : u === 'fail' ? ['ask', 'Failed'] : u ? ['new', 'Done'] : [];
const lamp = (k, t) => k ? `<i class="lamp l-${k}" title="${t}"></i>` : '', light = (c) => lamp(...state(c));
/** 标签上的灯：汇总那一家的对话。先提醒等你的，再提醒做完没看的，最后才是还在做的。列表里看不到的不算。 */
const areaLamp = (a) => { const u = fresh(), l = S.convs.filter((c) => c.area === a && !c.archived && (c.busy || c.bg || c.out || c.pinned || !isNoise(c) && !pj(c.project).hidden)).map((c) => state(c, u[c.id] || '')); return lamp(...(['ask', 'new', 'run'].map((k) => l.find((x) => x[0] === k)).find(Boolean) || [])); };
const convRow = (c, sub, tagp) => `<div class="cv${c.id === S.id && S.page === 'chat' ? ' on' : ''}" role="button" tabindex="0" data-id="${esc(c.id)}"><span class="t">${esc(c.title || '新对话')}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${tagp ? `<i class="tag">${esc(tagp)}</i>` : ''}${light(c)}${acts(c.archived ? [['unarch', 'undo', '恢复']] : [['pin', 'pin', c.pinned ? '取消置顶' : '置顶'], ['name', 'pen', '改名'], ['arch', 'box', '归档']])}</div>`;
const projRow = (n, k) => `<div class="cv pr" role="button" tabindex="0" data-pj="${esc(n)}">${IC.folder}<span class="t">${esc(pname(n))}</span><em>${k}</em>${acts([['pin', 'pin', pj(n).pinned ? '取消置顶' : '置顶'], ['name', 'pen', '改名'], ['arch', 'box', pj(n).hidden ? '恢复' : '归档']])}</div>`;
/* 左下角额度卡：看哪家就显示哪家，“全部”时三家并排。圆环是剩下多少，低于 20% 变黄、低于 5% 变红。 */
const ring = (left, r = 19, w = 4.5, cls = '') => { const n = 2 * Math.PI * r, v = Math.max(0, Math.min(100, left ?? 0)); return `<circle cx="24" cy="24" r="${r}" fill="none" stroke-width="${w}" class="rt"/><circle cx="24" cy="24" r="${r}" fill="none" stroke-width="${w}" class="rv ${cls} ${left == null ? 'none' : v < 5 ? 'low' : v < 20 ? 'mid' : ''}" stroke-dasharray="${n * v / 100} ${n}" stroke-linecap="round" transform="rotate(-90 24 24)"/>`; };
const winOf = (p, mins) => { const w = S.lim?.[p]?.windows?.find((x) => x.mins === mins); return w ? { left: 100 - w.pct, at: w.reset ? whenShort(w.reset) : w.resetText ? soon(w.resetText, whenShort) : '' } : null; };
const whenShort = (t) => { const d = new Date(t), n = new Date(), hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; return d.toDateString() === n.toDateString() ? hm : d - n < 6048e5 ? '周' + '日一二三四五六'[d.getDay()] + ' ' + hm : `${d.getMonth() + 1}/${d.getDate()}`; };
let quotaAt = 0, quotaT = {}, tries = 0;
const applyLim = (l) => { if (!l) return; const cur = S.lim || {}; for (const k of P) if (l[k] && !(l[k].error && cur[k]?.windows)) cur[k] = l[k]; if (l.today) cur.today = l.today; S.lim = cur; S.limAt = Date.now(); card(); if (S.page === 'usage' && $('#lims')) $('#lims').innerHTML = limits(S.lim); };
const quota = (p, now) => {
  const key = p || 'all'; clearTimeout(quotaT[key]);
  quotaT[key] = setTimeout(async () => {
    if (document.hidden && !p && !now) return;
    quotaAt = Date.now();
    const l = await api('/api/limits' + (p ? '?provider=' + encodeURIComponent(p) : '')).catch(() => null);
    if (l) { applyLim(l); if (!p && tries++ < 6 && ['codex', 'agy'].some((k) => !S.lim?.[k]?.windows && S.info[k]?.login !== false)) setTimeout(() => quota(), 4000); }
  }, now ? 0 : p ? 300 : 0);
};
const resetDue = () => P.some((p) => S.lim?.[p]?.windows?.some((w) => w.reset && w.reset <= Date.now()));
setInterval(() => { if (!document.hidden && resetDue() && Date.now() - quotaAt > 30e3) quota(); }, 15e3);
/** 大数用“万”“亿”，留三位有效数字。 */
const big = (n) => { const [v, u] = n >= 1e8 ? [n / 1e8, ' 亿'] : n >= 1e4 ? [n / 1e4, ' 万'] : [n, '']; return u ? (v >= 100 ? Math.round(v) : v.toFixed(v >= 10 ? 1 : 2)) + u : String(v); };
function card() {
  const Q = $('#quota'); if (!Q) return; const one = S.area !== 'all' ? S.area : null; Q.className = one || 'all'; let h;
  if (!S.lim) h = '<div class="qr"><i class="spin"></i></div>';
  else if (one) { const a = winOf(one, 300), b = winOf(one, 10080), t = S.lim.today?.[one], old = S.lim[one]?.at && Date.now() - S.lim[one].at > 36e5; const g = (x, n, none) => `<div class="qg"><svg viewBox="0 0 48 48">${ring(x?.left)}<text x="24" y="24">${x ? Math.round(x.left) : '–'}</text></svg><div><b>${n}</b><small>${x ? (x.at ? `${esc(x.at)} 恢复` : '') : none}</small></div></div>`;
    h = !S.info[one]?.login ? '<p>未登录</p>' : `<div class="qh"><b>${LABEL[one]}</b><span>剩余 % · <button class="lk" data-qref="${one}" title="立即刷新">刷新</button></span></div><div class="qr">${g(a, '5 小时', one === 'claude' ? '对话后更新' : '暂无')}${g(b, '本周', one === 'claude' ? '对话后更新' : '暂无')}</div><div class="qf"><span>今天 ${big(t?.all ?? t?.n ?? 0)} token</span>${t?.hit != null ? `<span>缓存命中 ${Math.round(t.hit * 100)}%</span>` : ''}${old ? '<span title="对话后更新">稍早</span>' : ''}</div>`; }
  else h = `<div class="qr">${P.map((p) => { const a = winOf(p, 300), b = winOf(p, 10080); return `<button class="q3 ${p}" data-area="${p}" title="${LABEL[p]}：5 小时剩 ${a ? Math.round(a.left) + '%' : '未知'}，本周剩 ${b ? Math.round(b.left) + '%' : '未知'}"><svg viewBox="0 0 48 48">${ring(b?.left, 21, 4)}${ring(a?.left, 14.5, 4, 'in')}<text x="24" y="24">${b ? Math.round(b.left) : '–'}</text></svg><small>${LABEL[p]}</small></button>`; }).join('')}</div><div class="qf"><span>外圈 本周　内圈 5 小时</span><button class="lk" style="margin-left:auto" data-qref="all" title="立即刷新">刷新</button></div>`;
  if (Q._h !== h) { Q._h = h; Q.innerHTML = h; }
}
const appRow = (id, label) => { const x = APPS[id]; return `<div class="cv web-app${S.page === 'app' && A.cur === id ? ' on' : ''}" role="button" tabindex="0" data-app="${id}"><i class="adot ${id}"></i><span class="t">${esc(label || x.name)}</span><em class="pill">${esc(x.pill)}</em></div>`; };
function side() {
  P = ALL.filter((p) => !isOff(p)); if (isOff(S.area) || S.area !== 'all' && !P.includes(S.area)) S.area = localStorage.area = 'all'; card();
  const tabs = ['all', ...ORDER.filter((p) => !isOff(p))];
  const AEl = $('#areas'), ah = tabs.map((a) => `<button role="tab" aria-selected="${S.area === a}" data-area="${a}">${a === 'all' ? '全部' : dot(a) + LABEL[a] + areaLamp(a)}</button>`).join(''); if (AEl._h !== ah) { AEl._h = ah; AEl.innerHTML = ah; }
  $('#b-usage').classList.toggle('on', S.page === 'usage'); $('#b-set').classList.toggle('on', S.page === 'set');
  const T = $('#tree'), y = T.scrollTop, L = mine(), N = S.nav; let h = '';
  if (S.hits) { T._h = null; const r = S.hits.filter((x) => S.area === 'all' || x.area === S.area); T.innerHTML = `<h6>搜索结果</h6>` + (r.map((x) => `<div class="cv hit" role="button" tabindex="0" data-id="${esc(x.id)}" data-seq="${x.seq || ''}">${dot(x.area)}<span class="t">${esc(x.title)}${x.snip ? `<small>${esc(x.snip.replace(/\s+/g, ' '))}</small>` : ''}</span></div>`).join('') || '<p class="mute">无结果</p>'); return; }
  const count = new Map(); for (const c of L) count.set(c.project, (count.get(c.project) || 0) + 1);
  if (N.v === 'home') {
    if (S.area === 'agy') h += `<h6>网页端</h6>${appRow('gemini', 'Gemini')}`;
    if (S.area === 'codex') h += `<h6>网页端</h6>${appRow('chatgpt', 'ChatGPT')}`;
    const pp = [...count.keys()].filter((n) => pj(n).pinned && !pj(n).hidden), pc = L.filter((c) => c.pinned), rec = L.filter((c) => !c.pinned && (c.busy || !isNoise(c)) && !pj(c.project).hidden).filter((c, i) => i < 10 || state(c)[0]);
    if (pp.length || pc.length) h += `<h6>置顶</h6>${pp.map((n) => projRow(n, count.get(n))).join('')}${pc.map((c) => convRow(c)).join('')}`;
    h += rec.length ? `<h6>最近</h6>${rec.map((c) => convRow(c, null, [...LOOSE, 'Claude Code', 'Codex'].includes(pname(c.project)) ? '' : pname(c.project))).join('')}` : '<p class="mute">没有对话</p>';
    h += `<div class="cv all" role="button" tabindex="0" data-nav="projects">${IC.folder}<span class="t">全部项目</span>${IC.chev}</div>`;
    if (S.area === 'all') h += `<h6>网页端</h6>${appRow('gemini', 'Gemini')}${appRow('chatgpt', 'ChatGPT')}`;
    if (S.scan.running) { const p = ALL.reduce((s, k) => s + (S.scan[k] || 0), 0) / 3; h += `<div class="scan">正在导入 ${Math.round(p * 100)}%<div class="bar"><i style="width:${p * 100}%"></i></div></div>`; }
  } else if (N.v === 'projects') {
    const on = [...count.keys()].filter((n) => !pj(n).hidden && !/^_+测试/.test(n)), arch = S.convs.filter((c) => c.archived && (S.area === 'all' || c.area === S.area)).length + [...count.keys()].filter((n) => pj(n).hidden).length;
    const big = on.filter((n) => pj(n).pinned || count.get(n) > 3 && n !== '示例'), small = on.filter((n) => !big.includes(n)); big.sort((a, b) => (pj(b).pinned || 0) - (pj(a).pinned || 0));
    h = `<button class="bk" data-nav="home">${IC.back}全部项目</button>${big.map((n) => projRow(n, count.get(n))).join('')}${small.length ? `<div class="cv all" role="button" tabindex="0" data-odd="1" aria-expanded="${!!S.odd}">${S.odd ? IC.down : IC.chev}<span class="t">其他</span><em>${small.length}</em></div>${S.odd ? small.map((n) => projRow(n, count.get(n))).join('') : ''}` : ''}${arch ? `<div class="cv all" role="button" tabindex="0" data-nav="archive">${IC.box}<span class="t">已归档</span>${IC.chev}</div>` : ''}`;
  } else if (N.v === 'archive') {
    h = `<button class="bk" data-nav="projects">${IC.back}已归档</button>${[...count.keys()].filter((n) => pj(n).hidden).map((n) => projRow(n, count.get(n))).join('')}${S.convs.filter((c) => c.archived).slice(0, 200).map((c) => convRow(c)).join('')}`;
  } else {
    const cs = L.filter((c) => c.project === N.p); h = `<button class="bk" data-nav="projects">${IC.back}<span>${esc(pname(N.p))}</span></button><div class="cv all" role="button" tabindex="0" data-add="${esc(N.p)}">${IC.plus}<span class="t">新对话</span></div>${cs.slice(0, S.show).map((c) => convRow(c)).join('')}${cs.length > S.show ? `<button class="more" data-more="1">再显示 ${Math.min(30, cs.length - S.show)} 个</button>` : ''}`;
  }
  if (T._h === h) return; T._h = h; T.innerHTML = h; T.scrollTop = y;
}
const ask1 = (title, val, fn) => dialog(`<h3>${title}</h3><input type="text" id="nm" value="${esc(val)}" maxlength="80"><div class="row"><button class="btn pri" value="ok">好</button><button class="btn" value="">取消</button></div>`, async (v) => { const t = $('#nm').value.trim(); if (v && t) await fn(t); });
async function act(a, row) {
  const d = row.dataset;
  if (d.pj) { const n = d.pj, set = async (o) => { S.projects = await api('/api/project', { name: n, ...o }); side(); top(); }; if (a === 'pin') return set({ pinned: !pj(n).pinned }); if (a === 'arch') { await set({ hidden: !pj(n).hidden }); return toast(pj(n).hidden ? `“${pname(n)}”已归档` : '已恢复'); } return ask1('项目名称', pname(n), (t) => set({ alias: t === n ? '' : t })); }
  const c = S.convs.find((x) => x.id === d.id); if (!c) return; const set = async (o) => { await api('/api/patch', { conv: c.id, ...o }); refresh(0); };
  if (a === 'pin') { c.pinned = +!c.pinned; side(); return set({ pinned: !!c.pinned }); }
  if (a === 'name') return ask1('对话名称', c.title, (t) => set({ title: t }));
  c.archived = a === 'arch' ? 1 : 0; side(); await set({ archived: a === 'arch' }); toast(a === 'arch' ? '已归档' : '已恢复');
}
$('#side').onclick = safe(async (e) => {
  const a = e.target.closest('[data-act]'); if (a) { e.stopPropagation(); return act(a.dataset.act, a.closest('.cv')); }
  const b = e.target.closest('button,[role=button]'); if (!b) return; const d = b.dataset;
  if (b.id === 'b-side') return toggleSide(); if (b.id === 'b-new') return newChat(S.nav.v === 'project' ? S.nav.p : null); if (b.id === 'b-usage') return go('usage'); if (b.id === 'b-set') return go('set');
  if (d.qref) { quota(d.qref === 'all' ? '' : d.qref, true); return toast('正在刷新额度…'); }
  if (d.app) { closeDrawer(); return openApp(d.app); }
  if (d.area) { S.area = localStorage.area = d.area; side(); if (S.page === 'app') { if (!S.d && !S.new) return d.area === 'all' ? newChat() : jump(d.area); S.page = 'chat'; draw(); } return jump(d.area); }
  if (d.nav) { S.nav = { v: d.nav }; $('#tree').scrollTop = 0; return side(); }

  if (d.odd) { S.odd = !S.odd; return side(); }
  if (d.add) return newChat(d.add); if (d.pj) { S.nav = { v: 'project', p: d.pj }; S.show = 30; $('#tree').scrollTop = 0; return side(); }
  if (d.more) { S.show += 30; return side(); } if (d.id) { closeDrawer(); return open(d.id, Number(d.seq) || 0); }
});
$('#side').onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) { e.preventDefault(); e.target.click(); } };
let qt; $('#q').oninput = (e) => { clearTimeout(qt); const v = e.target.value.trim(); qt = setTimeout(safe(async () => { if (!v) S.hits = null; else { const r = await api('/api/search?q=' + encodeURIComponent(v)); if ($('#q').value.trim() !== v) return; S.hits = r; } side(); }), 260); };

/* ── 打开和切换 ── */
let seqNo = 0; const token = () => { const n = ++seqNo; return () => n === seqNo; };     // 后发先至的旧响应一律丢弃
const dkey = () => S.id || 'new:' + (S.new?.cwd || '').toLowerCase(), draftOf = (k) => S.draft[k] ||= { t: stored('drafts', {})[k] || '', p: [] };
const saveDraft = (k, t, p) => { const d = draftOf(k); d.t = t; if (p) d.p = p; const a = stored('drafts', {}); if (t.trim()) a[k] = t.slice(0, 20000); else delete a[k]; const ks = Object.keys(a); for (const x of ks.slice(0, Math.max(0, ks.length - 30))) delete a[x]; try { localStorage.drafts = JSON.stringify(a); } catch { /* 存满了就只留在内存里 */ } };
/** 正在改的旧消息也有自己的草稿：按 Esc、切走、刷新都不丢，再点那支铅笔就接着改。 */
const ekey = (seq = S.edit?.seq, k = dkey()) => `edit:${k}:${seq}`;
const stash = () => { const i = $('#in'), e = S.edit; if (!i || !e) return false; const d = draftOf(dkey()), on = i.value !== e.t || S.pics.join() !== e.p.join(); saveDraft(ekey(), on ? i.value : '', on ? S.pics : []); S.edit = null; i.value = d.t; S.pics = [...d.p]; return on; };
/** 当前输入框。新对话换文件夹或发出第一句后编号会变，录音靠它找回原来的输入框。 */
let slot = { key: '' };
/** 把一段文字放回某个对话的输入框；人不在那儿就存进它的草稿。 */
function giveBack(key, text, imgs = []) {
  const i = $('#in'); if (i && dkey() === key && S.page === 'chat' && !S.edit) { i.value = [i.value, text].filter(Boolean).join('\n'); S.pics = [...S.pics, ...imgs]; saveDraft(key, i.value, S.pics); pics(); i.focus(); i.oninput(); return true; }
  const d = draftOf(key); saveDraft(key, [d.t, text].filter(Boolean).join('\n'), [...d.p, ...imgs]); return false;
}
const keep = () => { $('#tip').hidden = true; if (R) closeVoice(R); closeQ('add'); const i = $('#in'); if (S.edit) stash(); else if (i) saveDraft(dkey(), i.value, S.pics); at = null; const B = $('#at'); if (B) B.hidden = true; };

function go(p) { keep(); token(); closeDrawer(); S.page = p; draw(); }
function newChat(project) {
  keep(); token(); closeDrawer(); const c = project && S.convs.find((x) => x.project === project && x.cwd && !x.lost && !x.archived), a = S.area !== 'all' ? S.area : S.cfg.defaults.provider;
  S.id = null; S.d = null; S.page = 'chat'; S.hand = null; S.goal = false; S.new = c ? { project, cwd: c.cwd } : { project: '随便聊', cwd: null }; slot = { key: dkey() }; S.pics = [...draftOf(dkey()).p]; history.replaceState(null, '', location.pathname); setPick(a); draw(); $('#in')?.focus();
}
const permOf = (p) => S.cfg.defaults.perms?.[p] || S.cfg.defaults.perm;
function setPick(p, c) { if (isOff(p)) p = [S.cfg.defaults.provider, 'codex', 'agy'].find((x) => !isOff(x)); const D = S.cfg.defaults, m = c && c.area === p ? base(c.model) : ''; S.pick = { provider: p, model: m || D.models[p] || '', effort: (c && c.area === p && c.effort) || D.efforts[p] || '', perm: c?.area === p && c.perm || permOf(p) }; loadModels(p); }
const MODELS = {}; async function loadModels(p) { if (!MODELS[p]) MODELS[p] = await api('/api/models?provider=' + p).catch(() => []); const l = MODELS[p]; if (!l.length) delete MODELS[p]; if (S.pick?.provider === p && l.length) { if (!l.some((m) => m.id === S.pick.model)) S.pick.model = (l.find((m) => m.def) || l[0]).id; const m = l.find((x) => x.id === S.pick.model); if (S.pick.effort && !m.efforts.includes(S.pick.effort)) S.pick.effort = ''; ctl(); } return l; }
/** 点哪家就直接回到那家最近用的对话；已经在那家就不动。 */
const lastIn = () => { if (S.d) localStorage.lastIn = JSON.stringify({ ...stored('lastIn', {}), [S.d.conv.area]: S.id }); };
async function jump(a) {
  lastIn(); if (a === 'all' || S.page === 'chat' && S.d?.conv.area === a) return;
  const L = S.convs.filter((c) => c.area === a && !c.archived), c = L.find((x) => x.id === stored('lastIn', {})[a]) || L.filter((x) => !isNoise(x)).sort((x, y) => y.updated - x.updated)[0]; return c ? open(c.id) : newChat();
}
async function open(id, seq, { skipKeep } = {}) {
  if (!skipKeep) keep(); else { S.edit = null; at = null; const B = $('#at'); if (B) B.hidden = true; }
  closeDrawer(); const ok = token(), atn = S.convs.find((c) => c.id === id)?.msgs || 0, d = await api(`/api/conv?id=${encodeURIComponent(id)}&limit=${seq ? Math.min(400, Math.max(80, atn - seq + 20)) : 80}${seq && atn - seq > 380 ? '&before=' + (seq + 40) : ''}`);
  if (!ok()) return; if (!skipKeep && !S.edit && $('#in')) saveDraft(dkey(), $('#in').value, S.pics);        // 等待期间又放回来的字也要留住
  mark(id); S.id = id; slot = { key: id }; S.d = d; S.late = false; S.page = 'chat'; S.pics = [...draftOf(id).p]; S.hand = null; S.goal = false; setPick(d.conv.area, d.conv); lastIn(); history.replaceState(null, '', '#' + id); draw(); if (isOff(d.conv.area)) safe(handoff)(); syncAt = Date.now(); api('/api/sync', { conv: id }).catch(() => {});
  S.late = seq && d.msgs.length && d.msgs.at(-1).seq < d.conv.msgs; if (S.late) { view(); notes(); }
  if (seq) { const el = $(`[data-s="${seq}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); stick = false; return; } } bottom(true);
}
const V = $('#view'); let stick = true;
V.addEventListener('toggle', (e) => { const d = e.target; if (d.dataset?.t && d.open) { const b = d.querySelector('.tb'), r = S.d?.msgs.find((x) => x.seq === +d.dataset.t); if (b && !b.innerHTML && r) b.innerHTML = toolBody(r); } }, true);
const downBtn = () => { const b = $('#down'); if (b) b.hidden = V.scrollHeight - V.scrollTop - V.clientHeight < 320; };
 V.onscroll = () => { $('#tip').hidden = true; downBtn(); if (V.scrollHeight - V.scrollTop - V.clientHeight < 40) stick = true; }; V.addEventListener('wheel', (e) => { if (e.deltaY < 0) stick = false; }, { passive: true }); V.addEventListener('touchmove', () => { stick = V.scrollHeight - V.scrollTop - V.clientHeight < 40; }, { passive: true }); V.addEventListener('keydown', (e) => { if (['PageUp', 'ArrowUp', 'Home'].includes(e.key)) stick = false; }); const bottom = (f) => { if (f || stick) { V.scrollTop = V.scrollHeight; stick = true; } };

/* ── 顶栏 ── */
/** 现在选的模型，要读多少、读到多少会自动压缩。换模型时跟着变。 */
function room() { const c = S.d.conv, k = S.pick, same = !k || k.provider === c.area, m = k && MODELS[k.provider]?.find((x) => x.id === k.model); return [same ? c.ctx : S.hand?.stats?.tokens ?? null, m?.limit || (same ? c.limit : null)]; }
function top() {
  const T = $('#top'), c = S.d?.conv, hid = narrow() ? !document.body.classList.contains('showside') : document.body.classList.contains('noside'), sb = hid ? `<button class="ic" data-x="side" title="展开侧栏 (Ctrl+B)">${IC.side}</button>` : '';
  document.body.classList.toggle('home', S.page === 'chat' && !c); const wb = W.can && !W.on ? `<button class="ic" data-x="web" title="侧边面板 (Ctrl+J)">${IC.panel}</button>` : '';
  if (S.page !== 'chat') { T.innerHTML = `${sb}<button class="chip" data-x="back">${IC.back}回到对话</button>`; return; }
  if (!c) { T.innerHTML = sb + '<span class="sp"></span>' + wb; return; }
  const [used, lim] = room(), p = lim && used != null ? Math.min(100, used / lim * 100) : null, busy = S.d.live.busy;
  T.innerHTML = `${sb}<button class="ttl" data-x="name" title="改名">${esc(c.title || '新对话')}</button><span class="pjn">${esc(pname(c.project))}</span><span class="sp"></span>` +
    (used != null ? `<button class="ctx${p > 90 ? ' max' : p > 75 ? ' hi' : ''}" data-x="ctx" title="记忆用量">${p != null ? `<span class="bar"><i style="width:${p}%"></i></span>${K(used)} / ${K(lim)}` : K(used)}</button>${p > 60 ? `<button class="btn sm" data-x="compact" ${busy ? 'disabled' : ''}>立即压缩</button>` : ''}` : '') + wb + `<button class="ic" data-x="menu" title="更多">${IC.dots}</button>`;
}
const compactNow = async () => { const r = await api('/api/compact', { conv: S.id }); if (r.conv !== S.id) await reopen(r.conv); };
$('#top').onclick = safe(async (e) => {
  const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x, c = S.d?.conv;
  if (x === 'name') return act('name', { dataset: { id: S.id } });
  if (x === 'side') return toggleSide(); if (x === 'web') return webKey('j'); if (x === 'back') { S.page = 'chat'; return draw(); } if (x === 'compact') return compactNow();
  if (x === 'ctx') { const [used, lim] = room(), p = lim ? Math.min(100, used / lim * 100) : null; return pop(b, `<div class="cx"><h4>记忆<span>${p != null ? Math.round(p) + '%' : ''}</span></h4><div class="bar big"><i style="width:${p || 0}%"></i></div><p class="n"><b>${K(used)}</b> / ${K(lim)}<button class="btn sm" data-c1="1" ${S.d.live.busy ? 'disabled' : ''}>压缩</button></p><p class="tip">到 ${K(lim)} 时自动压缩${c.compactions ? ` · 已压缩 ${c.compactions} 次` : ''}</p>${S.d.usage.length ? `<hr><table><tr><th>用量<th>输入<th>输出<th>缓存</tr>${S.d.usage.map((k) => `<tr><td>${LABEL[k.provider]}<td>${K(k.input + k.cwrite)}<td>${K(k.output)}<td>${K(k.cached)}</tr>`).join('')}</table>` : ''}</div>`, safe(async (d) => { if (d.c1) return compactNow(); })); }
  if (x === 'menu') { const row = { dataset: { id: S.id } }; pop(b, `<button class="i" data-m="pin">${IC.pin}<span>${c.pinned ? '取消置顶' : '置顶'}</span></button><button class="i" data-m="name">${IC.pen}<span>改名</span></button>${isOff(c.area) ? '' : `<button class="i" data-m="app">${IC.out}<span>在 ${{ claude: 'Claude Code', codex: 'ChatGPT', agy: 'Antigravity' }[c.area]} 中打开<small>${c.area === 'codex' ? '返回前请先退出 ChatGPT' : '对话自动同步'}</small></span></button>`}<button class="i" data-m="dir">${IC.folder}<span>打开文件夹</span></button><button class="i" data-m="md">${IC.save}<span>导出 Markdown</span></button><hr><button class="i" data-m="arch">${IC.box}<span>归档</span></button>`, safe(async (d) => { if (d.m === 'app') { const r = await api('/api/open-in', { conv: S.id }); return toast(`正在打开 ${r.app}`); } if (d.m === 'dir') return api('/api/open', { conv: S.id }); if (d.m === 'md') { const r = await api('/api/export?id=' + encodeURIComponent(S.id)), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.text], { type: 'text/markdown;charset=utf-8' })); a.download = r.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return toast('已存到“下载”'); } if (d.m === 'pin') c.pinned = +!c.pinned; await act(d.m, row); if (d.m === 'arch') newChat(); })); }
});
function pickFolder(b, head) {
  const seen = new Map(), n = {}; for (const k of S.convs) if (k.cwd && !k.lost && !k.archived && !isNoise(k) && !/[\\/]worktrees[\\/]/.test(k.cwd) && !LOOSE.includes(k.project) && !pj(k.project).hidden) { n[k.project] = (n[k.project] || 0) + 1; if (!seen.has(k.project)) seen.set(k.project, k.cwd); }
  const L = [...seen].filter(([p]) => n[p] > 1 || pj(p).pinned).sort((a, c) => (pj(c[0]).pinned || 0) - (pj(a[0]).pinned || 0)).slice(0, 6);
  pop(b, `<div class="g">${head || '选择文件夹'}</div><button class="i" data-w="">${IC.chat}<span>不用文件夹</span>${S.new.cwd ? '' : IC.check}</button><hr>${L.map(([n, w]) => `<button class="i" data-w="${esc(w)}" data-n="${esc(n)}" title="${esc(w)}">${IC.folder}<span>${esc(pname(n))}</span>${S.new.cwd && S.new.project === n ? IC.check : ''}</button>`).join('')}<button class="i" data-w="?">${IC.plus}<span>其他…</span></button>`, safe(async (d) => { if (d.w === '?') { toast('请在弹出的窗口中选择'); const r = await api('/api/pick', {}); if (!r.path || S.id || S.page !== 'chat') return; setFolder({ cwd: r.path, project: r.path.split(/[\\/]/).filter(Boolean).pop() }); } else setFolder(d.w ? { cwd: d.w, project: d.n } : { project: '随便聊', cwd: null }); }));
}
const endEdit = () => { if (stash()) toast('修改已保留'); pics(); notes(); $('#in').oninput(); if (S.d && S.pick.provider !== S.d.conv.area) handoff(); };
/** 换文件夹：正在写的字跟着人走。只有那个文件夹本来就有没写完的，才各归各的。 */
function setFolder(n) { if (R) closeVoice(R); const i = $('#in'), t = i.value, p = [...S.pics], old = dkey(); S.new = n; const k = dkey(); if (k !== old) { const d = draftOf(k); if ((t.trim() || p.length) && !d.t.trim() && !d.p.length || !t.trim() && !p.length && !d.t.trim()) { saveDraft(old, '', []); saveDraft(k, t, p); slot.key = k; } else { saveDraft(old, t, p); i.value = d.t; S.pics = [...d.p]; slot = { key: k }; if (t.trim()) toast('已恢复此处的草稿'); } pics(); i.oninput(); } ctl(); i.focus(); }
async function reopen(id) { const p = S.pick, g = S.goal; await open(id); S.pick = p; S.goal = g; refresh(); }

/* ── 对话内容 ── */
// 原图已经被删掉的，不留一个破图标
V.addEventListener('error', (e) => { if (e.target.matches?.('.pic')) e.target.remove(); }, true);
const rel = (p) => { if (!p) return ''; const n = (x) => x.replace(/\\/g, '/').replace(/\/$/, ''), a = n(p), b = n(S.d?.dir || S.d?.conv.cwd || ''); return b && a.toLowerCase().startsWith(b.toLowerCase() + '/') ? a.slice(b.length + 1) : /^([A-Za-z]:)?\//.test(a) ? a.split('/').pop() : a; };
const lang = (p) => ({ ps1: 'powershell', mjs: 'js', txt: '', log: '', csv: '' }[(p || '').split('.').pop().toLowerCase()] ?? (/\.\w+$/.test(p || '') ? p.split('.').pop().toLowerCase() : ''));
/** 一步操作一行：做了什么、对谁做的。细节点开才生成。 */
const picURL = (seq, p) => `/img?c=${encodeURIComponent(S.id)}&s=${seq}${p ? '&p=' + encodeURIComponent(p) : ''}`, shot = (src, alt = '图片') => `<img class="pic" loading="lazy" src="${esc(src)}" alt="${esc(alt)}">`, noMark = (t) => t.replace(/\n?\[图片( ×\d+)?\]/g, '').trim();
/** 回答里插的本地图片：先按文件名显示，存好以后换成真图。 */
const withPics = (h, seq) => h.replace(/<span class="path" data-pic="([^"]*)"[^>]*>([^<]*)<\/span>/g, (_, p, t) => { const d = document.createElement('i'); d.innerHTML = p; const a = document.createElement('i'); a.innerHTML = t; return shot(picURL(seq, d.textContent), a.textContent); });
function tool(r) {
  const m = shapeOf(r), k = m.k === 'write' && /updated|overw/i.test(m.output || '') ? 'edit' : m.k, L = m.k === 'other' ? (m.name || '').split(/__|·/).pop().replace(/_/g, ' ') : KIND[k], tgt = m.path ? rel(m.path) : m.cmd ? m.cmd.replace(/^cd\s+("[^"]*"|\S+)\s*(&&|;)\s*/, '').split('\n')[0] : m.q || r.text || '';
  const see = m.code || m.diff || m.k === 'read' || m.k === 'run' || m.output || m.raw || m.steps;
  const pics = m.pics?.length ? m.pics.map((n) => shot('/up/' + n)).join('') : m.k === 'read' && !m.error && /\.(png|jpe?g|webp|gif)$/i.test(m.path || '') ? shot(picURL(r.seq)) : '';
  const own = noteOf(m), say = own || m.k === 'run' && brief(m.cmd); return `<details class="to${see ? '' : ' flat'}" data-t="${r.seq}"><summary><b>${esc(own || (say ? past(say) : L))}</b><span class="x${m.cmd ? ' mono' : ''}" title="${esc(m.path || m.cmd || tgt)}">${say ? '' : esc(tgt)}</span>${delta(m)}${m.path && ['read', 'write', 'edit'].includes(m.k) && !m.error ? `<button class="ic pv" data-pv="${esc(m.path)}" title="在右侧打开">${IC.panel}</button>` : ''}</summary><div class="tb"></div></details>${pics ? `<div class="shots">${pics}</div>` : ''}`;
}
/** 一步一行，直接看得到；多了就把前面的收起来，留最近六步。记步骤这类杂事不占行。 */
function steps5(g) {
  const real = g.filter((r) => r.meta?.error || !['quiet', 'plan'].includes(shapeOf(r).k)), l = real.length ? real : g.slice(-1), old = l.length > 7 ? l.slice(0, -6) : [];
  return `<div class="run">${old.length ? `<details class="tl"><summary>${IC.chev}<span>前面 ${old.length} 步 · ${esc(story(old, false))}</span></summary><div class="tls">${old.map(tool).join('')}</div></details>` : ''}<div class="tls">${l.slice(old.length).map(tool).join('')}</div></div>`;
}
const delta = (m) => { const l = (m.diff || '').split('\n'), a = m.code && !m.diff ? m.code.trimEnd().split('\n').length : l.filter((x) => /^\+/.test(x)).length, b = l.filter((x) => /^-/.test(x)).length; return ['edit', 'write'].includes(m.k) && (a || b) ? `<em class="df">${a ? `<ins>+${a}</ins>` : ''}${b ? `<del>−${b}</del>` : ''}</em>` : ''; };
const cleanOut = (m) => { let o = m.output || ''; if (m.pics?.length || /^\s*\[图片\]\s*$/.test(o)) o = noMark(o); if (m.k === 'read') o = o.replace(/^Showing lines .*\n?/, '').replace(/^ *\d+(→|\t| (?=\S)|$)/gm, ''); return o.replace(/^\n+/, '').trimEnd(); };
function toolBody(r) {
  const m = shapeOf(r), out = cleanOut(m), dull = !m.error && (m.k === 'write' || m.k === 'edit'), H = [];
  if (m.error) H.push('<p>这一步没全做成</p>');
  if (m.code) H.push(code(m.code.trimEnd(), lang(m.path)));
  if (m.diff) for (const p of m.diff.split(/^(?=▍)/m)) { const h = p.match(/^▍(\w+)? ?(.*)\n/), t = h ? p.slice(h[0].length) : p; if (h) H.push(`<p title="${esc(h[2])}">${{ add: '新建', delete: '删除' }[h[1]] || '修改'} ${esc(rel(h[2]))}</p>`); if (t.trim()) H.push(h?.[1] === 'add' && !/^[+-]/.test(t) ? code(t.trimEnd(), lang(h[2])) : code(t.trimEnd(), 'diff')); }
  if (m.cmd && (m.cmd.length > 70 || m.cmd.includes('\n'))) H.push(code(m.cmd, /PowerShell/i.test(m.name) || r.provider === 'codex' ? 'powershell' : 'bash'));
  if (m.steps) H.push(stepList(m.steps)); if (m.q && m.q.length > 60) H.push(`<p>${esc(m.q)}</p>`);
  if (out && !dull) H.push(m.k === 'read' ? code(out, lang(m.path)) : `<pre class="out">${esc(out)}</pre>`); else if (!out && m.k === 'run') H.push('<p>没有输出</p>');
  if (m.raw) H.push(`<details class="raw"><summary>原始参数</summary><pre>${esc(m.raw)}</pre></details>`); return H.join('');
}
const stepList = (l) => `<div class="steps">${l.map((s) => `<div class="${s.status}"><i>${s.status === 'completed' ? '✓' : ''}</i>${esc(s.text)}</div>`).join('')}</div>`;
/** 每条消息一个独立片段，更新时只替换变了的，不动用户正在选的文字和展开的内容。 */
const bar = (m, me) => `<div class="ma"><button data-cp="${m.seq}" title="复制">${IC.copy}</button>${me ? '' : `<button data-rd="${m.seq}" title="朗读">${IC.say}</button>`}${me ? `<button data-ed="${m.seq}" title="编辑并重发">${IC.pen}</button>` : ''}<button data-fk="${m.seq}" title="由此分叉">${IC.fork}</button></div>`;
const aq = (m) => { if (m.role !== 'tool' || m.meta?.name !== 'ask_question') return null; try { const j = JSON.parse(m.meta.raw || m.meta.input || '{}'); return Array.isArray(j.questions) && j.questions.length ? j.questions.map((q, n) => ({ id: String(n), text: q.question || '', multi: !!q.is_multi_select, options: (q.options || []).map((o) => typeof o === 'string' ? { label: o } : { label: o.label || String(o), desc: o.description || '' }) })) : null; } catch { return null; } };
const choiceCard = (qs, m, answered) => answered ? `<div class="ev"><span>已回答选项</span></div>` : `<div class="ask" data-choice="${m.seq}">${qs.map((q) => `<div data-q="${esc(q.id)}" data-multi="${q.multi ? 1 : ''}"><h4>${dot(m.provider || S.d.conv.area)}${esc(q.text)}</h4>${(q.options || []).map((o) => `<button class="opt" data-o="${esc(o.label)}">${esc(o.label)}${o.desc ? `<small>${esc(o.desc)}</small>` : ''}</button>`).join('')}<input type="text" class="opt" placeholder="其他…"></div>`).join('')}<div class="row"><button class="btn pri" data-a="choose">回答</button></div></div>`;
function msgs(list) {
  const H = []; let i = 0, last = null;
  while (i < list.length) {
    const m = list[i], k = m.meta || {}, aqs = aq(m);
    if (aqs) { H.push(choiceCard(aqs, m, list.slice(i + 1).some((x) => x.role === 'user'))); i++; continue; }
    if (m.role === 'tool') { const g = []; do g.push(list[i++]); while (list[i]?.role === 'tool' && !list[i].meta?.say && !aq(list[i])); if (k.say) { const w = m.provider + (m.model || ''), who = w !== last && m.model ? `<div class="who">${esc(nice(m.model))}</div>` : ''; if (m.model) last = w; H.push(`<div class="mw say">${who}<div class="a">${md(k.say)}</div></div>`); } H.push(steps5(g)); continue; }
    if (m.role === 'user') { last = null; H.push(`<div class="u${m.text.length > 900 ? ' long' : ''}${k.failed ? ' failed' : ''}" data-s="${m.seq}"><div>${k.goal ? '<b>目标：</b>' : ''}${said(k.images?.length ? noMark(m.text) : m.text)}${(k.images || []).map((f) => `<img src="/up/${esc(f)}" alt="附图">`).join('')}</div>${k.failed ? `<p>没有送达 <button class="lk" data-retry="${m.seq}">重试</button><button class="lk" data-reuse="${m.seq}">取回</button></p>` : bar(m, 1)}</div>`); }
    else if (m.role === 'assistant') { const w = m.provider + (m.model || ''), who = w !== last ? `<div class="who">${dot(m.provider)}${esc(nice(m.model) || LABEL[m.provider])}</div>` : ''; last = w; H.push(`<div class="mw" data-s="${m.seq}">${who}<div class="a">${withPics(md(m.text), m.seq)}</div>${bar(m)}</div>`); }
    else if (k.kind === 'plan') { const at = list.findLastIndex((x) => x.role === 'user'); if (!(S.d.live.busy && i > at)) { const n = k.steps.filter((x) => x.status === 'completed').length; H.push(`<details class="tl"><summary>${IC.chev}<span>${n === k.steps.length ? `已完成 ${n} 步` : `已完成 ${n}/${k.steps.length} 步`}</span></summary>${stepList(k.steps)}</details>`); } }
    else if (k.kind === 'compact') H.push(`<div class="ev"><span>记忆已压缩${k.pre ? ` · ${K(k.pre)}${k.post ? ` → ${K(k.post)}` : ''}` : ''}</span>${m.text ? `<button data-full="${m.seq}">摘要</button>` : ''}</div>`);
    else if (k.kind === 'handoff') { const s = k.stats || {}; last = null; H.push(`<div class="ev"><span>${s.branch ? '延续对话' : k.from === k.to ? `${LABEL[k.to]} 已跟上` : `${LABEL[k.from]} → ${LABEL[k.to]}`} · ${s.native ? '记忆完整' : s.edited ? '使用你的版本' : `${s.verbatim} 条消息`}</span>${m.text || k.file ? `<button data-full="${m.seq}">详情</button>` : ''}</div>`); }
    else if (k.kind === 'choices' && Array.isArray(k.questions)) H.push(choiceCard(k.questions, m, list.slice(i + 1).some((x) => x.role === 'user')));
    else if (k.kind === 'error') H.push(`<div class="err">${esc(m.text)}</div>`);
    else H.push(`<div class="ev"><span>${esc(m.text)}</span></div>`);
    i++;
  }
  return H;
}
function patchMsgs() {
  const B = $('#ms'); if (!B) return; const H = msgs(S.d.msgs), T = document.createElement('template');
  for (let i = 0; i < H.length; i++) {
    const o = B.children[i]; if (o && o._h === H[i]) continue;
    T.innerHTML = H[i]; const n = T.content.firstElementChild; n._h = H[i];
    if (!o) { B.append(n); continue; } if (B.children[i + 1]?._h === H[i]) { o.remove(); i--; continue; }
    if (o.matches('.run') && n.matches('.run')) { const was = new Set([...o.querySelectorAll('details[open]')].map((d) => d.dataset.t || 'old')); for (const d of n.querySelectorAll('details')) if (was.has(d.dataset.t || 'old')) d.open = true; o.replaceWith(n); }
    else if (o.matches('details') && n.matches('details')) { const a = [o, ...o.querySelectorAll('details')], b = [n, ...n.querySelectorAll('details')]; b.forEach((x, j) => { if (a[j]?.open) x.open = true; }); o.replaceWith(n); }
    else if (o.dataset.s && o.dataset.s === n.dataset.s) o.replaceWith(n); else o.before(n);
  }
  while (B.children.length > H.length) B.lastElementChild.remove();
}
const nice = (m) => { if (!m) return ''; for (const p of P) { const x = MODELS[p]?.find((k) => k.id === m || k.id === base(m)); if (x && x.id !== 'default') return x.name; } return m.replace(/^claude-/, 'Claude ').replace(/^gpt-/, 'GPT-').replace(/^gemini-/, 'Gemini '); };
function view() {
  const c = S.d; if (!c) { const h = new Date().getHours(); V.innerHTML = `<div class="col hello"><h2>${h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'}，聊点什么？</h2></div>`; return; }
  V.innerHTML = `<div class="col">${c.more ? '<button class="early" data-early>显示更早的内容</button>' : ''}<div id="ms"></div>${S.late ? '<button class="early" data-late="1">回到最新的内容</button>' : ''}<div id="lv"><div id="pt"></div><div id="asks"></div><div id="now"></div><div id="qu"></div></div></div>`; patchMsgs(); live();
}
/** 逐段比较，只换变了的段落；前面已经写完的段落不动，选中的文字和展开的代码都保住。 */
function morph(box, h) {
  const T = document.createElement('template'); T.innerHTML = h; const n = [...T.content.childNodes];
  n.forEach((x, i) => { const o = box.childNodes[i], k = x.outerHTML ?? x.textContent; if (o && o._h === k) return; x._h = k; if (!o) return box.append(x); if (o.classList?.contains('open') && x.classList?.contains('fold')) { x.classList.add('open'); x.querySelector('.unfold').textContent = '收起'; } const sl = o.querySelector?.('pre')?.scrollLeft; o.replaceWith(x); if (sl) x.querySelector('pre')?.scrollTo(sl, 0); });
  while (box.childNodes.length > n.length) box.lastChild.remove();
}
const put = (id, h) => { const e = $(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } };
/** 正在输出的文字、权限卡片、进度各占一块，互不重绘，正在填的内容不会被冲掉。 */
function live() {
  const l = S.d?.live; if (!$('#lv') || !l) return; const p = S.pick?.provider && l.busy ? l.provider || S.d.conv.area : S.d.conv.area;
  put('#pt', l.partial?.text ? `<div class="who">${dot(p)}${esc(nice(l.model || S.d.conv.model) || LABEL[p])}</div><div class="a"></div>` : l.tool?.say ? `<div class="a">${md(l.tool.say)}</div>` : ''); if (l.partial?.text) morph($('#pt .a'), md(l.partial.text));
  const A = $('#asks'), ids = new Set(l.asks.map((a) => a.id)); for (const e of [...A.children]) if (!ids.has(e.dataset.ask)) e.remove(); for (const a of l.asks) if (![...A.children].some((e) => e.dataset.ask === a.id)) A.insertAdjacentHTML('beforeend', ask(a));
  put('#now', l.busy && !l.asks.length ? capsule(l) : !l.busy && l.bg?.length ? `<div class="cap"><button disabled><i class="pulse ${S.d.conv.area}"></i><span class="x">${esc(`In background · ${l.bg[0].text}${l.bg.length > 1 ? ` +${l.bg.length - 1}` : ''}`)}</span></button></div>` : l.out && !l.busy ? `<div class="cap"><button disabled><i class="pulse claude"></i><span class="x">${l.out.wait ? 'Waiting for you in Claude Code' : 'Working in Claude Code…'}</span><time class="el"></time></button></div>` : '');
  put('#qu', (l.hold && l.queue?.length ? `<div class="note wrap"><b class="st">Waiting</b><span>${esc(l.hold)}</span><button class="lk" data-split="1">在副本中发送</button></div>` : l.paused && l.queue?.length ? `<div class="note"><span>${l.queue.length} 条待发送</span><button class="lk" data-resume="1">发送</button><button class="lk" data-clearq="1">全部取回</button></div>` : '') + (l.queue || []).map((q) => `<div class="note">${dot(q.provider)}<b class="st">${q.steer ? 'Sent' : 'Queued'}</b><span title="${esc(q.text)}">${esc(q.text)}</span>${q.steer ? '<small>做完这一步就看</small>' : `${l.busy ? '<button class="lk" data-nowq="1" title="停下当前回复，马上看这句">现在就说</button>' : ''}<button class="lk" data-unq="${esc(q.id)}">编辑</button>`}</div>`).join(''));
  elapsed(); bottom();
}
/** 进度胶囊：平时一行，点开看步骤和做过的操作。没有明确步骤时只说做了几项，不编总数。 */
const VERB = { run: 'Running', read: 'Reading', write: 'Writing file', edit: 'Editing', find: 'Searching files', grep: 'Searching files', web: 'Searching web', fetch: 'Reading web', plan: 'Planning', agent: 'Delegating', ask: 'Waiting for you', img: 'Drawing', skill: 'Using skill', browser: 'Browsing', other: 'Working' };
const doingTool = (t) => { const k = shapeOf({ meta: { name: t.name } }).k, s = k === 'run' || t.name === 'execute' ? brief(t.text) : ''; return `${VERB[t.name === 'execute' ? 'run' : k] || 'Working'}${s ? ' · ' + s : ''}…`; };
function capsule(l) {
  const P1 = l.plan, n = P1?.filter((x) => x.status === 'completed').length, cur = P1?.find((x) => x.status === 'inProgress') || P1?.find((x) => x.status === 'pending');
  const doing = l.compacting ? 'Compacting…' : l.tool ? doingTool(l.tool) : l.partial?.text ? 'Writing…' : l.think ? `Thinking · ${thought(l.think)}` : 'Thinking…';
  const line = P1 && !l.compacting ? cur ? `Step ${Math.min(n + 1, P1.length)}/${P1.length} · ${cur.text}` : `All ${P1.length} steps done · ${doing}` : doing, can = !!P1;
  return `<div class="cap${S.cap && can ? ' open' : ''}"><button ${can ? 'data-cap="1"' : 'disabled'} aria-expanded="${!!(S.cap && can)}"><i class="pulse ${l.provider || S.d.conv.area}"></i><span class="x">${esc(line)}</span><time class="el"></time>${can ? IC.down : ''}</button>${S.cap && can ? `<div class="capx">${stepList(P1)}</div>` : ''}</div>`;
}
const thought = (t) => (t.replace(/[*#`]/g, '').split('\n').map((x) => x.trim()).filter(Boolean).pop() || '').slice(0, 90);
function elapsed() { const e = $('.el'), v = S.d?.live, s = v?.busy ? v.since : v?.out?.since; if (e && s) { const n = Math.max(0, Math.round((Date.now() - s) / 1000)); e.textContent = n < 3 ? '' : n < 60 ? `${n}s` : `${Math.floor(n / 60)}m ${n % 60}s`; } } setInterval(() => { if ((S.d?.live.busy || S.d?.live.out) && !document.hidden) elapsed(); }, 1000);
function ask(a) {
  if (a.kind === 'question') return `<div class="ask" data-ask="${esc(a.id)}">${a.questions.map((q) => `<div data-q="${esc(q.id)}" data-multi="${q.multi ? 1 : ''}"><h4>${dot(a.provider)}${esc(q.text)}</h4>${q.options.map((o) => `<button class="opt" data-o="${esc(o.label)}">${esc(o.label)}${o.desc ? `<small>${esc(o.desc)}</small>` : ''}</button>`).join('')}<input type="text" class="opt" placeholder="其他…"></div>`).join('')}<div class="row"><button class="btn pri" data-a="reply">回答</button></div></div>`;
  return `<div class="ask" data-ask="${esc(a.id)}"><h4>${dot(a.provider)}${LABEL[a.provider]} 想${/^(运行|修改|新建|删除|执行|申请|读取|访问|搜索)/.test(a.title) ? esc(a.title) : `执行：${esc(a.title)}`}</h4>${a.reason ? `<p>${esc(a.reason)}</p>` : ''}${a.diff ? `<pre>${diff(a.diff)}</pre>` : ''}${a.detail && !(a.diff && a.detail.startsWith('{')) ? `<pre>${esc(a.detail)}</pre>` : ''}<div class="row"><button class="btn pri" data-a="yes">允许</button>${a.session ? '<button class="btn" data-a="always">始终允许</button>' : ''}<button class="btn" data-a="no">拒绝</button></div></div>`;
}
/** 代码框上的“复制”和“展开”，对话和右侧面板共用。 */
function codeBtn(b) {
  const d = b.dataset; if ('copy' in d) { const raw = b.textContent; navigator.clipboard.writeText(b.closest('.code').querySelector('code').textContent); b.textContent = '已复制'; setTimeout(() => { b.textContent = raw; }, 1200); return true; }
  if ('fold' in d) { const c = b.closest('.code'), o = c.classList.toggle('open'); b.textContent = o ? '收起' : d.fold; if (!o) c.scrollIntoView({ block: 'nearest' }); return true; } return false;
}
V.onclick = safe(async (e) => {
  const t = e.target, b = t.closest('button');
  if (!b && t.matches('.u img,.pic')) return dialog(`<img class="zoom" src="${esc(t.getAttribute('src'))}" alt="预览图"><div class="row"><button class="btn" value="">关闭</button></div>`);
  if (!b && W.can) { const p = pathAt(t); if (p) return openFile(p); }
  if (!b && t.closest('.u.long')) return t.closest('.u.long').classList.remove('long');
  if (!b) return; const d = b.dataset, row = (n) => S.d.msgs.find((x) => x.seq === +n);
  if (d.cp) { const m = row(d.cp); await navigator.clipboard.writeText(m.role === 'assistant' ? plain(m.text) : m.text); b.innerHTML = IC.check; setTimeout(() => { b.innerHTML = IC.copy; }, 1200); return; }
  if (d.rd) return readEl(b.closest('.mw').querySelector('.a'), { id: S.id, seq: +d.rd });
  if (d.fk) { const r = await api('/api/fork', { conv: S.id, seq: +d.fk }); await open(r.conv); refresh(0); return toast('已创建分支'); }
  if (d.ed) { if (S.d.live.busy) return toast('请先停止回复'); const m = row(d.ed), i = $('#in'); if (S.edit) stash(); else saveDraft(dkey(), i.value, S.pics); const o = draftOf(ekey(m.seq)); S.edit = { seq: m.seq, t: m.text, p: [...(m.meta?.images || [])] }; S.hand = null; at = null; i.value = o.t || m.text; S.pics = o.t || o.p.length ? [...o.p] : [...S.edit.p]; pics(); notes(); i.focus(); i.oninput(); return; }
  if (d.clearq) { const cid = S.id, had = [...(S.d.live.queue || [])], r = await api('/api/unqueue', { conv: cid }), l = r.items || had; if (l.length) giveBack(cid, l.map((x) => x.text).join('\n'), l.flatMap((x) => x.images || [])); return toast('已取回'); } if (d.cap) { S.cap = !S.cap; return live(); }
  if (codeBtn(b)) return; if (d.pv) { e.preventDefault(); return openFile(d.pv); }
  if (d.late) return open(S.id);
  if ('early' in d) { const id = S.id, h = V.scrollHeight, r = await api(`/api/conv?id=${encodeURIComponent(id)}&before=${S.d.msgs[0].seq}&limit=120`); if (S.id !== id || !S.d || r.msgs.at(-1)?.seq >= S.d.msgs[0].seq) return; S.d.msgs.unshift(...r.msgs); S.d.more = r.more; stick = false; view(); V.scrollTop = V.scrollHeight - h; return; }
  if (d.full) { const id = S.id, m = S.d.msgs.find((x) => x.seq === +d.full), r = await api(`/api/note?id=${encodeURIComponent(id)}&seq=${d.full}`); return dialog(`<h3>${m.meta.kind === 'compact' ? '压缩摘要' : '当时的交接内容'}</h3><textarea readonly>${esc(r.text)}</textarea><div class="row"><button class="btn pri" value="copy">复制</button><button class="btn" value="">关闭</button></div>`, async (v) => { if (v === 'copy') { await navigator.clipboard.writeText(r.text); toast('已复制'); } }); }
  if (d.retry) { const k = S.pick; await api('/api/send', { conv: S.id, retry: +d.retry, text: '', provider: k.provider, model: k.model === 'default' ? '' : k.model, effort: effOf(k), perm: k.perm, now: true }); return; }
  if (d.reuse) { const m = S.d.msgs.find((x) => x.seq === +d.reuse), i = $('#in'); i.value = [i.value, m.text].filter(Boolean).join('\n'); S.pics = [...S.pics, ...(m.meta.images || [])]; pics(); i.focus(); i.oninput(); return; }
  if (d.nowq) { const id = S.id; await api('/api/stop', { conv: id }); for (let i = 0; i < 40 && S.d?.live.busy && S.id === id; i++) await new Promise((r) => setTimeout(r, 200)); return api('/api/resume', { conv: id }); }
  if (d.split) { const k = S.pick, r = await api('/api/split', { conv: S.id }); await open(r.conv); S.pick = k; ctl(); refresh(0); return toast(r.partialError ? `已另开新对话，但还有 ${r.remaining} 条因出错暂停：${r.partialError}` : '已创建副本'); }
  if (d.resume) return api('/api/resume', { conv: S.id });
  if (d.unq) { const cid = S.id, r = await api('/api/unqueue', { conv: cid, id: d.unq }); if (r.item) toast(giveBack(cid, r.item.text, r.item.images || []) ? '已取回' : '已放回原对话的输入框'); return; }
  if (d.o !== undefined) { const q = b.closest('[data-q]'); if (!q.dataset.multi) q.querySelectorAll('.on').forEach((x) => x !== b && x.classList.remove('on')); b.classList.toggle('on'); return; }
  if (d.a === 'choose') {
    const k = b.closest('.ask'), qs = [...k.querySelectorAll('[data-q]')], out = [];
    for (const q of qs) { const f = q.querySelector('input').value.trim(), v = [...q.querySelectorAll('.on')].map((x) => x.dataset.o); if (f) v.push(f); if (!v.length) return toast('请先选择或填写回答'); const h = q.querySelector('h4')?.textContent?.trim(); out.push(qs.length > 1 && h ? `${h}\n${v.join('；')}` : v.join('；')); }
    const text = out.join('\n\n'), pk = S.pick, inf = S.info[pk.provider];
    if (!inf?.installed || !inf.login) return toast(`${LABEL[pk.provider]} 还没${inf?.installed ? '登录' : '安装'}，请前往设置`);
    await api('/api/send', { conv: S.id, provider: pk.provider, model: pk.model === 'default' ? '' : pk.model, effort: effOf(pk), perm: pk.perm, text });
    stick = true; bottom(true); return;
  }
  if (d.a) { const k = b.closest('.ask'), id = k.dataset.ask; const o = { conv: S.id, id, allow: d.a !== 'no', always: d.a === 'always' }; if (d.a === 'reply') { o.answers = {}; for (const q of k.querySelectorAll('[data-q]')) { const f = q.querySelector('input').value.trim(), v = [...q.querySelectorAll('.on')].map((x) => x.dataset.o); if (f) v.push(f); if (!v.length) return toast('请先回答所有问题'); o.answers[q.dataset.q] = q.dataset.multi ? v : v.at(-1); } } const cid = S.id, r = await api('/api/answer', o); if (S.id === cid) { S.d.live.asks = S.d.live.asks.filter((x) => x.id !== id); live(); if (!r.ok) toast('请求已失效'); } return; }
  if (d.g) return pageClick(d, b);
});

/* ── 输入区 ── */
const HINT = '说点什么…', GOAL = '想达成什么目标？';
function dock() {
  const D = $('#dock'); if (S.page !== 'chat') { D.innerHTML = ''; return; }
  D.innerHTML = `<div><button id="down" title="回到底部" hidden>${IC.down}</button><div id="notes"></div><div id="at" hidden></div><div class="box"><div id="cm" hidden></div><div id="pics" class="pics" hidden></div><div class="ed"><div id="ghost" class="ghost" hidden></div><textarea id="in" rows="1" writingsuggestions="false" placeholder="${S.goal ? GOAL : HINT}"></textarea></div><div class="ctl" id="ctl"></div></div></div>`;
  const i = $('#in'); i.value = draftOf(dkey()).t; S.pics = [...draftOf(dkey()).p]; const size = () => { i.style.height = 'auto'; i.style.height = i.scrollHeight + 'px'; const has = !!i.value.trim() || S.pics.length > 0 || marks().length > 0, g = $('.go[data-c="send"], .go[data-c="stop"]'); if (S.d?.live.busy && (!!$('.go.stop2') !== has)) return ctl(); if (g?.dataset.c === 'send') g.disabled = !has; }; let st; i.oninput = () => { size(); mention(); clearTimeout(st); const k = dkey(); const ed = S.edit?.seq; st = setTimeout(() => { if (dkey() !== k || $('#in') !== i || S.edit?.seq !== ed) return; if (ed) saveDraft(ekey(), i.value === S.edit.t ? '' : i.value, S.pics); else saveDraft(k, i.value); }, 400); };
  i._size = size; i.onscroll = () => { $('#ghost').scrollTop = i.scrollTop; };
  i.onkeydown = (e) => { if (R && !R.q && !e.ctrlKey && !e.metaKey && (e.key.length === 1 || ['Backspace', 'Delete', 'Process'].includes(e.key))) closeVoice(R);        // 说着说着动手打字，就停下来让你改
    if (at && mentionKey(e)) return; if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); } };
  i.onpaste = (e) => { const f = [...e.clipboardData.files].filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); addPics(f); } };
  const b = $('.box'); b.onclick = (e) => { if (e.target === b) i.focus(); }; b.ondragover = (e) => { e.preventDefault(); b.classList.add('drop'); }; b.ondragleave = () => b.classList.remove('drop'); b.ondrop = (e) => { e.preventDefault(); b.classList.remove('drop'); addPics([...e.dataTransfer.files]); };
  $('#down').onclick = () => bottom(true); ctl(); pics(); notes(); size();
}
function ctl() {
  const C = $('#ctl'), k = S.pick; if (!C || !k) return; const busy = S.d?.live.busy, has = !!($('#in')?.value.trim() || S.pics.length || marks().length);
  const mic = S.voice === 'start' ? '<span class="chip"><i class="spin"></i></span>' : S.hear ? '<span class="chip"><i class="spin"></i>Transcribing…</span>' : `<button class="ic" data-c="mic" title="听写 (Ctrl+M)">${IC.mic}</button>`;
  const actBtn = busy && !has ? `<button class="go" data-c="stop" title="停止 (Esc)">${IC.stop}</button>` : `${busy ? `<button class="go stop2" data-c="stop" title="停止 (Esc)">${IC.stop}</button>` : ''}<button class="go" data-c="send" title="${busy ? '稍后发送' : '发送'}" ${has ? '' : 'disabled'}>${IC.up}</button>`;
  if (S.voice === 'rec') { C.innerHTML = `<button class="ic" data-c="nomic" title="取消">${IC.x}</button><canvas id="wv" class="wv"></canvas><time id="rt" class="rt">0:00</time><button class="chip dev" data-c="vdev" title="换麦克风">${IC.mic}<span>${esc(R?.dev || '')}</span></button><button class="chip" data-c="vlang" title="换识别语言">${localStorage.vlang === 'en-US' ? 'English' : '中文'}</button><button class="chip on" data-c="mic" title="完成 (Esc)">${IC.check}说完了</button><button class="go" data-c="send" title="发送 (Enter)">${IC.up}</button>`; return; }
  C.innerHTML = `<button class="ic" data-c="img" title="加图片">${IC.img}</button>${S.d ? '' : `<button class="chip dir" data-c="dir" title="文件夹">${IC.folder}<span>${S.new.cwd ? esc(pname(S.new.project)) : '不用文件夹'}</span></button>`}<button class="chip perm${k.perm === 'full' ? ' full' : ''}" data-c="perm" title="权限：${PERM[k.perm][0]}">${IC.shield}<span>${PERM[k.perm][0]}</span></button><button class="chip goal${S.goal ? ' on' : ''}" data-c="goal" title="设为目标，持续到完成">${IC.goal}<span>目标</span></button><span class="sp"></span><button class="chip model" data-c="model" title="换模型">${dot(k.provider)}<span>${esc(nice(k.model) || LABEL[k.provider])}${effOf(k) ? ' · ' + esc(EFF(effOf(k))) : ''}</span>${IC.down}</button>${mic}${actBtn}`;
}
/** 没选过时显示官方默认的那一档，不再单列一个“默认”。 */
const effOf = (k) => k.effort || MODELS[k.provider]?.find((m) => m.id === k.model)?.effort || '';
const EFF = (e) => ({ low: '低', medium: '中', high: '高', xhigh: '超高', max: '最高', ultra: 'Ultra', ultracode: 'Ultra', persistent: '持续' })[e] || e;
$('#dock').onclick = safe(async (e) => {
  const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c;
  if (c === 'dir') return pickFolder(b);
  if (c === 'send') return send(); if (c === 'stop') return api('/api/stop', { conv: S.id }); if (c === 'mic') return mic(); if (c === 'nomic') return mic(true); if (c === 'vdev') return micMenu(b); if (c === 'vlang') { localStorage.vlang = localStorage.vlang === 'en-US' ? 'zh-CN' : 'en-US'; if (R?.live) R.rec.stop(); return ctl(); }
  if (c === 'img') { const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.multiple = true; f.onchange = () => addPics([...f.files]); return f.click(); }
  if (c === 'goal') { S.goal = !S.goal; $('#in').placeholder = S.goal ? GOAL : HINT; $('#in').focus(); return ctl(); }
  if (c === 'perm') return pop(b, ['edit', 'full'].map((k) => [k, PERM[k]]).map(([k, [n, d]]) => `<button class="i" data-v="${k}"><span>${n}<small>${d}</small></span>${S.pick.perm === k ? IC.check : ''}</button>`).join(''), safe(async (d) => { S.pick.perm = d.v; ctl(); if (!S.id) return; const busy = S.d?.live.busy, r = await api('/api/perm', { conv: S.id, perm: d.v }); if (busy) toast(r.now ? `已切换为${PERM[d.v][0]}` : `${PERM[d.v][0]}，下一条消息起生效`); }));
  if (c === 'model') return modelMenu(b);
});
/* 模型菜单：一次只看一家，常用的在前，旧版收在“更多”里，思考深浅固定在底部 */
const recent = () => stored('recent', []).filter((r) => P.includes(r.p) && MODELS[r.p]?.some((m) => m.id === r.m));
function modelMenu(b) {
  let tab = S.pick.provider, more = false, q = '';
  const use = (p, m) => { const sw = S.pick.provider !== p; if (sw) { S.pick.effort = S.cfg.defaults.efforts[p] || ''; S.pick.perm = p === S.d?.conv.area && S.d.conv.perm || permOf(p); } S.pick.provider = p; S.pick.model = m; const x = MODELS[p]?.find((k) => k.id === m); if (x && !x.efforts.includes(S.pick.effort)) S.pick.effort = ''; ctl(); top(); if (sw) safe(handoff)(); };
  const note = (m) => m?.id === 'default' ? '自动选择' : m?.note || '';
  const item = (p, m, n = note(m)) => `<button class="i" data-p="${p}" data-v="${esc(m.id)}">${dot(p)}<span>${esc(m.name)}${n ? `<small>${esc(n)}</small>` : ''}</span>${S.pick.provider === p && S.pick.model === m.id ? IC.check : ''}</button>`;
  const show = (again) => {
    const l = MODELS[tab], inf = S.info[tab], rc = recent().filter((r) => !(r.p === S.pick.provider && r.m === S.pick.model)).slice(0, 3); let body;
    if (!inf?.installed) body = '<p>未安装</p>'; else if (!inf.login) body = '<button class="i" data-set="1"><span>登录…</span></button>'; else if (!l) body = '<p><i class="spin"></i></p>';
    else { const m4 = l.some((m) => m.main) ? l.filter((m) => m.main).slice(0, 6) : l.slice(0, 4), cur = l.find((m) => tab === S.pick.provider && m.id === S.pick.model), top = cur && !m4.includes(cur) ? [cur, ...m4.slice(0, Math.max(3, m4.length - 1))] : m4, rest = l.filter((m) => !top.includes(m)), hit = q ? l.filter((m) => (m.name + m.id + note(m)).toLowerCase().includes(q.toLowerCase())) : null;
      body = more ? `<label class="mq">${IC.search}<input type="text" id="mq" placeholder="搜索 ${LABEL[tab]} 的模型" value="${esc(q)}"></label><div id="mlist">${(hit || [...top, ...rest]).map((m) => item(tab, m)).join('') || '<p>无结果</p>'}</div>` : top.map((m) => item(tab, m)).join('') + (rest.length ? `<button class="i sub" data-more="1"><span>更多模型</span><em>${rest.length}</em>${IC.chev}</button>` : ''); }
    const ef = MODELS[S.pick.provider]?.find((m) => m.id === S.pick.model)?.efforts.filter((x) => x !== 'persistent' || S.pick.effort === x) || [];
    pop(b, `<div class="mm"><div class="sg">${P.map((p) => `<button data-tab="${p}" class="${p === tab ? 'on' : ''}">${dot(p)}${LABEL[p]}</button>`).join('')}</div>${rc.length && !more ? `<div class="g">最近</div>${rc.map((r) => item(r.p, MODELS[r.p].find((m) => m.id === r.m))).join('')}<hr>` : ''}<div class="ml">${body}</div>${ef.length && tab === S.pick.provider ? `<div class="mf"><span>思考</span>${ef.map((x) => `<button data-e="${esc(x)}"${/^ultra/.test(x) ? ' title="效果最强，用量最高"' : ''} class="${effOf(S.pick) === x ? 'on' : ''}">${esc(EFF(x))}</button>`).join('')}</div>` : ''}</div>`,
      (d) => { if (d.set) return go('set'); if (d.tab) { tab = d.tab; more = false; q = ''; if (!MODELS[tab] && S.info[tab]?.login) loadModels(tab).then(() => !$('#pop').hidden && show(true)); return show(true); } if (d.more) { more = true; return show(true); } if (d.e !== undefined) { S.pick.effort = d.e; ctl(); return show(true); } use(d.p, d.v); }, { again, stay: (d) => d.tab || d.more || d.e !== undefined });
    const i = $('#mq'); if (i) { i.focus(); i.setSelectionRange(q.length, q.length); const filterList = () => { q = i.value; const list = MODELS[tab] || [], hit = q ? list.filter((m) => (m.name + m.id + note(m)).toLowerCase().includes(q.toLowerCase())) : list; const el = $('#mlist'); if (el) el.innerHTML = hit.map((m) => item(tab, m)).join('') || '<p>无结果</p>'; }; i.oninput = (e) => { if (!e.isComposing) filterList(); }; i.oncompositionend = filterList; }
  };
  show(); for (const p of P) if (!MODELS[p] && S.info[p]?.login) loadModels(p).then(() => { if (!$('#pop').hidden && $('#pop .mm')) show(true); });
}
async function handoff() { S.hand = null; const id = S.id; if (S.d && !S.edit && S.d.msgs.length && S.pick.provider !== S.d.conv.area) { const p = S.pick.provider, r = await api(`/api/handoff?id=${encodeURIComponent(id)}&provider=${p}`); if (S.id !== id || S.pick.provider !== p) return; S.hand = r.none ? { native: true } : r; } if (S.page === 'chat') top(); notes(); }
function notes() {
  const N = $('#notes'); if (!N) return; cards(); let h = ''; const g = S.d?.conv.goal, k = S.hand, vf = S.vfail;
  if (S.d?.missing) h += `<div class="note wrap warn"><span>文件夹已移动：${esc(S.d.missing)}</span><button class="lk" data-n="dir">重新选择</button></div>`;
  if (S.inst && !HOST && !S.d && !localStorage.noinst) h += `<div class="note wrap">${IC.out}<span>安装 Fagio，获得完整窗口。</span><button class="lk" data-n="inst">安装</button><button class="lk" data-n="noinst">以后</button></div>`;
  if (S.late) h += `<div class="note wrap"><span>正在查看较早的消息</span><button class="lk" data-n="latest">回到最新</button></div>`;
  if (S.edit) h += `<div class="note wrap">${IC.pen}<span>将从这里重新开始，原版本会归档。文件改动不会撤回。</span><button class="lk" data-n="noedit">取消</button></div>`;
  if (S.vtip) h += `<div class="note wrap">${IC.mic}<span>听写由 Microsoft 在线提供。</span><button class="lk" data-n="vtipx">好</button></div>`;
  if (vf?.length) h += vf.map((x) => `<div class="note wrap warn">${IC.mic}<span>未能转写（${esc(x.err)}），录音已保留</span>${x.on ? '<i class="spin"></i>' : `<button class="lk" data-n="vretry" data-vid="${x.id}">重试</button>`}<button class="lk" data-n="vdrop" data-vid="${x.id}">丢弃</button></div>`).join('');
  if (g) h += `<div class="note">${IC.goal}<span title="${esc(g.text)}">${({ active: '目标', paused: '目标已暂停', complete: '目标已完成', blocked: '目标受阻', usageLimited: '额度已用完', budgetLimited: '已达上限' })[g.status] || '目标'}：${esc(g.text)}</span>${g.status === 'complete' || S.d.conv.area !== 'codex' ? '' : `<button class="lk" data-n="${g.status === 'active' ? 'pause' : 'resume'}">${g.status === 'active' ? '暂停' : '继续'}</button>`}<button class="lk" data-n="clear">清除</button></div>`;
  if (k) h += `<div class="note wrap"><i class="dot ${S.pick.provider}"></i><span>${k.native ? `${LABEL[S.pick.provider]} 记得之前的内容` : k.stats.edited ? '使用你的版本' : `${LABEL[S.pick.provider]} 将接着聊 · 带上 ${k.stats.verbatim + (k.stats.mine || 0)} 条${k.stats.dropped ? `，略去较早的 ${k.stats.dropped} 条` : ''}`}</span>${k.text ? '<button class="lk" data-n="edit">查看</button>' : ''}</div>`;
  N.innerHTML = h; N.onclick = safe(async (e) => {
    const n = e.target.dataset.n, id = S.id; if (!n) return;
    if (n === 'noinst') { localStorage.noinst = 1; return notes(); } if (n === 'inst') { const p = S.inst; S.inst = null; notes(); await p.prompt(); if ((await p.userChoice).outcome !== 'accepted') { S.inst = p; } return notes(); }
    if (n === 'latest') return open(S.id);
    if (n === 'noedit') return endEdit(); if (n === 'vtipx') { S.vtip = false; return notes(); }
    if (n === 'vdrop') { const vid = +e.target.dataset.vid; S.vfail = (S.vfail || []).filter((x) => x.id !== vid); vdb('del', vid); return notes(); } if (n === 'vretry') { const vid = +e.target.dataset.vid, x = (S.vfail || []).find((o) => o.id === vid); if (!x || x.on) return; return sendVoice(x); }
    if (n === 'dir') { toast('请在弹出的窗口中选择'); const r = await api('/api/pick', {}); if (!r.path) return; await api('/api/relocate', { conv: id, dir: r.path }); toast('已更新'); if (S.id === id) await open(id); return refresh(0); }
    if (n === 'edit') return dialog(`<h3>带给 ${LABEL[S.pick.provider]} 的内容</h3><textarea id="ho">${esc(k.text)}</textarea><div class="row"><button class="btn pri" value="ok">存储</button><button class="btn" value="copy">复制</button><button class="btn" value="">关闭</button></div>`, async (v) => { const t = $('#ho').value; if (v === 'copy') { await navigator.clipboard.writeText(t); toast('已复制'); return false; } if (v && S.id === id && S.hand === k) { if (t !== k.text) S.hand = { text: t, edited: true, stats: { ...k.stats, edited: true } }; notes(); } });
    await api('/api/goal', { conv: id, goal: n === 'clear' ? null : { status: n === 'pause' ? 'paused' : 'active' } });
  });
}
function pics() { const B = $('#pics'); if (!B) return; B.hidden = !S.pics.length; B.innerHTML = S.pics.map((n, i) => `<div><img src="/up/${esc(n)}" alt="待发送的图片"><button data-i="${i}" title="去掉">×</button></div>`).join(''); B.onclick = (e) => { if (e.target.dataset.i) { S.pics.splice(+e.target.dataset.i, 1); pics(); ctl(); } }; }
const addPics = safe(async (fs) => { const key = dkey(), ed = S.edit?.seq, ok = () => dkey() === key && S.edit?.seq === ed && S.page === 'chat'; for (const f of fs) { if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) { toast('仅支持图片'); continue; } const r = await fetch('/api/upload', { method: 'POST', headers: { 'content-type': f.type, 'x-switchboard': '1' }, body: f }), j = await r.json(); if (!r.ok) throw new Error(j.error); if (!ok()) return toast('图片未添加'); S.pics.push(j.name); if (!ed) saveDraft(key, $('#in').value, S.pics); pics(); ctl(); } });
let sending = false;
const send = safe(async () => {
  if (R) await endVoice(R, true); closeQ('add');        // 正说着就按发送：收完最后半句直接发
  const i = $('#in'), typed = i.value.trim(), ms = marks(), text = [...ms.map((m) => quote(m.text, m.say).trimEnd()), typed].filter(Boolean).join('\n\n'), k = S.pick; if (text.includes(HOLE)) return toast('正在听写…'); if ((!text && !S.pics.length) || sending) return; const inf = S.info[k.provider];
  if (!inf?.installed || !inf.login) { toast(`${LABEL[k.provider]} 还没${inf?.installed ? '登录' : '安装'}，请前往设置`); return; }
  const from = S.id, key = dkey(), edit = S.edit?.seq, here = () => S.id === from && dkey() === key && S.page === 'chat', goal = S.goal, hand = S.hand, shots = [...S.pics]; sending = true; $('.go[data-c="send"]')?.setAttribute('disabled', '');
  try {
    const r = await api('/api/send', { conv: from, ...(from ? {} : { fresh: S.new }), provider: k.provider, model: k.model === 'default' ? '' : k.model, effort: effOf(k), perm: k.perm, text: text || '看一下图片', images: shots, goal, ...(edit ? { edit } : {}), ...(hand?.edited && !edit ? { handoff: hand.text } : {}) });
    // 走到这里，这句话已经存好了，才清空输入框
    saveDraft(edit ? ekey(edit, key) : key, '', []); if (ms.length) setMarks(from, marks(from).filter((m) => !ms.some((o) => o.n === m.n))); if (slot.key === key) slot.key = r.conv; localStorage.recent = JSON.stringify([{ p: k.provider, m: k.model }, ...stored('recent', []).filter((x) => x.p !== k.provider || x.m !== k.model)].slice(0, 6));
    S.cfg.defaults = { ...S.cfg.defaults, provider: k.provider, models: { ...S.cfg.defaults.models, [k.provider]: k.model }, efforts: { ...S.cfg.defaults.efforts, [k.provider]: k.effort } }; safe(api)('/api/config', { defaults: S.cfg.defaults });
    refresh(); if (!here()) return;
    const i2 = $('#in'), rest = i2.value.trim() === typed ? '' : i2.value; i2.value = ''; S.pics = S.pics.filter((x) => !shots.includes(x)); S.edit = null; S.hand = null; S.goal = false; stick = true;
    if (r.conv !== from || edit || S.late) { if (rest && !edit) saveDraft(r.conv, rest); await open(r.conv, 0, { skipKeep: !!edit }); S.pick = { ...k }; } else saveDraft(key, rest, S.pics); dock(); bottom(true); $('#in')?.focus();
  } finally { sending = false; if (here()) ctl(); }
});

/* ── 语音：录成 16k 单声道 WAV，连同上文和词表交给模型转写整理；失败保留音频可重试 ── */
let R = null, Q = null; const tin = (q) => $(q ? '#qi' : '#in'), tgh = (q) => $(q ? '#qg' : '#ghost'), setV = (q, v) => { if (q) { q.voice = v; if (Q === q) qctl(); } else { S.voice = v; ctl(); } };
/** 录音先存进浏览器自己的仓库，转写成功才删。刷新、关页面、断网都还能重试。 */
const vdb = (op, v) => new Promise((ok) => { let q; try { q = indexedDB.open('switchboard', 1); } catch { return ok(null); } q.onupgradeneeded = () => q.result.createObjectStore('voice', { keyPath: 'id' }); q.onerror = () => ok(null); q.onsuccess = () => { const d = q.result, t = d.transaction('voice', 'readwrite'), o = t.objectStore('voice'), r = op === 'put' ? o.put(v) : op === 'del' ? o.delete(v) : o.getAll(); t.oncomplete = () => { d.close(); ok(r.result); }; t.onerror = t.onabort = () => { d.close(); ok(null); }; }; });
/** 转写和录音是两件事，各记各的状态：重试旧录音时，正在录的这段不受影响。 */
async function sendVoice(x) {
  const { w, sl, conv, project, cwd, ed } = x; x.on = true; S.hear = (S.hear || 0) + 1; ctl(); notes(); const rec = () => ({ id: x.id, w, key: sl.key, conv, project, cwd, ed });
  try {
    await vdb('put', rec());
    const r = await fetch(`/api/voice?conv=${encodeURIComponent(conv || '')}&project=${encodeURIComponent(project)}&cwd=${encodeURIComponent(cwd)}`, { method: 'POST', headers: { 'x-switchboard': '1' }, body: w }).catch(() => { throw new Error('后台没有回应'); }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || '转写失败'); if (!j.text) throw new Error('没听到说话声');
    const i = $('#in'), key = sl.key, here = i && dkey() === key && S.page === 'chat' && S.edit?.seq === ed;
    if (here) { const a = i.selectionEnd, b = i.value; i.value = b.slice(0, a) + (a && !/\s$/.test(b.slice(0, a)) ? '\n' : '') + j.text + b.slice(a); i.focus(); i.selectionStart = i.selectionEnd = i.value.length - (b.length - a); i.oninput(); }
    else if (ed) { const k = ekey(ed, key), d = draftOf(k); saveDraft(k, [d.t, j.text].filter(Boolean).join('\n'), d.p); toast('已加入正在编辑的消息'); }
    else { giveBack(key, j.text); toast('已加入原对话'); }
    vdb('del', x.id); S.vfail = (S.vfail || []).filter((o) => o.id !== x.id);
  } catch (e) { x.err = e.message; const l = S.vfail ||= []; if (!l.includes(x)) l.push(x); vdb('put', rec()); throw e; }
  finally { x.on = false; S.hear--; ctl(); notes(); }
}
/** 上次没转写成的录音，打开页面时找回来。 */
const loadVoice = async () => { const l = await vdb('all') || []; if (l.length) { S.vfail = l.map((x) => ({ ...x, sl: { key: x.key }, err: '上次没有转写完' })); notes(); } };
/* 边说边出字：Edge 自带的在线识别负责马上出字（快，但会听错）；它断线没出字的那一段，才请 GPT 听录音补上。 */
/** 外壳里没有自带识别：声音经本机后台转给隐身 Edge 去认，用法和浏览器自带的一样。 */
const EAR = new Map(); let earNo = 0; const post = (u, b) => fetch(u, { method: 'POST', headers: { 'x-switchboard': '1', ...(b instanceof ArrayBuffer ? {} : { 'content-type': 'application/json' }) }, body: b instanceof ArrayBuffer ? b : JSON.stringify(b) });
class FarEar {
  start(track) { this.id = `${Date.now()}-${++earNo}`; EAR.set(this.id, this); this.q = post('/api/ear', { op: 'start', id: this.id, lang: this.lang, clear: track !== FarEar.last }).then((r) => { if (!r.ok) throw 0; }).catch(() => { this.onerror?.({ error: 'network' }); this.end(); }); FarEar.last = track; this.t = setTimeout(() => { if (!this.heard) { this.onerror?.({ error: 'network' }); this.end(); } }, 12000); }
  end() { if (!EAR.delete(this.id)) return; clearTimeout(this.t); this.onend?.(); }
  stop() { post('/api/ear', { op: 'stop', id: this.id }).catch(() => {}); } abort() { EAR.delete(this.id); clearTimeout(this.t); post('/api/ear', { op: 'abort', id: this.id }).catch(() => {}); }
  static on(e) { const r = EAR.get(e.id); if (!r) return; r.heard = true; if (e.k === 'result') r.onresult?.({ results: e.r.map(([t, f]) => ({ 0: { transcript: t }, isFinal: f })) }); else if (e.k === 'error') r.onerror?.({ error: e.error }); else if (e.k === 'end') r.end(); }
  static feed(f) { const v = new Int16Array(f.length); for (let i = 0; i < f.length; i++) v[i] = Math.max(-1, Math.min(1, f[i])) * 32767; (FarEar.buf ||= []).push(v); if (FarEar.busy) return; FarEar.busy = true; (async () => { while (FarEar.buf.length) { const l = FarEar.buf; FarEar.buf = []; const a = new Int16Array(l.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of l) { a.set(x, p); p += x.length; } await post('/api/ear/pcm', a.buffer).catch(() => {}); } FarEar.busy = false; })(); }
}
// 半秒就能开，所以手移到麦克风上再准备，平时不占内存
if (HOST) document.addEventListener('mouseover', (e) => { if (e.target.closest?.('[data-c=mic],[data-q=mic]') && !(FarEar.ready > Date.now())) { FarEar.ready = Date.now() + 60e3; post('/api/ear', { op: 'warm' }).catch(() => {}); } });
const SRec = HOST ? FarEar : window.SpeechRecognition || window.webkitSpeechRecognition, MAXREC = 10 * 60, HOLE = '〔听写中〕';
const glue = (a, b) => a && b && /[\w)]$/.test(a) && /^[\w(]/.test(b) ? a + ' ' + b : a + b, segText = (x, s) => s.out ?? (x.fix(s.live) || (x.live ? '' : HOLE));
const sure = (x) => glue(x.segs.map((s) => segText(x, s)).reduce(glue, ''), x.fix(x.done.slice(x.mark)));
function showLive(x) {
  const i = tin(x.q), g = tgh(x.q); if (!i || !g || R !== x) return; const a = sure(x), all = x.now ? glue(a, x.fix(x.now)) : a, head = glue(x.pre, a), full = glue(x.pre, all);
  i.value = full + x.post; g.innerHTML = esc(head) + `<i>${esc(full.slice(head.length)) || (all || x.pre ? '' : '请说…')}</i>` + esc(x.post) + '\u200b'; g.hidden = false; i.classList.add('dict'); x.size?.(); if (!x.post) i.scrollTop = g.scrollTop = i.scrollHeight;
}
function listen(x) {
  if (R !== x || x.ending || !x.live) return; const r = x.rec = new SRec(); r.lang = localStorage.vlang || 'zh-CN'; r.continuous = true; r.interimResults = true; const base = x.done, born = Date.now();
  r.onresult = (e) => { if (x.rec !== r) return; let a = base, b = ''; for (const k of e.results) { const t = k[0].transcript; if (k.isFinal) a = glue(a, t); else b += t; } x.fail = 0; x.done = a; x.now = b && glue(a, b).slice(a.length); if (!b && !x.ending) cutSeg(x); showLive(x); if (!b && !x.ed && !x.q && R === x) saveDraft(x.sl.key, $('#in')?.value || '');
    // 一次连接大约 45 秒就会被服务断开，断在半句会漏字。所以趁一句刚说完，主动换个新连接
    if (!b && Date.now() - born > 20e3 && R === x && !x.ending) { x.rec = null; r.abort(); listen(x); } };
  r.onerror = (e) => { if (x.ending || x.rec !== r || ['no-speech', 'aborted'].includes(e.error)) return; if (++x.fail < 3 && e.error === 'network') return; x.live = false; toast('仍在录音，稍后补全文字'); };
  r.onend = () => { if (x.rec !== r) return; x.over?.(); if (x.ending || R !== x) return; x.done = x.done + x.now; x.now = ''; setTimeout(() => listen(x), x.fail ? 700 : 0); };
  try { r.start(x.track); } catch { x.live = false; }
}
/** 够长了就在最安静的地方切一段，先记着。 */
function cutSeg(x, last) {
  const n = x.pcm.length, live = x.done.slice(x.mark); if (!last && (n - x.cut < 80 || x.live && !live.trim())) return; let c = n;
  if (!last) { let best = 9; for (let k = Math.max(x.cut + 40, n - 14); k < n - 1; k++) { const e = x.en[k] + x.en[k + 1]; if (e <= best) { best = e; c = k + 1; } } }
  const s = { a: x.cut, b: c, live, prev: (x.pre + x.segs.map((o) => segText(x, o)).join('')).slice(-500) }; x.cut = c; x.mark = x.done.length; if (s.b - s.a < 5 || !live.trim() && Math.max(...x.en.slice(s.a, s.b)) < 0.006) { if (live) { s.out = x.fix(live); x.segs.push(s); } return; } x.segs.push(s); return s;
}
const segWav = (x, s) => { const f = new Float32Array((s.b - s.a) * 1600); for (let k = s.a; k < s.b; k++) f.set(x.pcm[k], (k - s.a) * 1600); return wav(f); };
async function refine(x, s) {
  s.on = true; s.w = segWav(x, s);
  try {
    const r = await fetch(`/api/voice?seg=1&conv=${encodeURIComponent(x.conv || '')}&project=${encodeURIComponent(x.project)}&cwd=${encodeURIComponent(x.cwd)}`, { method: 'POST', headers: { 'x-switchboard': '1', 'x-prev': encodeURIComponent(s.prev) }, body: s.w }).catch(() => { throw new Error(GONE); }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || '没能改准');
    s.on = false; if (x.drop) return; const out = j.text || (s.live ? null : ''); if (out == null) return; s.out = out; if (R === x) showLive(x); else settle(x, s, out);
  } catch (e) { s.err = e.message; if (!s.live && !x.drop) { const v = { id: Date.now() + Math.random(), w: s.w, sl: x.sl, ed: x.ed, conv: x.conv, project: x.project, cwd: x.cwd, err: e.message }; (S.vfail ||= []).push(v); vdb('put', { id: v.id, w: v.w, key: x.sl.key, conv: x.conv, project: x.project, cwd: x.cwd, ed: x.ed }); s.out = ''; if (R === x) showLive(x); else settle(x, s, ''); } }
  finally { s.on = false; }
}
/** 已经停下来了：把输入框里这一段换成改准的字。你改过或发走了就不动。 */
function settle(x, s, out) {
  if (s.shown == null || s.shown === out) return; if (x.q?.kept) { const l = marks(x.q.id), m = l.find((o) => o.n === x.q.kept); if (m?.say.includes(s.shown)) { m.say = m.say.replace(s.shown, () => out).trim(); setMarks(x.q.id, l); s.shown = out; return; } } const q = x.q && Q === x.q ? Q : null, i = tin(q), here = q || i && dkey() === x.sl.key && S.page === 'chat' && S.edit?.seq === x.ed;
  if (here) { const at = i.value.indexOf(s.shown); if (at < 0) return; const p = i.selectionStart, end = at + s.shown.length; i.setRangeText(out, at, end, 'preserve'); if (p >= end) i.selectionStart = i.selectionEnd = p + out.length - s.shown.length; i.oninput(); }
  else if (!x.ed) { const d = draftOf(x.sl.key); if (!d.t.includes(s.shown)) return; saveDraft(x.sl.key, d.t.replace(s.shown, () => out), d.p); }
  s.shown = out;
}
/** 收尾。立刻把已经听到的字留在输入框里，不等任何模型。平时只用 Edge；它断线没出字的那段才请 GPT 补上。 */
function closeVoice(x = R, drop, sent) {
  if (!x || R !== x) return; const i = x.q && Q !== x.q ? null : tin(x.q); x.done += x.now; x.now = ''; x.drop = drop; x.rec?.abort(); const s = !drop && cutSeg(x, true); if (s && !(sent && s.live) && !s.live.trim()) refine(x, s); const text = drop ? '' : sure(x); for (const o of x.segs) o.shown = segText(x, o);
  R = null; if (x.q) x.q.voice = null; else S.voice = null; clearInterval(x.tick); clearTimeout(x.max); x.st.getTracks().forEach((t) => t.stop()); x.ac.close(); const long = (Date.now() - x.at) / 1000;
  if (i) { i.readOnly = false; i.classList.remove('dict'); tgh(x.q).hidden = true; const v = text ? glue(x.pre, text) : x.pre; i.value = v + x.post; i.selectionStart = i.selectionEnd = v.length; i.focus(); if (!S.edit && !x.q) saveDraft(x.sl.key, i.value, S.pics); i.oninput(); }
  if (drop) { if (long > 3) toast('这段没有保留'); } else if (!text && long > 0.8) toast(`没听到说话声。现在用的麦克风是“${x.dev}”，不对的话录音时点它的名字换一个`);
  if (x.q) { if (Q === x.q) qctl(); } else ctl(); notes();
}
/** 说完了：等识别把最后半句和标点吐完，最多等 1.2 秒。 */
async function endVoice(x = R, sent) { if (!x) return; if (!x.ending) { x.ending = new Promise((ok) => { x.over = ok; setTimeout(ok, 1200); }); try { if (x.live) x.rec.stop(); else x.over(); } catch { x.over(); } } await x.ending; closeVoice(x, false, sent); }
const micName = (l) => (l || '默认麦克风').replace(/^(默认|Default|通讯|Communications)\s*-\s*/i, '').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '');
async function micMenu(b) {
  const l = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && !['default', 'communications'].includes(d.deviceId)), odd = (d) => /CABLE|Virtual|Steam|Stereo Mix|立体声混音/i.test(d.label), cur = localStorage.micId || '';
  pop(b, `<div class="g">麦克风</div><button class="i" data-v=""><span>系统默认</span>${cur ? '' : IC.check}</button>${l.sort((a, c) => odd(a) - odd(c)).map((d) => `<button class="i" data-v="${esc(d.deviceId)}"><span>${esc(micName(d.label))}${odd(d) ? '<small>虚拟设备</small>' : /hands-free|耳机|headset|bluetooth|WH-/i.test(d.label) ? '<small>蓝牙，准确度略低</small>' : ''}</span>${cur === d.deviceId ? IC.check : ''}</button>`).join('')}`, safe(async (d) => { localStorage.micId = d.v; if (R) { const q = R.q; closeVoice(R); await mic(false, q); } }));
}
const mic = safe(async (cancel, q) => {
  if (S.voice === 'start' || Q?.voice === 'start') return; if (R) { if (cancel === true) return closeVoice(R, true); const same = R.q === q; await endVoice(R); if (same) return; } if (S.hear && !q) return;
  if (RD?.on) readGo('pause');        // 一边念一边听写，会把念的也听进去
  if (!localStorage.voiceOk3) { localStorage.voiceOk3 = 1; S.vtip = true; notes(); }
  setV(q, 'start'); const who = S.id, id = localStorage.micId, want = { echoCancellation: false, noiseSuppression: false, autoGainControl: true }, ask = (o) => navigator.mediaDevices.getUserMedia({ audio: o }); let st, ac, node;
  try {
    st = await (id ? ask({ ...want, deviceId: { exact: id } }).catch(() => { localStorage.micId = ''; return ask(want); }) : ask(want)).catch(() => { throw new Error('无法使用麦克风，请检查权限'); });
    // 识别服务只认 16k 单声道，直接把麦克风交给它会听成乱码
    ac = new AudioContext({ sampleRate: 16000 }); await ac.audioWorklet.addModule('/pcm.js'); node = new AudioWorkletNode(ac, 'pcm', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  } catch (e) { st?.getTracks().forEach((t) => t.stop()); ac?.close(); setV(q, null); throw e; }
  const i = tin(q); if (S.id !== who || S.page !== 'chat' || !i || q && Q !== q) { st.getTracks().forEach((t) => t.stop()); ac.close(); setV(q, null); return; }
  const src = ac.createMediaStreamSource(st), out = new MediaStreamAudioDestinationNode(ac, { channelCount: 1 }), project = S.d?.conv.project || S.new?.project || '', cwd = S.d?.conv.cwd || S.new?.cwd || '', p = i.selectionEnd ?? i.value.length;
  const x = R = { q, st, ac, track: out.stream.getAudioTracks()[0], dev: micName(st.getAudioTracks()[0].label), pre: i.value.slice(0, p), post: i.value.slice(p), done: '', now: '', mark: 0, segs: [], pcm: [], en: [], cut: 0, fail: 0, live: !!SRec, at: Date.now(), lv: [], conv: S.id, sl: slot, ed: S.edit?.seq, project, cwd, size: i._size };
  x.fix = fixer([project], namesFrom((S.d?.msgs || []).filter((m) => m.role === 'user' || m.role === 'assistant').slice(-40).map((m) => m.text)));
  node.port.onmessage = (e) => {
    if (R !== x) return; if (HOST && x.live) FarEar.feed(e.data); let q = 0; for (const v of e.data) q += v * v; q = Math.sqrt(q / e.data.length); x.pcm.push(e.data); x.en.push(q); const n = x.en.length;
    if (!x.live && n - x.cut > 90 && x.en.slice(-5).every((v) => v < 0.012) ) cutSeg(x);
    for (const s of x.segs) if (s.w === undefined && s.out === undefined && !s.live.trim()) { s.w = null; refine(x, s); }
    if (n === 35 && Math.max(...x.en) < 0.004) toast(`“${x.dev}”几乎没有声音，点下面它的名字换一个麦克风`);
  };
  src.connect(node); src.connect(out); i.readOnly = true; i.focus(); setV(q, 'rec'); showLive(x); listen(x);
  x.max = setTimeout(() => { if (R === x) { endVoice(x); toast('已达 10 分钟上限'); } }, MAXREC * 1e3); x.tick = setInterval(() => { x.lv.push(Math.min(1, (x.en.at(-1) || 0) * 7)); if (x.lv.length > 400) x.lv.splice(0, 200); wave(x); }, 60);
});
/** 音量波浪：新的在右边，往左流。 */
function wave(x) {
  const c = $(x.q ? '#qwv' : '#wv'), t = $(x.q ? '#qrt' : '#rt'), sec = Math.floor((Date.now() - x.at) / 1000); if (t) { t.textContent = sec >= MAXREC - 30 ? `还剩 ${Math.max(0, MAXREC - sec)} 秒` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; } if (!c) return;
  const w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio || 1; if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = getComputedStyle(c).color; const n = Math.floor(w / 5);
  for (let k = 0; k < n; k++) { const v = x.lv[x.lv.length - n + k] ?? 0, b = Math.max(2, Math.sqrt(v) * h); g.globalAlpha = 0.35 + 0.65 * k / n; g.beginPath(); g.roundRect(k * 5, (h - b) / 2, 2.6, b, 1.3); g.fill(); }
}
function wav(f) { const b = new ArrayBuffer(44 + f.length * 2), v = new DataView(b), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); v.setUint32(4, 36 + f.length * 2, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, f.length * 2, true); for (let i = 0; i < f.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, f[i])) * 32767, true); return b; }

/* ── 选中一段写评论，攒在底下输入框里，一起发 ── */
const HL = window.Highlight && CSS.highlights, qa = $('#qa'), spots = new Map(); let down = false;
/** 每个对话攒着的评论 [{ n, text, say }]，关掉再开也在。改旧消息时不带。 */
function marks(id = S.id) { return id && !(S.edit && id === S.id) ? stored('marks', {})[id] || [] : []; }
function setMarks(id, l) { const all = stored('marks', {}); if (l.length) all[id] = l; else delete all[id]; localStorage.marks = JSON.stringify(all); if (id === S.id && S.page === 'chat') { cards(); $('#in')?._size?.(); } }
function cards() {
  const C = $('#cm'); if (!C) return; const l = marks(); C.hidden = !l.length; C.innerHTML = l.map((m) => `<div data-n="${m.n}"><button class="b" title="修改"><q>${esc(m.text)}</q>${m.say ? `<span>${esc(m.say)}</span>` : ''}</button><button class="ic" data-rm="1" title="去掉">${IC.x}</button></div>`).join('');
  for (const n of spots.keys()) if (!l.some((m) => m.n === n)) spots.delete(n); if (spots.size) HL?.set('noted', new Highlight(...spots.values())); else HL?.delete('noted');
  C.onclick = (e) => { const d = e.target.closest('[data-n]'), m = d && marks().find((o) => o.n === +d.dataset.n); if (!m) return; if (e.target.closest('[data-rm]')) { if (Q?.n === m.n) closeQ(); return setMarks(S.id, marks().filter((o) => o.n !== m.n)); } closeQ('add'); openQ({ id: S.id, text: m.text, say: m.say, n: m.n }, d.isConnected ? d : $(`#cm [data-n="${m.n}"]`)); };
}
function pickSel() {
  const s = getSelection(); if (S.page !== 'chat' || !S.d || S.edit || !s.rangeCount || s.isCollapsed) return null; const g = s.getRangeAt(0), el = (n) => n.nodeType === 1 ? n : n.parentElement;
  if (D.contains(g.commonAncestorContainer) && wcur()?.k === 'doc' && !el(g.startContainer).closest('.gut')) { const raw = s.toString().replace(/\n{3,}/g, '\n\n').trim(); return raw ? { id: S.id, raw, text: `${wcur().title}：\n${raw}`, range: g.cloneRange(), box: D } : null; }
  if (!V.contains(g.commonAncestorContainer) || !el(g.startContainer).closest('.a, .u > div:not(.ma)')) return null; const text = s.toString().replace(/\n{3,}/g, '\n\n').trim(); return text ? { id: S.id, text, range: g.cloneRange() } : null;
}
V.addEventListener('pointerdown', (e) => {
  if (e.button === 2 && Q?.range && [...Q.range.getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) { const g = Q.range; closeQ('add'); const s = getSelection(); s.removeAllRanges(); s.addRange(g); return; }
  down = e.button === 0;
}); D.addEventListener('pointerdown', (e) => { down = e.button === 0; });
addEventListener('pointerup', () => { if (!down) return; down = false; setTimeout(() => { const p = pickSel(); if (!p) return; closeQ('add'); openQ(p); }); }); addEventListener('pointercancel', () => { down = false; });
/** 选中就出来的小输入框：打字或说话，发送就攒到底下。at：改已有的那条时，贴着它出现。 */
function openQ(p, at) {
  Q = { ...p, voice: null }; qa.innerHTML = `<div class="ed"><div id="qg" class="ghost" hidden></div><textarea id="qi" rows="1" writingsuggestions="false" placeholder="评论…"></textarea></div><div class="ctl" id="qc"></div>`; qa.hidden = false; if (p.range) HL?.set('ask', new Highlight(p.range));
  const i = $('#qi'), v = (p.box || V).getBoundingClientRect(), l = at ? [at.getBoundingClientRect()] : [...p.range.getClientRects()].filter((r) => r.width > 1), a = l[0] || v, b = l.at(-1) || v, up = !!at || b.bottom + 120 > v.bottom && a.top - v.top > 70;
  qa.style.left = Math.max(v.left + 12, Math.min(a.left - 8, innerWidth - qa.offsetWidth - 14)) + 'px'; qa.style.top = up ? '' : Math.max(v.top + 8, Math.min(b.bottom + 8, v.bottom - 60)) + 'px'; qa.style.bottom = up ? Math.max(12, innerHeight - a.top + 8) + 'px' : '';
  i._size = () => { i.style.height = 'auto'; i.style.height = i.scrollHeight + 'px'; }; i.oninput = i._size; i.onscroll = () => { $('#qg').scrollTop = i.scrollTop; };
  i.onkeydown = (e) => {
    if (R?.q && !e.ctrlKey && !e.metaKey && (e.key.length === 1 || ['Backspace', 'Delete', 'Process'].includes(e.key))) closeVoice(R); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); addMark(); }
    // 只是想复制刚选的那段，也照样能复制
    if (e.ctrlKey && e.key.toLowerCase() === 'c' && i.selectionStart === i.selectionEnd) { e.preventDefault(); navigator.clipboard.writeText(p.raw || p.text).then(() => toast('已复制')); }
  };
  i.value = p.say || (S.qkeep?.id === p.id && S.qkeep.text === p.text ? S.qkeep.say : ''); S.qkeep = null; qctl(); i.focus({ preventScroll: true }); i.selectionStart = i.selectionEnd = i.value.length;
}
function qctl() {
  const C = $('#qc'); if (!C || !Q) return; const rec = Q.voice === 'rec';
  C.innerHTML = `${rec ? '<canvas id="qwv" class="wv"></canvas><time id="qrt" class="rt">0:00</time>' : ''}${Q.voice === 'start' ? '<span class="ic"><i class="spin"></i></span>' : `<button class="ic${rec ? ' on' : ''}" data-q="mic" title="${rec ? '说完了 (Esc)' : '听写 (Ctrl+M)'}">${rec ? IC.check : IC.mic}</button>`}<button class="go" data-q="add" title="加到输入框 (Enter)">${IC.up}</button>`; qa.classList.toggle('rec', rec); $('#qi')._size?.();
}
/** 关小框。add：写了字就攒下来；不带参数是自己按 Esc 关的，先记着，再选同一段还在。 */
function closeQ(how) {
  if (!Q) return; const q = Q; if (R?.q === q) closeVoice(R); const say = $('#qi')?.value.trim() || ''; Q = null; qa.hidden = true; qa.innerHTML = ''; HL?.delete('ask');
  if (how === 'add' && say && say !== q.say || how === 'must') { const l = stored('marks', {})[q.id] || [], m = l.find((o) => o.n === q.n); q.kept = m ? m.n : Date.now() + Math.random(); if (m) m.say = say; else { l.push({ n: q.kept, text: q.text, say }); if (q.range) spots.set(q.kept, q.range); } setMarks(q.id, l); }
  else if (!how && say && !q.n) S.qkeep = { id: q.id, text: q.text, say };
}
async function addMark() { const q = Q; if (!q) return; if (R?.q === q) await endVoice(R, true); if (Q !== q) return; closeQ('must'); $('#in')?.focus({ preventScroll: true }); }
qa.onclick = (e) => { const c = e.target.closest('[data-q]')?.dataset.q; if (c === 'add') addMark(); else if (c === 'mic') mic(false, Q); else if (Q && !Q.voice) $('#qi').focus(); };
addEventListener('mousedown', (e) => { if (!Q || Q.voice || qa.contains(e.target) || e.target.closest('#cm') || e.button === 2) return; if (Q.n) closeQ('add'); else if (!$('#qi').value.trim()) closeQ(); });

/* ── 用量 ── */
const nw = (r) => r.input + r.cwrite + r.output, val = (r) => S.metric === 'new' ? nw(r) : nw(r) + r.cached;
let usageNo = 0;
async function usage() {
  const no = ++usageNo, mine = () => no === usageNo && S.page === 'usage'; if (!$('.page.us')) V.innerHTML = '<div class="page us"><h2>用量</h2><p class="lead">正在统计…</p></div>'; const y = V.scrollTop;
  const u = await api('/api/usage?days=' + S.days); if (!mine()) return;
  const sum = (f) => u.days.filter(f).reduce((s, r) => s + val(r), 0), seg = (k, o) => `<span class="sg">${o.map(([v, n]) => `<button data-g="${k}" data-v="${v}" class="${String(S[k]) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</span>`;
  const by = {}; for (const r of u.projects) { const x = by[r.project] ||= { n: r.project, t: 0 }; x.t += val(r); x[r.provider] = (x[r.provider] || 0) + val(r); }
  V.innerHTML = `<div class="page us"><h2>用量</h2>
  <h3>额度</h3><div id="lims">${S.lim ? limits(S.lim) : '<p class="lead"><i class="spin" style="display:inline-block"></i> 正在查询…</p>'}</div>
  <h3>${S.days > 90 || !S.days ? '每月' : '每天'} token</h3><div class="flt">${seg('days', [[7, '7 天'], [30, '30 天'], [90, '90 天'], [0, '全部']])}${seg('metric', [['new', '不含缓存'], ['all', '含缓存']])}</div>
  <div class="tiles"><div><small>合计</small><strong>${fmt(sum(() => true))}</strong></div>${ORDER.map((p) => `<div><small>${dot(p)}${LABEL[p]}</small><strong>${fmt(sum((r) => r.provider === p))}</strong></div>`).join('')}</div>
  <div class="lg">${ORDER.map((p) => `<span><i class="sw" style="background:var(--${p})"></i>${LABEL[p]}</span>`).join('')}</div><div id="ch"></div>
  <h3>按模型</h3><div class="tw"><table><tr><th>模型</th><th>次数</th><th>新输入</th><th>缓存读取</th><th>输出</th></tr>${u.models.filter((r) => nw(r)).map((r) => `<tr><td>${dot(r.provider)}${esc(nice(r.model))}</td><td>${r.calls.toLocaleString()}</td><td>${fmt(r.input + r.cwrite)}</td><td>${fmt(r.cached)}</td><td>${fmt(r.output)}</td></tr>`).join('')}</table></div>
  <h3>按项目</h3><div class="tw"><table><tr><th>项目</th>${ORDER.map((p) => `<th>${LABEL[p]}</th>`).join('')}<th>合计</th></tr>${Object.values(by).sort((a, b) => b.t - a.t).slice(0, 15).map((r) => `<tr><td>${esc(pname(r.n))}</td>${ORDER.map((p) => `<td>${r[p] ? fmt(r[p]) : '–'}</td>`).join('')}<td>${fmt(r.t)}</td></tr>`).join('')}</table></div></div>`;
  const plot = () => { const C = $('#ch'); if (!C) return; C.innerHTML = chart(u.days, Math.max(300, C.clientWidth)); C.querySelectorAll('g[data-t]').forEach((g) => { g.onmousemove = (e) => { const T = $('#tip'); T.innerHTML = g.dataset.t; T.hidden = false; T.style.left = Math.min(innerWidth - T.offsetWidth - 10, e.clientX + 14) + 'px'; T.style.top = Math.max(6, e.clientY - T.offsetHeight - 10) + 'px'; }; g.onmouseleave = () => { $('#tip').hidden = true; }; }); };
  plot(); S.plot = plot; V.scrollTop = y;
  // 本机统计先出来，要联网问官方的额度随后补上
  if (!S.lim || Date.now() - S.limAt > 60e3) { const l = await api('/api/limits').catch(() => ({})); S.lim = l; S.limAt = Date.now(); if (mine()) $('#lims').innerHTML = limits(l); }
}
addEventListener('resize', () => { top(); if (S.page === 'usage') S.plot?.(); });
const when = (t) => { const d = new Date(t), n = new Date(), hm = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? `今天 ${hm}` : `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${hm}`; };
const soon = (t, f = when) => { const m = t.match(/^(\d{1,2})-(\d{1,2}) (\d{1,2}):(\d{2})/), n = new Date(); return m ? f(new Date(n.getFullYear() + (+m[1] < n.getMonth() + 1 - 6 ? 1 : 0), m[1] - 1, m[2], m[3], m[4])) : t; };
const limits = (lim) => P.map((p) => { const w = lim[p]?.windows; return w?.length ? w.map((x) => `<div class="lim"><span>${dot(p)}${LABEL[p]}${x.name ? ' ' + esc(x.name) : ''} · ${x.mins >= 10080 ? '每周' : x.mins / 60 + ' 小时'}</span><div class="bar"><i class="${x.pct > 90 ? 'max' : x.pct > 75 ? 'hi' : ''}" style="width:${Math.min(100, Number(x.pct) || 0)}%"></i></div><span>已用 ${Math.round(x.pct)}%${x.reset ? ` · ${when(x.reset)} 恢复` : x.resetText ? ` · ${esc(soon(x.resetText))} 恢复` : ''}</span></div>`).join('') : `<div class="lim"><span>${dot(p)}${LABEL[p]}</span><span class="none">${!S.info[p]?.login ? '未登录' : p === 'claude' ? '对话后更新' : '暂无'}</span></div>`; }).join('');
function chart(rows, W) {
  const mo = S.days > 90 || !S.days, B = new Map(), day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!mo) for (let i = S.days - 1; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); B.set(day(d), {}); }
  for (const r of rows) { if (!r.day) continue; const k = mo ? r.day.slice(0, 7) : r.day; if (!B.has(k)) { if (!mo) continue; B.set(k, {}); } const o = B.get(k); o[r.provider] = (o[r.provider] || 0) + val(r); }
  const K = [...B], H = 240, L = 62, bt = 24, ph = H - bt - 8, mx = Math.max(1, ...K.map(([, o]) => ALL.reduce((s, p) => s + (o[p] || 0), 0))), e = 10 ** Math.floor(Math.log10(mx)), st = [1, 2, 2.5, 5, 10].map((x) => x * e / 2).find((x) => mx / x <= 4) || e * 5, tp = Math.ceil(mx / st) * st, y = (v) => 8 + ph - v / tp * ph, w = (W - L) / K.length, bw = Math.min(24, w * .66);
  let h = ''; for (let v = 0; v <= tp + 1; v += st) h += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 9}" y="${y(v) + 4}" text-anchor="end">${v ? fmt(v) : 0}</text>`;
  const ev = Math.max(1, Math.ceil(K.length / ((W - L) / 58)));
  K.forEach(([k, o], i) => { const x = L + w * i + (w - bw) / 2, S2 = ORDER.filter((p) => o[p]); let a = 0, g = ''; S2.forEach((p, n) => { const y1 = y(a), y0 = y(a += o[p]), hh = Math.max(1, y1 - y0 - (n ? 2 : 0)), last = n === S2.length - 1, r = last ? Math.min(4, hh, bw / 2) : 0; const b = y1 - (n ? 2 : 0), t = b - hh; g += `<path fill="var(--${p})" d="M${x} ${b}V${t + r}q0 ${-r} ${r} ${-r}H${x + bw - r}q${r} 0 ${r} ${r}V${b}z"/>`; });
    const lab = mo ? k.slice(2).replace('-', '/') : k.slice(5).replace(/^0/, '').replace('-0', '/').replace('-', '/'), tip = `<div>${k}<b>${fmt(a)}</b></div>` + S2.map((p) => `<div>${dot(p)}${LABEL[p]}<b>${fmt(o[p])}</b></div>`).join('');
    h += `<g data-t="${esc(tip)}"><rect class="hit" x="${L + w * i}" y="8" width="${w}" height="${ph}"/>${g}</g>` + ((K.length - 1 - i) % ev === 0 ? `<text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle">${lab}</text>` : ''); });
  return `<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="token 用量柱状图，具体数字见下方表格">${h}</svg>`;
}

/* ── 设置 ── */
const connHtml = () => { const bin = (p) => S.info[p]?.bin || '', login = { claude: (b) => `& "${b}" auth login`, codex: (b) => `& "${b}" login`, agy: (b) => `& "${b}" login` }; return ALL.map((p) => { const i = S.info[p], sw = p === 'claude' ? `<input type="checkbox" data-on="${p}" aria-label="使用 ${LABEL[p]}" ${isOff(p) ? '' : 'checked'}>` : ''; if (isOff(p)) return `<div>${dot(p)}<div class="g">${LABEL[p]} <small>已停用，不会联网</small></div>${sw}</div>`; return `<div>${dot(p)}<div class="g">${LABEL[p]} <small>${!i ? '检查中…' : !i.installed ? '未安装' : i.login ? `${esc(i.version)}` : `在 PowerShell 中运行以登录：<br><code>${esc(login[p](bin(p)))}</code>`}</small></div>${i?.installed && !i.login ? `<button class="btn sm" data-g="cp" data-v="${esc(login[p](bin(p)))}">复制命令</button>` : ''}${sw}</div>`; }).join('') + '<div><div class="g"></div><button class="btn sm" data-g="detect">重新检查</button></div>'; };
function settings() {
  V._set = $('.page.st') ? V.scrollTop : 0;
  const c = S.cfg, th = localStorage.theme || 'auto';
  V.innerHTML = `<div class="page st"><h2>设置</h2><h3>账户</h3><div class="set" id="set-conn">${connHtml()}</div>
  <h3>朗读</h3><div class="set">${[['Zh', '中文', ZH], ['En', '英文', EN]].map(([k, n, l]) => `<div><div class="g">${n}声音</div><button class="btn sm" data-try="${k}">试听</button><select data-say="${k}">${l.map(([v, t, d]) => `<option value="${v}" ${readOpts()[k.toLowerCase()] === v ? 'selected' : ''}>${t}（${d}）</option>`).join('')}</select></div>`).join('')}</div>
  <h3>个性化</h3><div class="set"><div style="display:block"><div class="g">对所有对话的要求</div><textarea class="gl" id="r0" placeholder="用中文回答，先给结论。">${esc(c.rules?.['*'] || '')}</textarea></div></div>
  <h3>记忆</h3><div class="set">${[['claude', 'Claude', [[0, '默认'], [120000, '120K'], [200000, '200K'], [400000, '400K']]], ['codex', LABEL.codex, [[0, '默认'], [100000, '100K'], [150000, '150K'], [220000, '220K']]]].filter(([k]) => !isOff(k)).map(([k, n, o]) => `<div>${dot(k)}<div class="g">${n} 自动压缩</div><select data-ac="${k}">${o.map(([v, t]) => `<option value="${v}" ${c.autoCompact[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('')}<div><div class="g">切换模型时带上<small>越多越完整，用量也越高</small></div><select id="hot">${[[30000, '30K'], [60000, '60K'], [120000, '120K'], [180000, '180K'], [300000, '300K'], [400000, '400K']].map(([v, t]) => `<option value="${v}" ${c.handoffTokens === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
  <h3>工具</h3><div class="set">${[['browser', '浏览器', W.can ? '在窗口右侧打开，和你看同一页，会用到你在右侧的登录' : '在后台打开网页，不用你的登录'], ['chrome', '我的 Chrome', '仅 Claude，使用你已登录的网站'], ['desk', '操作电脑', '看屏幕、点击和打字。你在用电脑时会让开']].filter(([k]) => k !== 'chrome' || !isOff('claude')).map(([k, n, d]) => `<div><div class="g">${n}<small>${d}</small></div>${k === 'browser' && W.can ? '<button class="btn sm" id="wwipe">清除登录</button>' : ''}<input type="checkbox" data-tool="${k}" ${c.tools?.[k] ? 'checked' : ''}></div>`).join('')}${A.can ? '<div><div class="g">网页端（Gemini / ChatGPT）<small>独立保存登录状态，与右侧 AI 浏览器隔离</small></div><button class="btn sm" id="awipe">清除登录</button></div>' : ''}</div>
  <h3>通用</h3><div class="set"><div><div class="g">自动标题<small>由 Codex 根据开头生成</small></div><input type="checkbox" id="att" ${c.autoTitle !== false ? 'checked' : ''}></div>${P.map((p) => `<div><div class="g">${LABEL[p]} 权限</div><select data-dp="${p}">${['edit', 'full'].map((v) => `<option value="${v}" ${permOf(p) === v ? 'selected' : ''}>${PERM[v][0]}</option>`).join('')}</select></div>`).join('')}<div><div class="g">外观</div><span class="sg">${[['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']].map(([v, n]) => `<button data-g="theme" data-v="${v}" class="${th === v ? 'on' : ''}">${n}</button>`).join('')}</span></div><div><div class="g">自动备份<small id="bkn"></small></div><button class="btn sm" id="bkdir">打开文件夹</button></div></div></div>`;
  const y = V._set || 0; V.scrollTop = y; const save = async (o) => { try { S.cfg = await api('/api/config', o); return true; } catch (e) { toast('未能存储：' + e.message); return false; } };
  const deb = (fn) => { let t; return (e) => { clearTimeout(t); t = setTimeout(() => fn(e), 600); }; };
  const rule = (v, quiet) => save({ rules: { '*': v } }).then((ok) => { if (ok && !quiet) toast('已存储'); });
  V.querySelectorAll('[data-tool]').forEach((b) => { b.onchange = () => save({ tools: { ...S.cfg.tools, [b.dataset.tool]: b.checked } }).then((ok) => ok && toast('下一条消息起生效')); });
  V.querySelectorAll('[data-say]').forEach((s) => { s.onchange = () => { localStorage['say' + s.dataset.say] = JSON.stringify(s.value); }; }); V.querySelectorAll('[data-try]').forEach((b) => { b.onclick = safe(() => startRead([{ t: b.dataset.try === 'Zh' ? '你好，茶已经备好了。今天想聊点什么？' : 'Good evening. Tea is ready. What shall we talk about today?', r: null }])); });
  if ($('#bkn')) { const say = (l) => { const n = $('#bkn'); if (n) n.textContent = l.length ? `上次 ${new Date(l.at(-1).at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}，保留最近 3 份` : '每天一次，保留最近 3 份'; }; api('/api/backup').then(say).catch(() => {}); $('#bkdir').onclick = safe(() => api('/api/backup', { show: true })); }
  if ($('#wwipe')) $('#wwipe').onclick = async (e) => { e.target.disabled = true; const live = W.tabs.some((t) => t.live), t = live ? null : { id: 'wipe' + Date.now() }; if (t) { wsay(`open ${t.id} about:blank`); await new Promise((r) => setTimeout(r, 2500)); } wsay('clear'); await new Promise((r) => setTimeout(r, 800)); if (t) wsay('close ' + t.id); e.target.disabled = false; };
  if ($('#awipe')) $('#awipe').onclick = () => dialog('<h3>清除网页端登录</h3><p>这会清除内置 Gemini 和 ChatGPT 网页端的登录状态与缓存，不影响右侧 AI 浏览器。</p><div class="row"><button class="btn bad" value="ok">清除</button><button class="btn" value="">取消</button></div>', (v) => { if (v) asay('clear'); });
  $('#r0').oninput = deb((e) => rule(e.target.value, true)); $('#r0').onchange = (e) => rule(e.target.value);
  $('#att').onchange = (e) => save({ autoTitle: e.target.checked });
  V.querySelectorAll('[data-dp]').forEach((s) => { s.onchange = () => save({ defaults: { ...S.cfg.defaults, perms: { ...S.cfg.defaults.perms, [s.dataset.dp]: s.value } } }); });
  $('#hot').onchange = (e) => save({ handoffTokens: +e.target.value }); V.querySelectorAll('[data-ac]').forEach((s) => { s.onchange = async () => { if (await save({ autoCompact: { ...S.cfg.autoCompact, [s.dataset.ac]: +s.value } })) { delete MODELS[s.dataset.ac]; loadModels(s.dataset.ac).then(() => { if (S.page === 'chat') top(); }); } }; });
}
/** 停用或重新启用一家。旧对话都留着，停用期间可以换别家接着聊。 */
V.addEventListener('change', safe(async (e) => {
  const p = e.target.dataset.on; if (!p) return; const on = e.target.checked;
  try { S.cfg = await api('/api/config', { off: { [p]: !on } }); } catch (x) { e.target.checked = !on; throw x; }
  delete MODELS[p]; if (S.lim) delete S.lim[p]; side(); if (S.pick && isOff(S.pick.provider) || on && S.d?.conv.area === p) { S.hand = null; setPick(S.d?.conv.area || S.cfg.defaults.provider, S.d?.conv); if (S.d) safe(handoff)(); } settings(); if (on) quota('', true); toast(on ? `已启用 ${LABEL[p]}` : `已停用 ${LABEL[p]}`);
}));
/* ── 右侧面板 ──
   一排标签，能放网页和文件。网页、PDF、图片、视频由窗口外壳画在 #wspot 的位置上（live 的标签），文字类文件画在 #wdoc 里。
   外壳画的东西盖在界面上面，所以弹出菜单时要把它挪开。 */
for (const [k, i] of Object.entries({ new: 'plus', hide: 'x', back: 'back', fwd: 'fwd', reload: 'reload', out: 'out', show: 'folder', app: 'out', give: 'give', read: 'say' })) document.querySelectorAll(`#web [data-wb=${k}]`).forEach((b) => { b.innerHTML = IC[i]; });
const wsay = (s) => HOST?.postMessage('web ' + s), wcur = () => W.tabs.find((t) => t.id === W.cur), blank = (t) => t.k === 'web' && !t.url, wq = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();
const hits = (e, r) => { if (!e || e.hidden) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom; };
let spotWas = ''; function spot() {
  if (!W.can) return; const t = wcur(), r = $('#wspot').getBoundingClientRect(), k = devicePixelRatio, off = !W.on || !t?.live || blank(t) || $('#dlg').open || narrow() && document.body.classList.contains('showside') || hits($('#pop'), r) || hits($('#qa'), r) || hits($('#tip'), r);
  if (W.on && r.width > 1) W.rect = [r.left * k, r.top * k, r.width * k, r.height * k].map(Math.round).join(); const s = `${W.rect} ${off ? '-' : t.id}`; if (s !== spotWas) { spotWas = s; wsay('at ' + s); }
}
new ResizeObserver(spot).observe($('#wspot')); addEventListener('resize', () => { wide(); spot(); }); { const m = new MutationObserver(spot); for (const q of ['#pop', '#qa', '#tip', '#dlg']) m.observe($(q), { attributes: true, childList: true }); m.observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
function wide(px) { const side = document.body.classList.contains('noside') || narrow() ? 0 : 284, room = innerWidth - side, want = px || +localStorage.wv || Math.round(room * .5); document.body.style.setProperty('--wv', Math.max(320, Math.min(want, room - 380)) + 'px'); }

const keepTabs = () => { localStorage.wtabs = JSON.stringify({ l: W.tabs.filter((t) => t.url || t.path).slice(-20).map((t) => ({ id: t.id, k: t.k, url: t.url, title: t.title, path: t.path })), cur: W.cur }); };
const mkTab = (o, after) => { const t = { id: `t${Date.now().toString(36)}${++W.n}`, k: 'web', url: '', title: '', path: '', at: 0, ...o }, i = after ? W.tabs.indexOf(after) : -1; W.tabs.splice(i < 0 ? W.tabs.length : i + 1, 0, t); return t; };
/** 打开面板。第一次打开时把上次的标签摆回来，点到哪个才加载哪个。 */
function showWeb() {
  clearTimeout(W.rest); if (W.on) return; W.on = true; if (!W.tabs.length && !W.back0) { W.back0 = true; const o = stored('wtabs', {}); for (const t of o.l || []) W.tabs.push({ at: 0, ...t }); W.cur = W.tabs.some((t) => t.id === o.cur) ? o.cur : W.tabs[0]?.id || ''; }
  $('#web').hidden = false; document.body.classList.add('web'); if (!narrow() && innerWidth < 1080 && !document.body.classList.contains('noside')) { document.body.classList.add('noside'); W.fold = true; } wide(); top();
}
/** 收起。标签先留着，再打开还是原样；十分钟没打开，才把网页真正关掉省内存。 */
function hideWeb() {
  if (!W.on) return; if (W.use && S.convs.find((c) => c.id === W.use)?.busy) W.no[W.use] = Date.now() + 6e5; W.on = false; $('#web').hidden = true; document.body.classList.remove('web'); if (W.fold) { W.fold = false; if (!narrow()) document.body.classList.remove('noside'); } top(); spot(); keepTabs();
  const rest = () => { if (W.on) return; if (W.use && S.convs.find((c) => c.id === W.use)?.busy) return void (W.rest = setTimeout(rest, 6e4)); for (const t of W.tabs) chill(t); }; clearTimeout(W.rest); W.rest = setTimeout(rest, 6e5); $('#in')?.focus({ preventScroll: true });
}
const chill = (t) => { if (!t.live) return; t.live = false; t.target = ''; t.busy = false; wsay('close ' + t.id); }, launch = (t) => { if (t.live) return wsay(`open ${t.id} ${t.url || 'about:blank'}`); t.live = true; wsay(`open ${t.id} ${t.url || 'about:blank'}`); };
function pickTab(t) {
  const was = wcur(); if (was) was.top = D.scrollTop; W.cur = t.id; t.at = Date.now(); if (t.k === 'web' && !t.live && t.url) launch(t); if (t.k === 'doc' && !t.m) safe(loadDoc)(t);
  const l = W.tabs.filter((x) => x.live && x !== t).sort((a, b) => b.at - a.at); if (!W.use) for (const x of l.slice(9)) chill(x); drawWeb(); D.scrollTop = t.top || 0; if (t.line) toLine(t); keepTabs();
}
function newTab() { showWeb(); pickTab(W.tabs.find((t) => blank(t) && !t.live) || mkTab({})); $('#wurl').focus(); }
function closeTab(t) { const i = W.tabs.indexOf(t); if (i < 0) return; chill(t); W.tabs.splice(i, 1); if (W.cur !== t.id) { drawWeb(); return keepTabs(); } const n = W.tabs[i] || W.tabs[i - 1]; W.cur = ''; if (n) pickTab(n); else { D.innerHTML = $('#wlist').innerHTML = ''; docWas = null; hideWeb(); } }
function openWeb(u, path = '') {
  if (!W.can) return u && !path && window.open(u, '_blank', 'noopener'); showWeb(); const same = W.tabs.find((t) => t.k === 'web' && t.url === u); if (same) return swapTab(same);
  const c = wcur(), t = c && blank(c) ? c : mkTab({}, c); t.url = u; t.path = path; t.title = path ? path.split(/[\\/]/).pop() : ''; t.icon = ''; if (t.live) launch(t); pickTab(t);
}
/** 要开的早就开着：切过去，顺手收掉刚点出来的空标签。 */
function swapTab(t) { const c = wcur(); if (c && c !== t && blank(c) && !c.live) W.tabs.splice(W.tabs.indexOf(c), 1); pickTab(t); }
/** 打开文件或文件夹。p 可以是对话里写的相对路径，后台会去对话的文件夹里找。 */
async function openFile(p, base) {
  if (!W.can) return; const m = await api('/api/peek?' + wq({ path: p, base, conv: S.id, cwd: S.id ? '' : S.new?.cwd })); if (m.kind === 'web') return openWeb(m.url, m.path);
  showWeb(); const c = wcur(), same = W.tabs.find((x) => x.k === 'doc' && x.path === m.path), t = same || (c && (blank(c) && !c.live || c.k === 'doc' && c.m?.kind === 'dir') ? c : mkTab({}, c)); Object.assign(t, { k: 'doc', url: '', path: m.path, title: m.name, m, line: m.line, top: 0 }); if (same) return swapTab(t); if (W.cur === t.id) W.cur = ''; pickTab(t);
}
async function loadDoc(t) { try { t.m = await api('/api/peek?' + wq({ path: t.path })); } catch (e) { t.m = { kind: 'none', name: t.title || t.path, path: t.path, why: e.message, mtime: 0 }; } if (W.cur === t.id) { const y = D.scrollTop; drawWeb(); D.scrollTop = t.line ? 0 : y; if (t.line) toLine(t); } }
function toLine(t) { const n = t.line, g = $('.gut', D); t.line = 0; if (!g || !n) return; const h = parseFloat(getComputedStyle(g).lineHeight), y = g.offsetTop + (n - 1) * h, b = document.createElement('i'); b.className = 'here'; b.style.cssText = `top:${y}px;height:${h}px`; $('.wt', D).append(b); D.scrollTop = Math.max(0, y - D.clientHeight / 3); }

const TI = (t) => t.k === 'doc' ? t.m?.kind === 'dir' ? IC.folder : IC.txt : t.icon ? `<img src="${esc(t.icon)}" alt="">` : t.path ? IC.txt : blank(t) ? '' : IC.globe;
function drawWeb() { const L = $('#wlist'), x = L.scrollLeft, had = L.dataset.cur; L.innerHTML = W.tabs.map((t) => `<div class="wtab${t.id === W.cur ? ' on' : ''}" role="tab" aria-selected="${t.id === W.cur}" data-tab="${esc(t.id)}" title="${esc(t.path || t.title || t.url || '新标签')}">${t.busy ? '<i class="spin"></i>' : TI(t)}<span>${esc(t.title || t.url.replace(/^https?:\/\/(www\.)?/, '') || '新标签')}</span><button data-shut="${esc(t.id)}" title="关闭 (Ctrl+W)">${IC.x}</button></div>`).join(''); L.scrollLeft = x; if (had !== W.cur) { L.dataset.cur = W.cur; $('.on', L)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } wbar(); drawDoc(); spot(); }
function wbar() {
  const t = wcur(); if (!t) return; const file = !!t.path, i = $('#wurl'), B = (k) => $(`#wbar [data-wb=${k}]`); $('#wnav').hidden = file; $('#wfile').hidden = !file;
  if (file) { const n = t.path.replace(/[\\/]$/, '').split(/[\\/]/), name = n.pop(); $('#wpath').innerHTML = `<small>${esc(n.slice(-2).join(' / '))}${n.length ? ' / ' : ''}</small>${esc(name)}`; $('#wpath').title = t.path; const s = B('src'); s.hidden = !['md', 'csv'].includes(t.m?.kind); s.textContent = t.src ? '预览' : '源码'; B('read').hidden = !(t.m && (['md', 'doc', 'slides'].includes(t.m.kind) && !t.src || t.m.kind === 'text' && !known(lang(t.path)))); return; }
  if (document.activeElement !== i) i.value = t.url; i.title = t.title || ''; B('back').disabled = !t.back; B('fwd').disabled = !t.fwd; B('out').disabled = B('reload').disabled = blank(t); B('reload').title = t.busy ? '停止' : '刷新'; B('reload').innerHTML = t.busy ? IC.x : IC.reload;
  const c = W.use && S.convs.find((x) => x.id === W.use), l = $('#wlamp'); l.hidden = !c?.busy; l.title = c ? `${LABEL[c.area]} 正在使用` : '';
}
let docWas = null; function drawDoc() {
  const t = wcur(), key = !t || t.live && !blank(t) ? '' : t; if (!key) { D.innerHTML = ''; docWas = null; return; }
  if (t.k === 'doc') { const sig = [t.id, t.m, t.src, t.sheet]; if (docWas && sig.every((x, i) => x === docWas[i])) return; docWas = sig; D.className = t.m?.kind || ''; D.innerHTML = t.m ? body(t.m, { src: t.src, sheet: t.sheet, lang: lang(t.path) }) : ''; return; }
  if (docWas?.[0] === t.id && docWas[1] === S.id) return; docWas = [t.id, S.id]; D.className = 'nt'; const seen = new Set(), l = [];
  for (const r of [...(S.d?.msgs || [])].reverse()) { if (r.role !== 'tool' || l.length >= 8) continue; const m = shapeOf(r); if (!['read', 'write', 'edit'].includes(m.k) || !m.path || m.error || seen.has(m.path.toLowerCase())) continue; seen.add(m.path.toLowerCase()); l.push(m.path); }
  D.innerHTML = `<button class="btn" data-pickf="1">${IC.folder}打开文件…</button>${l.length ? `<h4>这段对话用过的</h4><div class="fl">${l.map((p) => row(p, p.split(/[\\/]/).pop(), p.split(/[\\/]/).slice(-3, -1).join(' / '))).join('')}</div>` : ''}${S.id || S.new?.cwd ? '<h4>对话的文件夹</h4><input id="wfind" type="search" placeholder="查找文件" autocomplete="off"><div class="fl" id="wfl"></div>' : ''}`; const f = $('#wfind'); if (f) { f.oninput = () => safe(findIn)(f.value); findIn(''); }
}
async function findIn(q) { const k = S.id || S.new?.cwd || '', l = await api('/api/files?' + (S.id ? 'conv=' + encodeURIComponent(S.id) : 'cwd=' + encodeURIComponent(k))), B = $('#wfl'); if (!B || $('#wfind').value !== q) return; const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean), r = l.filter((f) => w.every((x) => f.toLowerCase().includes(x))).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b, 'zh-CN', { numeric: true })); B.innerHTML = r.slice(0, 40).map((f) => row(f, f.split('/').pop(), f.split('/').slice(0, -1).join(' / '))).join('') || '<p class="mute">没有找到</p>'; }

function fromShell(o) {
  if (o.wiped) return toast('已清除'); if (o.key) return webKey(o.key, o.shift); let t = W.tabs.find((x) => x.id === o.id);
  if (o.born) { const by = W.tabs.find((x) => x.id === o.born); t = mkTab({ id: o.id, url: o.url === 'about:blank' ? '' : o.url, live: true }, by); return by?.id === W.cur ? pickTab(t) : drawWeb(); }
  if (!t) return; if (o.bad) { if (!t.live || !t.target) { t.live = false; t.url = ''; } toast('打不开这个地址'); return drawWeb(); } if (o.fail) { t.live = false; toast('没能打开：' + o.fail); return drawWeb(); } if ('icon' in o) { t.icon = o.icon; return drawWeb(); }
  if (!o.on) { if (t.live) { t.live = false; closeTab(t); } return; } if (!t.live) return; const was = t.url; W.dev = o.dev || W.dev; Object.assign(t, { back: o.back, fwd: o.fwd, busy: o.busy, target: o.target || t.target });
  // 刚发出去打开、网页还没动身时，外壳会先报一次空白页，别拿它盖掉要去的地址
  if (o.url !== 'about:blank') { t.url = o.url; t.seen = true; t.path = fromFile(o.url); t.title = t.path ? t.path.split('\\').pop() : o.title; if (was.split('/')[2] !== o.url.split('/')[2]) t.icon = ''; } else if (t.seen) { t.url = t.title = t.path = ''; } drawWeb(); if (was !== t.url) keepTabs();
}
/** AI 要用浏览器：是眼前这段对话，就把右边借给它；你在它用的时候收起过，十分钟内不再自己弹出来。 */
async function lend(e) {
  if (e.op === 'use') { W.use = e.conv; return wbar(); } const here = S.page === 'chat' && S.id === e.conv, ok = W.can && !(W.no[e.conv] > Date.now()), T = W.tabs.find((t) => t.target && t.target === e.target);
  if (e.op === 'front') return T && here && pickTab(T); if (e.op === 'closetab') return T && closeTab(T); let t = null;
  if (e.op === 'want' && here && ok) { showWeb(); const c = wcur(); t = c?.k === 'web' ? c : W.tabs.filter((x) => x.k === 'web' && x.live && !x.path).sort((a, b) => b.at - a.at)[0] || mkTab({}, c); }
  if (e.op === 'newtab' && W.can && W.use === e.conv) { if (here && ok) showWeb(); t = mkTab({}, wcur()); }
  if (t) { if (!t.live) launch(t); if (here) pickTab(t); for (let i = 0; i < 80 && t.live && !(t.target && W.dev); i++) await new Promise((r) => setTimeout(r, 100)); }
  await api('/api/web', { id: e.id, ep: t?.target ? W.dev : null, target: t?.target || null }).catch(() => {});
}
function webKey(k, shift) { const t = wcur(); if (k === 'j') return W.on ? hideWeb() : W.tabs.length || stored('wtabs', {}).l?.length ? (showWeb(), wcur() ? pickTab(wcur()) : newTab()) : newTab(); if (k === 't') return newTab(); if (k === 'w') return t && closeTab(t); if (k === 'l') return $('#wurl').focus(); if (k === 'tab' && t && W.tabs.length > 1) return pickTab(W.tabs[(W.tabs.indexOf(t) + (shift ? W.tabs.length - 1 : 1)) % W.tabs.length]); }
$('#wform').onsubmit = safe(async (e) => { e.preventDefault(); const v = $('#wurl').value.trim(), t = wcur(); if (!v || !t) return; $('#wurl').blur(); if (/^[\\/]{2}/.test(v)) return toast('网络共享里的文件请用默认程序打开'); if (isLocal(v)) return openFile(v); t.url = toUrl(v); t.icon = t.title = ''; launch(t); pickTab(t); }); $('#wurl').onfocus = (e) => e.target.select(); $('#wurl').onblur = wbar; $('#wurl').onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.target.blur(); } };
$('#wlist').onclick = (e) => { const x = e.target.closest('[data-shut]'), b = e.target.closest('[data-tab]'), t = W.tabs.find((y) => y.id === (x ? x.dataset.shut : b?.dataset.tab)); if (t) x ? closeTab(t) : pickTab(t); }; $('#wlist').onwheel = (e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }; $('#wlist').onauxclick = (e) => { const t = e.button === 1 && W.tabs.find((y) => y.id === e.target.closest('[data-tab]')?.dataset.tab); if (t) closeTab(t); };
$('#web').addEventListener('click', safe(async (e) => {
  const b = e.target.closest('[data-wb]')?.dataset.wb, t = wcur(); if (!b) return; if (b === 'hide') return hideWeb(); if (b === 'new') return newTab(); if (b === 'src') { t.src = !t.src; D.scrollTop = 0; return drawWeb(); } if (b === 'give') return give(t); if (b === 'read') return readEl(D, { box: D, from: true });
  if (b === 'show' || b === 'app') { const r = await api('/api/open-path', { path: t.path, show: b === 'show' }); if (b === 'app' && r.shown) toast('这个文件会直接运行，只在文件夹里选中了它'); return; } if (t.live) wsay(`${b === 'reload' && t.busy ? 'stop' : b} ${t.id}`);
}));
D.onclick = safe(async (e) => {
  const t = wcur(), x = e.target, b = x.closest('button'), base = t?.m?.kind === 'dir' ? t.path : t?.m?.dir; if (b && codeBtn(b)) return; const f = x.closest('[data-fp]'); if (f) return openFile(f.dataset.fp, base);
  if (b?.dataset.sh) { t.sheet = +b.dataset.sh; return drawWeb(); } if (b?.dataset.app) return api('/api/open-path', { path: t.path }); if (b?.dataset.pickf) { const r = await api('/api/pick-file', {}); return r.path && openFile(r.path); } const p = pathAt(x); if (p) return openFile(p, base);
});
/** 点的是不是一个文件路径。 */
const pathAt = (x) => { const e = x.closest?.('.path,code.fp'); return !e || !getSelection().isCollapsed ? '' : e.matches('.path') ? e.title : e.textContent; };
$('#wgrip').onpointerdown = (e) => { if (e.button) return; const g = e.currentTarget; g.setPointerCapture(e.pointerId); g.onpointermove = (m) => { wide(innerWidth - m.clientX); spot(); }; g.onpointerup = g.onpointercancel = () => { g.onpointermove = null; localStorage.wv = parseInt(document.body.style.getPropertyValue('--wv'), 10); }; }; $('#wgrip').ondblclick = () => { delete localStorage.wv; wide(); };
// 对话里的链接在右边打开；按住 Ctrl 或 Shift，或点鼠标中键，还是用默认浏览器
addEventListener('click', (e) => { const a = e.target.closest?.('a[target=_blank]'); if (!a || !W.can || e.button || e.ctrlKey || e.shiftKey || e.metaKey || e.defaultPrevented || !/^https?:/.test(a.href)) return; e.preventDefault(); openWeb(a.href); });
// 正在看的文件被改了，自动更新
setInterval(async () => { const t = wcur(); if (!W.on || !t?.path || document.hidden || t.k === 'doc' && !t.m) return; const r = await api('/api/stat?' + wq({ path: t.path })).catch(() => null); if (!r || W.cur !== t.id) return; if (t.k === 'doc') { if (r.mtime && r.mtime !== t.m.mtime) await loadDoc(t); } else { if (t.mt && r.mtime && r.mtime !== t.mt) wsay('reload ' + t.id); t.mt = r.mtime || t.mt; } }, 2000);

/* ── @ 文件名补全 ── */
let at = null; const FL = {};
async function mention() {
  const i = $('#in'), B = $('#at'); if (!i || !B) return; const m = i.value.slice(0, i.selectionStart).match(/(^|[\s，。；：（(])@([^\s@]{0,60})$/); if (!m) { at = null; B.hidden = true; return; }
  if (!S.id && !S.new?.cwd) { at = null; B.innerHTML = '<p class="mute">选择文件夹后可引用文件</p>'; B.hidden = false; return; }
  const k = S.id || S.new.cwd || ''; if (!FL[k] || Date.now() - FL[k].t > 20000) { const l = await api('/api/files?' + (S.id ? 'conv=' + encodeURIComponent(S.id) : 'cwd=' + encodeURIComponent(S.new.cwd || ''))).catch(() => []); FL[k] = { t: Date.now(), l }; if ($('#in') !== i || (S.id || S.new?.cwd || '') !== k) return; return mention(); }
  const q = m[2].toLowerCase(), sc = (f) => { const n = f.toLowerCase(), b = n.split('/').pop(); return b.startsWith(q) ? 0 : b.includes(q) ? 1 : n.includes(q) ? 2 : 9; }, l = FL[k].l.map((f) => [sc(f), f]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].length - b[1].length).slice(0, 8).map((x) => x[1]);
  at = l.length ? { l, n: 0, len: m[2].length + 1 } : null; if (!l.length && !q) { B.innerHTML = '<p class="mute">没有文件</p>'; B.hidden = false; return; } B.hidden = !l.length; pickAt();
}
const pickAt = () => { const B = $('#at'); if (at) B.innerHTML = at.l.map((f, n) => `<button class="${n === at.n ? 'on' : ''}" data-f="${n}">${esc(f.split('/').pop())}<small>${esc(f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '')}</small></button>`).join(''); B.onmousedown = (e) => { const b = e.target.closest('[data-f]'); if (b) { e.preventDefault(); useAt(+b.dataset.f); } }; };
function useAt(n) { const i = $('#in'), e = i.selectionStart, f = at.l[n], t = '@' + (/\s/.test(f) ? `"${f}"` : f) + ' '; i.setRangeText(t, e - at.len, e, 'end'); at = null; $('#at').hidden = true; i.oninput(); }
function mentionKey(e) { if (e.isComposing) return false; const go = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (go) at.n = (at.n + go + at.l.length) % at.l.length, pickAt(); else if (e.key === 'Enter' || e.key === 'Tab') useAt(at.n); else if (e.key === 'Escape') { at = null; $('#at').hidden = true; } else return false; e.preventDefault(); return true; }
async function pageClick(d) {
  if (d.g === 'days') { S.days = +d.v; return usage(); } if (d.g === 'metric') { S.metric = d.v; return usage(); }
  if (d.g === 'theme') { localStorage.theme = d.v; theme(); return settings(); } if (d.g === 'cp') { await navigator.clipboard.writeText(d.v); return toast('已复制'); }
  if (d.g === 'detect') { toast('检查中…'); S.info = await api('/api/detect', {}); for (const p of P) if (!MODELS[p]) loadModels(p); return settings(); }
}

/* ── 弹层 ── */
let popOff = null; const popKey = (e) => e?.dataset?.c || e?.dataset?.x || '';
function pop(at, html, fn, { again, stay } = {}) {
  const B = $('#pop'); if (!again && !B.hidden && popOff?.key === popKey(at)) { B.hidden = true; return; }
  const y = again ? $('#pop .ml')?.scrollTop : 0; B.innerHTML = html; B.hidden = false; const r = at.isConnected ? at.getBoundingClientRect() : popOff?.r || { left: 200, top: 200, bottom: 220, right: 300 }, up = r.top > innerHeight / 2;
  B.style.left = Math.max(8, Math.min(popKey(at) === 'model' ? r.right - B.offsetWidth : r.left, innerWidth - B.offsetWidth - 12)) + 'px'; B.style.top = up ? '' : r.bottom + 6 + 'px'; B.style.bottom = up ? innerHeight - r.top + 6 + 'px' : ''; B.style.maxHeight = (up ? r.top : innerHeight - r.bottom) - 16 + 'px'; popOff = { r, key: popKey(at) }; if (y) $('#pop .ml').scrollTop = y;
  B.onclick = (e) => { const b = e.target.closest('button'); if (!b || !fn) return; e.stopPropagation(); if (!stay?.(b.dataset)) B.hidden = true; fn(b.dataset); };
}
addEventListener('mousedown', (e) => { const B = $('#pop'); if (B.hidden || B.contains(e.target)) return; const t = e.target.closest('[data-c],[data-x]'); if (!t || popKey(t) !== popOff?.key) B.hidden = true; });
function dialog(html, fn) {
  const D = $('#dlg'); D.innerHTML = html; let mdOnBg = false; const run = async (v) => { let r; try { r = await fn?.(v); } catch (x) { toast(x.message); return; } if (r !== false) D.close(); };
  D.onmousedown = (e) => { mdOnBg = e.target === D; };
  D.onclick = (e) => { if (e.target === D && mdOnBg) return D.close(); const b = e.target.closest('button'); if (b) run(b.value); }; D.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input')) { e.preventDefault(); run('ok'); } if (e.key === 'Enter' && e.ctrlKey && e.target.matches('textarea')) { e.preventDefault(); run('ok'); } };
  D.showModal(); const i = D.querySelector('input,textarea'); i?.focus(); if (i?.matches('input')) i.select();
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.isComposing && !$('#dlg').open && !e.defaultPrevented) {
    const T = e.target; if (T.id === 'q') { if (T.value) { T.value = ''; T.oninput({ target: T }); } else T.blur(); return; }
    if ($('#at') && !$('#at').hidden) { at = null; $('#at').hidden = true; return; }
    if (!$('#pop').hidden) { $('#pop').hidden = true; return; } if (F) return closeFind();
    if (document.body.classList.contains('showside')) { closeDrawer(); top(); return; }
    if (R) { endVoice(R); return; } if (Q) { closeQ(); return; }
    if (S.edit) { endEdit(); return; } if (T.matches?.('input,select,textarea') && T.id !== 'in') return;      // 在别处打字时不要误停回复
    if (S.page === 'chat' && S.d?.live.busy) { safe(api)('/api/stop', { conv: S.id }); return; }
  }
  if (!e.ctrlKey || e.shiftKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === 'f' && S.page === 'chat' && S.d && !$('#dlg').open) { e.preventDefault(); openFind(); } if (k === 'e' && !$('#dlg').open) { e.preventDefault(); readKey(); } if (k === 'm' && S.page === 'chat') { e.preventDefault(); mic(false, Q || undefined); } if (k === 'b') { e.preventDefault(); toggleSide(); } if (W.can && (k === 'j' || W.on && 'twl'.includes(k) || W.on && k === 'tab')) { e.preventDefault(); webKey(k); } if (k === 'k') { e.preventDefault(); $('#pop').hidden = true; if (narrow()) document.body.classList.add('showside'); else document.body.classList.remove('noside'); top(); $('#q').focus(); $('#q').select(); }
});

/* ── 朗读 ── */
let RD = null;
const readOpts = () => ({ zh: stored('sayZh', 'Xiaoxiao'), en: stored('sayEn', 'Sonia'), rate: stored('sayRate', 1) });
/** 念一块画面。from：从现在看得见的地方念起。再点同一条就是停。 */
function readEl(el, o = {}) {
  if (RD && RD.seq && RD.seq === o.seq && RD.id === o.id) return stopRead(); if (!el) return; const l = gather(el); let i = 0;
  if (o.from) { const y = o.box.getBoundingClientRect().top; i = Math.max(0, l.findIndex((x) => x.r.getBoundingClientRect().bottom > y + 4)); } return startRead(l, { ...o, i });
}
async function startRead(items, o = {}) {
  if (!items.length) return toast('没有能念的文字'); if (RD) stopRead(true); const r = RD = { ...o, key: Math.random().toString(36).slice(2), items, i: o.i || 0, on: true, wait: true }; drawRead();
  try { await api('/api/say', { op: 'play', id: r.key, items: items.map((x) => x.t), blocks: items.map((x) => x.b ?? 0), i: r.i, ...readOpts() }); } catch (e) { if (RD === r) stopRead(true); throw e; }
  r.t = setTimeout(() => { if (RD === r && r.wait) { stopRead(); toast('朗读没有响应，请检查网络'); } }, 20000);
}
function stopRead(quiet) { const r = RD; if (!r) return; RD = null; clearTimeout(r.t); HL?.delete('said'); if (r.key) api('/api/say', { op: 'stop', id: r.key }).catch(() => {}); if (!quiet) drawRead(); }
const readGo = (k) => safe(async () => {
  const r = RD; if (!r) return; if (k === 'pause') { r.on = r.wait = false; drawRead(); return api('/api/say', { op: 'pause', id: r.key }); }
  if (k === 'prev') r.i = Math.max(0, r.i - 1); if (k === 'next') { if (r.i >= r.items.length - 1) return; r.i++; } r.on = r.wait = true; spotRead(); drawRead(); return api('/api/say', { op: 'go', id: r.key, i: r.i, rate: readOpts().rate });
})();
/** 标出正在念的那句，跑出画面就跟过去；你自己翻走了就不拉你回来。 */
function spotRead(follow = true) {
  const x = RD?.items[RD.i]; if (!x?.r || !x.r.startContainer.isConnected || x.r.collapsed) return HL?.delete('said'); HL?.set('said', new Highlight(x.r)); if (!follow) return;
  const B = RD.box || V, v = B.getBoundingClientRect(), a = x.r.getBoundingClientRect(); if (!a.height || Date.now() - (RD.hand || 0) < 6000) return; if (a.top < v.top + 20 || a.bottom > v.bottom - 30) { stick = false; B.scrollTo({ top: B.scrollTop + a.top - v.top - v.height * .3, behavior: 'smooth' }); }
}
for (const B of [V, D]) B.addEventListener('wheel', () => { if (RD) RD.hand = Date.now(); }, { passive: true });
function drawRead() {
  const B = $('#rd'), r = RD; B.hidden = !r; if (!r) { B.innerHTML = ''; return; } const n = r.items.length, b = (k, ic, t) => `<button class="ic" data-r="${k}" title="${t}">${ic}</button>`;
  B.innerHTML = `<div>${b('prev', IC.prev, '上一句')}${r.on ? b('pause', r.wait ? '<i class="spin"></i>' : IC.pause, '暂停 (Ctrl+E)') : b('go', IC.play, '继续 (Ctrl+E)')}${b('next', IC.next, '下一句')}<span>${r.i + 1} / ${n}</span><button class="rt" data-r="rate" title="速度">${readOpts().rate}×</button>${b('stop', IC.x, '停止')}</div>`;
}
$('#rd').onclick = (e) => { const b = e.target.closest('[data-r]'), k = b?.dataset.r; if (!RD || !k) return; if (k === 'stop') return stopRead(); if (k !== 'rate') return readGo(k);
  const v = readOpts().rate; pop(b, RATES.map((x) => `<button class="i" data-v="${x}"><span>${x}×</span>${x === v ? IC.check : ''}</button>`).join(''), (d) => { localStorage.sayRate = d.v; if (RD?.on) readGo('go'); else drawRead(); }); };
function onSay(e) {
  const r = RD; if (!r || e.id !== r.key) return; clearTimeout(r.t); if (e.k === 'at') { if (!r.on) return; r.i = e.i; r.wait = false; spotRead(); return drawRead(); }
  if (e.k === 'end') return stopRead(); if (e.k === 'error') { stopRead(); toast(/network|synthesis/.test(e.error) ? '朗读需要联网' : '朗读出错了：' + e.error); }
}
/** Ctrl+E：选了字就念选的；正在念就暂停或继续；都没有就念最后一条回复。 */
const readKey = () => safe(async () => {
  const s = Q ? Q.raw || Q.text : getSelection().toString(); if (s.trim() && (!RD || RD.said !== s)) return startRead(sentences(s).map(([a, b]) => ({ t: s.slice(a, b).replace(/\s+/g, ' '), r: null })), { said: s });
  if (RD) return readGo(RD.on ? 'pause' : 'go'); if (S.page !== 'chat') return; const l = [...V.querySelectorAll('.mw[data-s]')].at(-1); if (l) return readEl(l.querySelector('.a'), { id: S.id, seq: +l.dataset.s });
})();
/** 右边正看着的文件或网页，写进输入框，接着打字就行。 */
function give(t) {
  const s = t.path ? `@${/\s/.test(t.path) ? `"${t.path}"` : t.path}` : t.url; if (!s) return; if (S.page !== 'chat') { S.page = 'chat'; draw(); } const i = $('#in'); if (!i) return;
  const a = i.selectionStart, lead = a && !/\s$/.test(i.value.slice(0, a)) ? ' ' : ''; i.setRangeText(lead + s + ' ', a, i.selectionEnd, 'end'); i.focus(); i.oninput();
}

/* ── 对话里查找 ── */
let F = null; const FD = $('#fd'), FQ = $('#fq'); FD.querySelectorAll('[data-f]').forEach((b) => { b.innerHTML = { 1: IC.down, '-1': IC.down, 0: IC.x }[b.dataset.f]; });
/** 右边正看着文件、也刚点过它，就在文件里找；否则在这段对话里找，没显示出来的旧消息也算。 */
function openFind() {
  const doc = W.on && wcur()?.k === 'doc' && $('#web').contains(document.activeElement), s = getSelection().toString().trim(), box = doc ? D : V; F = { doc, id: S.id, hits: [], i: -1, n: 0 }; FD.hidden = false; const v = box.getBoundingClientRect(); FD.style.top = v.top + 10 + 'px'; FD.style.right = innerWidth - v.right + 18 + 'px';
  FQ.placeholder = doc ? '在文件中查找' : '在对话中查找'; if (s && s.length < 60 && !s.includes('\n')) FQ.value = s; FQ.focus(); FQ.select(); if (FQ.value) findNow();
}
function closeFind() { if (!F) return; F = null; FD.hidden = true; HL?.delete('found'); HL?.delete('foundon'); $('#in')?.focus({ preventScroll: true }); }
const findNow = safe(async () => {
  const f = F, q = FQ.value.trim(), n = ++f.n; if (!q) { f.hits = []; f.i = -1; return showFind(); } const l = f.doc ? spotsOf(D, q) : await api(`/api/find?id=${encodeURIComponent(f.id)}&q=${encodeURIComponent(q)}`);
  if (F !== f || n !== f.n) return; f.q = q; f.hits = l; if (!l.length) { f.i = -1; return showFind(); } f.i = f.doc ? 0 : l.length - 1; return goFind(0);
});
const showFind = () => { $('#fn').textContent = F.hits.length ? `${F.i + 1} / ${F.hits.length}` : FQ.value.trim() ? '没有找到' : ''; if (!F.hits.length) { HL?.delete('found'); HL?.delete('foundon'); } };
const goFind = safe(async (d) => {
  const f = F; if (!f?.hits.length) return; f.i = (f.i + d + f.hits.length) % f.hits.length; showFind(); if (f.doc) { HL?.set('found', new Highlight(...f.hits)); return toSpot(f.hits[f.i], D); }
  const seq = f.hits[f.i]; let el = $(`#view [data-s="${seq}"]`); if (!el) { await open(f.id, seq); if (F !== f) return; el = $(`#view [data-s="${seq}"]`); FQ.focus({ preventScroll: true }); } if (!el) return; el.classList.remove('long'); stick = false;
  const l = spotsOf(el, f.q); HL?.set('found', new Highlight(...l)); if (l[0]) toSpot(l[0], V); else el.scrollIntoView({ block: 'center' });
});
function toSpot(r, B) { HL?.set('foundon', new Highlight(r)); const v = B.getBoundingClientRect(), a = r.getBoundingClientRect(); if (a.top < v.top + 60 || a.bottom > v.bottom - 30) B.scrollTop += a.top - v.top - v.height * .4; }
let ft; FQ.oninput = () => { clearTimeout(ft); ft = setTimeout(findNow, 200); }; FD.onsubmit = (e) => e.preventDefault();
// 对话从最新的往旧找，文件从头往后找
FQ.onkeydown = (e) => { if (e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return closeFind(); } if (e.key === 'Enter') { e.preventDefault(); const f = F; clearTimeout(ft); if (f.q !== FQ.value.trim()) return findNow(); goFind(f.doc !== e.shiftKey ? 1 : -1); } };
FD.onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) +b.dataset.f ? goFind(+b.dataset.f) : closeFind(); };

/* ── 实时更新 ── */
let rt; const refresh = () => { clearTimeout(rt); rt = setTimeout(async () => { S.convs = await api('/api/convs').catch(() => S.convs); if (S.d) { const c = S.convs.find((x) => x.id === S.id); if (c) for (const k of ['title', 'pinned', 'project']) S.d.conv[k] = c[k]; if (S.page === 'chat') top(); } side(); }, 250); };
let pend = false; const paint = () => { if (pend) return; pend = true; setTimeout(() => { pend = false; const t = performance.now(); live(); cost = performance.now() - t; }, Math.min(400, Math.max(60, cost * 4))); }; let cost = 0;
function on(e) {
  if (e.t === 'say') return onSay(e); if (e.t === 'ear') return FarEar.on(e); if (e.t === 'web') return void lend(e); if (W.use) setTimeout(wbar);
  if (e.t === 'limits') { applyLim({ [e.provider]: e.data }); return; }
  if (e.t === 'scan') { S.scan = e.state; if (e.state.running) side(); else { refresh(); } if (e.updated !== undefined) refresh(); return; }
  if (e.t === 'models') { delete MODELS[e.provider]; loadModels(e.provider).then(() => { if (S.page === 'chat') { ctl(); top(); } }); if (e.fresh.length) toast(`新模型 · ${e.fresh.slice(0, 3).join('、')}`); return; }
  if (e.t === 'info') { S.info = e.info; for (const p of P) if (S.info[p]?.login && !MODELS[p]) loadModels(p); if (S.page === 'set') { const sc = $('#set-conn'); if (sc) sc.innerHTML = connHtml(); else settings(); } return; }
  if (['busy', 'done', 'ask', 'ask-gone'].includes(e.t)) { const c = S.convs.find((x) => x.id === e.conv); if (c) { if (e.t === 'busy') c.busy = true; if (e.t === 'done') { c.busy = c.asking = false; if (e.status !== 'interrupted' && (e.conv !== S.id || S.page !== 'chat' || document.hidden)) mark(e.conv, e.status === 'failed' ? 'fail' : 'new'); } if (e.t === 'ask') c.asking = true; if (e.t === 'ask-gone') c.asking = false; side(); } else refresh(); if (e.t === 'done') { quota(e.provider); refresh(); if (document.hidden && window.Notification?.permission === 'granted') new Notification(c?.title || 'Fagio', { body: `${LABEL[e.provider]} ${e.status === 'completed' ? '回复好了' : '停下了'}` }); } }
  if (e.t === 'out') { const c = S.convs.find((x) => x.id === e.conv); if (c) { if (c.out && !e.out && !c.busy && (e.conv !== S.id || S.page !== 'chat' || document.hidden)) mark(e.conv, 'new'); c.out = e.out; side(); } if (e.conv === S.id && S.d) S.d.live.out = e.out; }
  if (e.t === 'bg') { const c = S.convs.find((x) => x.id === e.conv); if (c) { c.bg = e.tasks.length; side(); } if (e.conv === S.id && S.d) S.d.live.bg = e.tasks; }
  if (e.t === 'changed') { refresh(); if (e.conv === S.id && S.page === 'chat' && !S.late) safe(resync)(); return; }
  if (e.t === 'conv' && e.patch.title) { const c = S.convs.find((x) => x.id === e.conv); if (c) { c.title = e.patch.title; side(); } }
  if (e.conv !== S.id || !S.d) return; const l = S.d.live;
  switch (e.t) {
    case 'busy': l.busy = true; l.since = e.since || l.since; if (S.page === 'chat') { ctl(); top(); } break;
    case 'delta': if (l.partial?.id !== e.id) l.partial = { id: e.id, text: '' }; l.partial.text += e.text; l.tool = null; break;
    case 'tool-start': l.tool = e; break; case 'think': l.think = ((l.think || '') + e.text).slice(-600); break; case 'plan': l.plan = e.steps; break; case 'compacting': l.compacting = true; break; case 'queue': l.queue = e.queue; l.paused = e.paused; l.hold = e.hold; break; case 'asks-clear': l.asks = []; break;
    case 'ask': l.asks.push(e); break; case 'ask-gone': l.asks = l.asks.filter((a) => a.id !== e.id); break;
    case 'conv': Object.assign(S.d.conv, e.patch); if (S.page === 'chat') { top(); if ('goal' in e.patch) notes(); } return;
    case 'msg': { const M = S.d.msgs, r = e.row; if (S.late || M.length && r.seq < M[0].seq && S.d.more) return; const j = M.findLastIndex((x) => x.seq <= r.seq); if (j >= 0 && M[j].seq === r.seq) M[j] = r; else M.splice(j + 1, 0, r); if (r.role === 'assistant') l.partial = null; if (r.role !== 'user') { l.tool = null; l.think = ''; } if (r.meta?.kind === 'compact') l.compacting = false; if (S.page === 'chat') { patchMsgs(); live(); } return; }
    case 'meta': { const m = S.d.msgs.find((x) => x.seq === e.seq); if (m) { m.meta = e.meta; if (S.page === 'chat') patchMsgs(); } return; }
    case 'gone': S.d.msgs = S.d.msgs.filter((x) => !e.seqs.includes(x.seq) || x.role === 'assistant'); if (S.page === 'chat') patchMsgs(); return;
    case 'done': l.busy = false; l.partial = l.tool = l.plan = null; l.think = ''; l.asks = []; l.compacting = false; S.cap = false; if (S.page === 'chat') { ctl(); top(); patchMsgs(); } break;
    case 'usage': api('/api/conv?limit=1&id=' + encodeURIComponent(S.id)).then((r) => { if (r.conv.id === S.id) { S.d.usage = r.usage; S.d.binds = r.binds; top(); } }); return;
  }
  if (S.page === 'chat') paint();
}
/* ── 内置网页应用（Dot / Gemini，占满主聊天区、独立无调试端口 WebView2） ── */
for (const [k, i] of Object.entries({ side: 'side', back: 'back', fwd: 'fwd', reload: 'reload', home: 'globe', out: 'out' })) { const b = $(`#abar [data-ab=${k}]`); if (b) b.innerHTML = IC[i]; }
const asay = (s) => HOST?.postMessage('app ' + s);
function launchApp(id) { const x = APPS[id]; if (!x || !A.can) return; const st = A.st[id] ||= {}; if (!st.live) { st.live = true; asay(`open ${id} ${x.url}`); } }
function openApp(id) {
  const x = APPS[id]; if (!x) return; keep(); token(); S.page = 'app'; A.cur = id;
  if (A.can) launchApp(id);
  draw(); if (A.can) asay('focus ' + id);
}
function appBar() {
  const x = APPS[A.cur], st = A.st[A.cur] || {}, hid = narrow() ? !document.body.classList.contains('showside') : document.body.classList.contains('noside');
  const sb = $('#abar [data-ab=side]'); if (sb) sb.hidden = !hid;
  if (!x) return;
  const B = (k) => $(`#abar [data-ab=${k}]`);
  B('back').disabled = !A.can || !st.back; B('fwd').disabled = !A.can || !st.fwd; B('reload').disabled = B('home').disabled = !A.can;
  B('reload').title = st.busy ? '停止' : '刷新'; B('reload').innerHTML = st.busy ? IC.x : IC.reload;
  $('#atitle').textContent = st.title || x.name; $('#atitle').title = st.url || x.url;
  const sp = $('#aspot');
  if (!A.can) sp.innerHTML = `<div class="no"><b>${esc(x.name)}</b><p>${HOST ? '请关闭并重新打开 Fagio 窗口以启用内置网页' : '内置网页仅在 Fagio 桌面窗口中可用'}</p><button class="btn pri" data-ab="out">在默认浏览器中打开</button></div>`;
  else if (sp.innerHTML) sp.innerHTML = '';
}
let appSpotWas = '';
function appSpot() {
  if (!A.can) return;
  const on = S.page === 'app' && !!A.cur && !!A.st[A.cur]?.live, r = $('#aspot').getBoundingClientRect(), k = devicePixelRatio;
  const off = !on || r.width <= 1 || $('#dlg').open || narrow() && document.body.classList.contains('showside') || hits($('#pop'), r) || hits($('#qa'), r) || hits($('#tip'), r);
  if (on && r.width > 1) A.rect = [r.left * k, r.top * k, r.width * k, r.height * k].map(Math.round).join();
  const s = `${A.rect} ${off ? '-' : A.cur}`; if (s !== appSpotWas) { appSpotWas = s; asay('at ' + s); }
}
function fromApp(o) {
  if (o.wiped) return toast('已清除内置网页登录');
  if (o.key === 'b') return toggleSide();
  const st = A.st[o.id]; if (!st) return;
  if (o.fail) { st.live = false; toast('没能打开：' + o.fail); return appBar(); }
  if (!o.on) { st.live = false; return appBar(); }
  Object.assign(st, { url: o.url, title: o.title, back: o.back, fwd: o.fwd, busy: o.busy });
  if (S.page === 'app' && A.cur === o.id) { appBar(); appSpot(); }
}
$('#appview').onclick = (e) => {
  const b = e.target.closest('[data-ab]')?.dataset.ab, x = APPS[A.cur], st = A.st[A.cur] || {}; if (!b) return;
  if (b === 'side') return toggleSide();
  if (b === 'chat') { if (!S.d && !S.new) return newChat(); S.page = 'chat'; return draw(); }
  if (b === 'out') return A.can && st.live ? asay('out ' + A.cur) : window.open(st.url || x?.url, '_blank', 'noopener');
  if (!A.can || !x) return;
  if (b === 'home') return asay(`home ${x.id} ${x.url}`);
  if (st.live) asay(`${b === 'reload' && st.busy ? 'stop' : b} ${x.id}`);
};
new ResizeObserver(appSpot).observe($('#aspot')); addEventListener('resize', appSpot); { const m = new MutationObserver(appSpot); for (const q of ['#pop', '#qa', '#tip', '#dlg']) m.observe($(q), { attributes: true, childList: true }); m.observe(document.body, { attributes: true, attributeFilter: ['class'] }); }

function draw() {
  const isApp = S.page === 'app';
  $('#top').hidden = $('#view').hidden = $('#dock').hidden = isApp; if (isApp) $('#rd').hidden = true; $('#appview').hidden = !isApp;
  side();
  if (isApp) { document.body.classList.remove('home'); appBar(); appSpot(); return; }
  appSpot(); top(); dock(); if (S.page === 'usage') safe(usage)(); else if (S.page === 'set') settings(); else view();
}
async function boot() {
  const b = await api('/api/boot'); Object.assign(S, { convs: b.convs, info: b.info, cfg: b.cfg, scan: b.scan, projects: b.projects }); for (const p of P) if (S.info[p]?.login) loadModels(p);
  const id = decodeURIComponent(location.hash.slice(1)); if (id && S.convs.some((c) => c.id === id)) await open(id); else newChat();
}
/** 断线重连：补上这段时间的内容，但不把人从正在看的页面拉走。 */
async function resync() {
  const b = await api('/api/boot'); Object.assign(S, { convs: b.convs, info: b.info, cfg: b.cfg, scan: b.scan, projects: b.projects }); side(); const id = S.id; if (!id) return;
  const d = await api('/api/conv?id=' + encodeURIComponent(id)); if (S.id !== id || !d) return; const old = S.d.msgs.filter((m) => m.seq < (d.msgs[0]?.seq ?? 0)); S.d = { ...d, msgs: [...old, ...d.msgs], more: old.length ? S.d.more : d.more }; if (S.page === 'chat') { top(); ctl(); notes(); patchMsgs(); live(); }
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.inst = e; notes(); });
/** 装好后 Edge 会自己打开新窗口；以后启动脚本也会优先开它。 */
addEventListener('appinstalled', () => { S.inst = null; notes(); toast('已安装'); });
let lost = false; const es = new EventSource('/api/events'); es.onmessage = (m) => on(JSON.parse(m.data)); es.onerror = () => { if (!lost) toast('正在重新连接…'); lost = true; }; es.onopen = () => { if (lost) { lost = false; safe(resync)(); } };
/** 从官方软件切回来时，把那边新聊的内容补进来；开着的时候每两分钟也看一次。 */
let syncAt = 0; const pullNew = () => { if (document.hidden || lost || Date.now() - syncAt < 4000) return; syncAt = Date.now(); api('/api/sync', { conv: S.id }).catch(() => {}); if (Date.now() - quotaAt > 120e3) quota('', true); };
const seen = () => { if (!document.hidden && S.id && S.page === 'chat' && fresh()[S.id]) { mark(S.id); side(); } }; addEventListener('focus', seen); document.addEventListener('visibilitychange', seen);
addEventListener('focus', pullNew); document.addEventListener('visibilitychange', pullNew); setInterval(pullNew, 120e3);
safe(boot)().then(loadVoice).then(() => quota());
