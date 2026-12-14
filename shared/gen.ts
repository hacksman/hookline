import type { Script } from './schema';

/** AI 生成话术时，主播填的商品信息 */
export interface GenInput {
  product: string;
  brand: string;
  info: string;
  variants: string;
  skus: string;
  audience: string;
  room: string;
  price: string;
  framework: string;
  extra: string;
}

export const GEN_FIELDS: { key: keyof GenInput; label: string; hint: string; required?: boolean; rows?: number; max: number }[] = [
  { key: 'product', label: '商品名称', hint: '比如：珂卡芙 5cm 牛皮女鞋', required: true, rows: 1, max: 100 },
  { key: 'brand', label: '品牌情况', hint: '品牌方给的资料、门店数量、做了多少年。没有就空着，AI 不会编。', rows: 2, max: 1000 },
  { key: 'info', label: '商品信息', hint: '材质、规格、工艺、卖点，越具体越好。不确定的写“不确定”，会做成开播前确认的选项。', required: true, rows: 5, max: 4000 },
  { key: 'variants', label: '颜色 / 款式', hint: '每行一个，主推的写上“主推”。比如：棕色 主推', rows: 4, max: 1500 },
  { key: 'skus', label: '价格不同的版本', hint: '比如：单里四季款、加绒秋冬款。只有一个版本就空着。', rows: 2, max: 500 },
  { key: 'audience', label: '适合谁、什么场景用', hint: '目标人群、使用场景、季节节日。', rows: 3, max: 2000 },
  { key: 'room', label: '直播间情况', hint: '平台（抖音 / 快手 / 视频号 / 淘宝）、新号还是老号、粉丝多是什么人。', rows: 2, max: 1000 },
  { key: 'price', label: '大概价位', hint: '比如：门店 599，直播间两百左右。只用来把握口吻，具体数字开播前在设置里填。', rows: 1, max: 300 },
  { key: 'extra', label: '其他要求', hint: '口头禅、想重点讲的、不想说的。', rows: 2, max: 2000 },
];

export const FRAMEWORK_MAX = 6000;

export interface GenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

export type GenEvent =
  | { type: 'start'; model: string }
  | { type: 'thinking'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; script: Script; warnings: string[]; usage: GenUsage; seconds: number; model: string }
  | { type: 'error'; message: string };

/** 生成进度：按 JSON 里已经出现的字段判断写到哪了 */
export const PHASES = ['构思整体方案', '商品信息和开播设置', '开场', '款式', '各段话术', '快讲版', '弹幕快答', '违禁词和道具', '检查并保存'] as const;

const MARKS: [number, string][] = [[2, '"hooks"'], [3, '"variants"'], [4, '"stages"'], [5, '"quick"'], [6, '"faq"'], [7, '"avoid"']];

export function progressOf(text: string): { phase: number; names: string[]; live: string } {
  if (!text) return { phase: 0, names: [], live: '' };
  let phase = 1, from = 0;
  for (const [p, m] of MARKS) {
    const i = text.lastIndexOf(m);
    if (i >= 0) { phase = p; from = i; }
  }
  const seg = text.slice(from);
  const names = phase >= 2 && phase <= 4 ? [...seg.matchAll(/"name"\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map(m => m[1]!) : [];
  const xi = text.lastIndexOf('"x":"');
  let live = '';
  if (xi >= 0) {
    const rest = text.slice(xi + 5);
    const end = rest.search(/(?<!\\)"/);
    live = (end >= 0 ? rest.slice(0, end) : rest).replace(/\\n/g, ' ').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return { phase, names, live };
}
