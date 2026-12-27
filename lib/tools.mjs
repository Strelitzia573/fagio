// 给三家都接上的外部工具（标准 MCP）：浏览器用微软官方的 Playwright，操作电脑用我们自己的 tools/desk.exe。
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ROOT } from './util.mjs';

const PW = path.join(ROOT, 'tools/node_modules/@playwright/mcp/cli.js'), DESK = path.join(ROOT, 'tools/desk.exe');
/** 返回 { 名字: { command, args } }。浏览器在后台开、不弹窗，每段对话各用各的，关掉就不留登录和记录。 */
export function toolServers(cfg) {
  const t = cfg?.tools || {}, o = {};
  if (t.browser && fs.existsSync(PW)) o.browser = { command: process.execPath, args: [PW, '--browser', 'msedge', '--headless', '--isolated', '--output-dir', path.join(DATA, 'browser')] };
  if (t.desk && process.platform === 'win32' && fs.existsSync(DESK)) o.desk = { command: DESK, args: [] };
  return o;
}
