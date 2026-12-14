import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' };

/**
 * `pnpm dev`：正常开发，Claude API Key 写在 .dev.vars。
 * `pnpm dev:mock`：mode 为 mock，接本地模拟的 Claude API（scripts/mock-claude.mjs），不花钱。
 */
export default defineConfig(ctx => {
  const mock = ctx.mode === 'mock';
  return {
    worker: {
      name: 'hookline',
      compatibilityDate: '2026-12-01',
      compatibilityFlags: ['nodejs_compat'],
      entrypoint,
      // 页面是单页应用；/api/* 先进 Worker
      assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*'] },
      observability: { enabled: true },
      env: {
        HOOKLINE_MODEL: bindings.text('claude-opus-5-5'),
        HOOKLINE_EFFORT: bindings.text('high'),
        // 留空直连 Claude API；要走 Cloudflare AI Gateway 时填它的地址
        ANTHROPIC_BASE_URL: bindings.text(mock ? 'http://127.0.0.1:5300' : ''),
        // 密钥：本地写 .dev.vars，线上用 `pnpm exec cf workers secrets put <名字>`。部署时会检查有没有设置
        ANTHROPIC_API_KEY: mock ? bindings.text('sk-ant-mock') : bindings.secret(),
        // 生成接口的访问码：线上用的是你的 API Key，必须设一个，再告诉要用的人
        ACCESS_CODE: mock ? bindings.text('') : bindings.secret(),
      },
    },
  };
});
