// 命令行版 Claude 没有“列步骤”的工具，这里用官方的 MCP 扩展方式补一个：它只负责把步骤报给界面，不做别的事。
import readline from 'node:readline';
const out = (id, result, error) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...(error ? { error } : { result }) }) + '\n');
const TOOL = { name: 'update_plan', description: '把任务步骤显示给用户看。要动手做三步以上的任务时，开始前列出全部步骤，之后每完成一步就再调用一次，每次都传完整列表，同一时间只有一步是 in_progress。聊天、问答、写作讨论和一两步就能做完的事不要用。', inputSchema: { type: 'object', properties: { steps: { type: 'array', items: { type: 'object', properties: { text: { type: 'string', description: '不超过 15 个字' }, status: { type: 'string', enum: ['pending', 'in_progress', 'completed'] } }, required: ['text', 'status'] } } }, required: ['steps'] }, annotations: { readOnlyHint: true }, _meta: { 'anthropic/alwaysLoad': true } };
readline.createInterface({ input: process.stdin }).on('line', (l) => {
  let m; try { m = JSON.parse(l); } catch { return; } if (m.id === undefined) return;
  if (m.method === 'initialize') out(m.id, { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'switchboard', version: '1' } });
  else if (m.method === 'tools/list') out(m.id, { tools: [TOOL] }); else if (m.method === 'tools/call') out(m.id, { content: [{ type: 'text', text: 'ok' }] }); else if (m.method === 'ping') out(m.id, {}); else out(m.id, null, { code: -32601, message: 'not found' });
}).on('close', () => process.exit(0));
