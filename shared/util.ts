/** 把输入框里的值读成正数；读不出来或不大于 0 都算 0 */
export const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, ''));
  return n > 0 ? n : 0;
};

/** 最多保留两位小数，去掉多余的 0 */
export const fmt = (n: number): string => String(Math.round(n * 100) / 100);

const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** 0–10 转中文数字，超出范围原样输出 */
export const cn = (n: number): string => CN[n] ?? String(n);

/** 量词前的“两”：两个版本、两双 */
export const cnCount = (n: number): string => (n === 2 ? '两' : cn(n));

export const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

/** 去掉首尾空白和句尾标点，方便嵌进句子中间 */
export const trimP = (s: unknown): string =>
  String(s ?? '').trim().replace(/[。！!，,；;、\s]+$/, '');

/** 统计念出来的字数：汉字、数字、字母 */
export const chars = (s: string): number => (s.match(/[一-鿿\dA-Za-z]/g) || []).length;

export const mmss = (s: number): string => (s >= 60 ? `${Math.floor(s / 60)} 分 ${s % 60} 秒` : `${s} 秒`);
