import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** GitHub Pages 遇到找不到的路径会返回 404.html：复制一份 index.html 过去，刷新 /s/xxx 这类地址也能打开 */
function spaFallback(): Plugin {
  let outDir = '';
  return {
    name: 'hookline:spa-404',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      copyFileSync(resolve(outDir, 'index.html'), resolve(outDir, '404.html'));
    },
  };
}

/** 网站所在的子路径，比如 /hookline/。CI 里由 PAGES_BASE 传入，本地默认 /hookline/ */
function pagesBase() {
  const name = (process.env.PAGES_BASE ?? '/hookline/').replace(/^\/+|\/+$/g, '');
  return name ? `/${name}/` : '/';
}

export default defineConfig(({ mode }) => {
  // 静态版（pnpm build:pages）：只有前端，不带 Worker 后端，输出到 dist/
  if (mode === 'pages') {
    return {
      base: pagesBase(),
      plugins: [react(), spaFallback()],
      build: { outDir: 'dist', emptyOutDir: true },
    };
  }
  return { plugins: [react(), cloudflare()] };
});
