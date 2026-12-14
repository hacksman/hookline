import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { describe, expect, it } from 'vitest';
import { GenScript, GenInputZ } from '../shared/genschema';
import { normalizeScript, toGenerated } from '../shared/normalize';
import sample from '../shared/samples/kekafu.json';

type Node = Record<string, unknown>;

/** 结构化输出的硬限制：可选字段 ≤ 24、联合类型 ≤ 16、对象必须 additionalProperties:false */
function audit(schema: unknown) {
  let optional = 0, unions = 0;
  const open: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    const o = n as Node;
    if (o.type === 'object' && o.properties) {
      const req = new Set((o.required as string[]) ?? []);
      for (const k of Object.keys(o.properties as Node)) if (!req.has(k)) optional++;
      if (o.additionalProperties !== false) open.push(Object.keys(o.properties as Node).join(','));
    }
    if (o.anyOf || Array.isArray(o.type)) unions++;
    Object.values(o).forEach(walk);
  };
  walk(schema);
  return { optional, unions, open };
}

describe('AI 输出格式', () => {
  it('满足结构化输出的复杂度限制', () => {
    const f = zodOutputFormat(GenScript) as unknown as { schema: unknown };
    const a = audit(f.schema);
    expect(a.optional).toBe(0);
    expect(a.unions).toBeLessThanOrEqual(16);
    expect(a.open).toEqual([]);
  });

  it('示例话术能转成 AI 格式并通过校验，再转回来内容不丢', () => {
    const { script } = normalizeScript(sample);
    const gen = toGenerated(script);
    const parsed = GenScript.safeParse(gen);
    expect(parsed.success, JSON.stringify(parsed.error?.issues?.slice(0, 3))).toBe(true);
    const back = normalizeScript(gen);
    expect(back.warnings).toEqual([]);
    const strip = (s: typeof script) => JSON.stringify({ ...s, id: '', meta: { ...s.meta } });
    // 打印版专用的替换文字、图片不进 AI 格式，其余应一致
    const dropPrint = (s: typeof script) => JSON.parse(strip(s), (k, v) => (k === 'printText' || k === 'inputMode' || k === 'image' || k === 'heroImage' ? undefined : v));
    expect(dropPrint(back.script)).toEqual(dropPrint(script));
  });

  it('输入校验：必填项和长度', () => {
    expect(GenInputZ.safeParse({ product: '', info: 'x', framework: 'y' }).success).toBe(false);
    const ok = GenInputZ.safeParse({ product: '一双鞋', info: '牛皮', framework: '框架' });
    expect(ok.success).toBe(true);
    expect(ok.data?.brand).toBe('');
    expect(GenInputZ.safeParse({ product: '鞋', info: 'x'.repeat(5000), framework: 'y' }).success).toBe(false);
  });
});
