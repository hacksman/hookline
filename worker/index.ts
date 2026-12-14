import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { GenEvent } from '../shared/gen';
import { GenInputZ, GenScript } from '../shared/genschema';
import { normalizeScript } from '../shared/normalize';
import { SYSTEM_PROMPT, userPrompt } from './prompt';

/**
 * Worker 的环境变量（见 cloudflare.config.ts）。这里单独写一份而不用生成的 Env：
 * 生成的 Env 是从配置推断的，配置又引用了这个文件，直接用会循环引用；
 * 另外本地开发没写进 .dev.vars 的密钥是 undefined，这里按可选处理。
 */
interface AppEnv {
  HOOKLINE_MODEL: string;
  HOOKLINE_EFFORT: string;
  ANTHROPIC_API_KEY?: string;
  /** 设置后，生成接口要带 x-hookline-code 请求头 */
  ACCESS_CODE?: string;
  /** 留空直连；要走 Cloudflare AI Gateway 等代理时填 */
  ANTHROPIC_BASE_URL?: string;
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
type Effort = (typeof EFFORTS)[number];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

const enc = new TextEncoder();
function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a), y = enc.encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i]! ^ y[i]!;
  return d === 0;
}

function errorText(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'Claude API Key 无效，请管理员检查 ANTHROPIC_API_KEY。';
  if (e instanceof Anthropic.PermissionDeniedError) return '这个 API Key 没有权限使用所选模型。';
  if (e instanceof Anthropic.RateLimitError) return '请求太频繁或额度不够了，过一会儿再试。';
  if (e instanceof Anthropic.BadRequestError) return `请求被 Claude API 拒绝：${e.message}`;
  if (e instanceof Anthropic.InternalServerError) return 'Claude API 暂时出错，过一会儿再试。';
  if (e instanceof Anthropic.APIError) return `Claude API 出错（${e.status ?? '未知状态'}）：${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return '连不上 Claude API，检查一下网络。';
  return e instanceof Error ? e.message : String(e);
}

async function generate(req: Request, env: AppEnv, ctx: ExecutionContext): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) return json({ error: '服务器还没配置 ANTHROPIC_API_KEY。' }, 503);
  if (env.ACCESS_CODE && !safeEqual(req.headers.get('x-hookline-code') ?? '', env.ACCESS_CODE)) return json({ error: '访问码不对。' }, 401);
  if (Number(req.headers.get('content-length') ?? 0) > 100_000) return json({ error: '内容太长了。' }, 413);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: '请求格式不对。' }, 400);
  }
  const parsed = GenInputZ.safeParse(body);
  if (!parsed.success) return json({ error: `填写的内容有问题：${parsed.error.issues.map(i => i.path.join('.')).join('、')}` }, 400);
  const input = parsed.data;

  const model = env.HOOKLINE_MODEL || 'claude-opus-5-5';
  const effort: Effort = (EFFORTS as readonly string[]).includes(env.HOOKLINE_EFFORT) ? (env.HOOKLINE_EFFORT as Effort) : 'high';

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  let closed = false;
  const send = async (ev: GenEvent) => {
    if (closed) return;
    try {
      await writer.write(enc.encode(`${JSON.stringify(ev)}\n`));
    } catch {
      closed = true;
    }
  };

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, maxRetries: 2, timeout: 20 * 60 * 1000 });
  const started = Date.now();

  const run = async () => {
    const stream = client.beta.messages.stream({
      model,
      max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'],
      // 模型因为安全策略拒答时，由服务端自动换默认的后备模型重试
      fallbacks: 'default',
      thinking: { type: 'adaptive', display: 'summarized' },
      output_config: { effort, format: zodOutputFormat(GenScript) },
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: userPrompt(input) }],
    });

    let text = '', think = '', last = Date.now();
    const flush = async (force = false) => {
      if (!force && Date.now() - last < 150) return;
      last = Date.now();
      if (think) { const t = think; think = ''; await send({ type: 'thinking', text: t }); }
      if (text) { const t = text; text = ''; await send({ type: 'delta', text: t }); }
      if (closed) stream.abort();
    };

    try {
      await send({ type: 'start', model });
      for await (const ev of stream) {
        if (ev.type !== 'content_block_delta') continue;
        if (ev.delta.type === 'text_delta') text += ev.delta.text;
        else if (ev.delta.type === 'thinking_delta') think += ev.delta.thinking;
        await flush();
        if (closed) return;
      }
      await flush(true);
      const msg = await stream.finalMessage();
      if (msg.stop_reason === 'refusal') throw new Error('模型这次拒绝生成，换个说法描述商品再试。');
      if (msg.stop_reason === 'max_tokens') throw new Error('话术太长被截断了。把商品信息写精简一点，或者减少款式数量再试。');
      const out = msg.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('');
      let data: unknown;
      try {
        data = JSON.parse(out);
      } catch {
        throw new Error('模型返回的内容不是完整的 JSON，再试一次。');
      }
      const check = GenScript.safeParse(data);
      const { script, warnings } = normalizeScript(data);
      if (!check.success) warnings.unshift(`有 ${check.error.issues.length} 处格式和约定不完全一致，已经自动修正，建议过一遍。`);
      const u = msg.usage;
      await send({
        type: 'done', script, warnings, model: msg.model,
        usage: { input_tokens: u.input_tokens, output_tokens: u.output_tokens, cache_read_input_tokens: u.cache_read_input_tokens, cache_creation_input_tokens: u.cache_creation_input_tokens },
        seconds: Math.round((Date.now() - started) / 1000),
      });
      console.log(JSON.stringify({ event: 'generated', model: msg.model, product: script.meta.product, seconds: Math.round((Date.now() - started) / 1000), usage: u }));
    } catch (e) {
      if (e instanceof Anthropic.APIUserAbortError || closed) return;
      console.error(JSON.stringify({ event: 'generate_failed', error: String(e) }));
      await send({ type: 'error', message: errorText(e) });
    } finally {
      if (!closed) await writer.close().catch(() => {});
    }
  };

  ctx.waitUntil(run());
  return new Response(readable, {
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  });
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') {
      return json({ ai: !!env.ANTHROPIC_API_KEY, needsCode: !!env.ACCESS_CODE, model: env.HOOKLINE_MODEL || 'claude-opus-5-5' });
    }
    if (url.pathname === '/api/generate') {
      if (req.method !== 'POST') return json({ error: '只支持 POST' }, 405);
      return generate(req, env, ctx);
    }
    return json({ error: 'Not found' }, 404);
  },
} satisfies ExportedHandler<AppEnv>;
