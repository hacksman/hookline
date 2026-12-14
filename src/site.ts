/**
 * 网站有两种发布方式：
 * - 默认（pnpm dev / Cloudflare）：网站在根路径 /，有后端，能用 AI 生成话术。
 * - 静态版（pnpm build:pages，放 GitHub Pages）：没有后端，不带 AI 生成；网站在子路径下，比如 /hookline/。
 */
export const STATIC = import.meta.env.MODE === 'pages';

/** 子路径前缀，不带结尾斜杠；网站在根路径时是空串 */
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');

/** 站内路径 → 浏览器地址：加上子路径前缀。外链和 // 开头的地址原样返回 */
export const withBase = (path: string) => (BASE && path.startsWith('/') && !path.startsWith('//') ? BASE + path : path);

/** 浏览器地址 → 站内路径：去掉子路径前缀 */
export const stripBase = (path: string) => (BASE && (path === BASE || path.startsWith(`${BASE}/`)) ? path.slice(BASE.length) || '/' : path);
