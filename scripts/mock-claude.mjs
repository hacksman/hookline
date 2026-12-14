/**
 * 本地模拟的 Claude Messages API（流式）。`pnpm dev:mock` 会自动启动它。
 * 不管输入什么，都按真实的 SSE 事件格式返回 tests/fixtures/thermos.gen.json 这份话术，
 * 用来不花钱地调试“AI 生成”页面。商品信息里写 MOCK401 模拟 Key 无效，写 MOCKBAD 模拟格式有问题。
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const fixture = JSON.parse(readFileSync(new URL('../tests/fixtures/thermos.gen.json', import.meta.url), 'utf8'));
const LOG = process.env.MOCK_CLAUDE_LOG;
const PORT = Number(process.env.MOCK_CLAUDE_PORT || 5300);
const sse = (res, type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  const j = body ? JSON.parse(body) : {};
  const user = JSON.stringify(j.messages ?? []);
  if (LOG) appendFileSync(LOG, JSON.stringify({
    path: req.url, beta: req.headers['anthropic-beta'], key: (req.headers['x-api-key'] || '').slice(0, 7), auth: (req.headers.authorization || '').slice(0, 13), headers: Object.keys(req.headers).sort().join(','), model: j.model, max_tokens: j.max_tokens,
    stream: j.stream, thinking: j.thinking, effort: j.output_config?.effort, format: j.output_config?.format?.type, schemaBytes: JSON.stringify(j.output_config?.format?.schema ?? {}).length,
    fallbacks: j.fallbacks, systemCache: j.system?.[0]?.cache_control, systemChars: j.system?.[0]?.text?.length, userChars: user.length,
  }) + '\n');
  if (user.includes('MOCK401')) {
    res.writeHead(401, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));
  }
  const out = structuredClone(fixture);
  if (user.includes('MOCKBAD')) out.hooks[0].lines[0].when = '运费险 &&';
  const text = JSON.stringify(out);
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'request-id': 'req_mock' });
  sse(res, 'message_start', { message: { id: 'msg_mock', type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1800, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 21000 } } });
  sse(res, 'content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
  for (const t of ['Reading the product info and framework. ', 'Planning three hooks: winter mornings, parents with kids, office. ', 'Then pricing hook, product shaping, colors, and the close.']) {
    sse(res, 'content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: t } });
    await sleep(400);
  }
  sse(res, 'content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'mock-signature' } });
  sse(res, 'content_block_stop', { index: 0 });
  sse(res, 'content_block_start', { index: 1, content_block: { type: 'text', text: '' } });
  const n = 60;
  for (let i = 0; i < n; i++) {
    sse(res, 'content_block_delta', { index: 1, delta: { type: 'text_delta', text: text.slice(Math.floor((i * text.length) / n), Math.floor(((i + 1) * text.length) / n)) } });
    await sleep(70);
  }
  sse(res, 'content_block_stop', { index: 1 });
  sse(res, 'message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 5200 } });
  sse(res, 'message_stop', {});
  res.end();
}).listen(PORT, '127.0.0.1', () => console.log(`模拟 Claude API：http://127.0.0.1:${PORT}`));
