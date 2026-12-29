// 给三家都接上的外部工具（标准 MCP）：浏览器用微软官方的 Playwright，操作电脑用我们自己的 tools/desk.exe。
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ROOT } from './util.mjs';
import { webAddr } from './web.mjs';

const PW = path.join(ROOT, 'tools/node_modules/@playwright/mcp/cli.js'), DESK = path.join(ROOT, 'tools/desk.exe');
/** 返回 { 名字: { command, args } }。浏览器接到哪由 web.mjs 决定：正在看的对话用窗口右边那块，其余在后台开、不弹窗、用完即删。 */
export function toolServers(cfg, conv) {
  const t = cfg?.tools || {}, o = {}, at = webAddr(conv);
  if (t.browser && fs.existsSync(PW)) o.browser = { command: process.execPath, args: [PW, ...(at ? ['--cdp-endpoint', at] : ['--browser', 'msedge', '--headless', '--isolated']), '--output-dir', path.join(DATA, 'browser')] };
  if (t.desk && process.platform === 'win32' && fs.existsSync(DESK)) o.desk = { command: DESK, args: [] };
  return o;
}
