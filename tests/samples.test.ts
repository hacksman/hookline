/**
 * 内置示例话术的质量闸门：shared/samples/ 下的每份 JSON 都要
 * 1. 整理后零警告（占位符、条件表达式、设置项都对得上）
 * 2. 全部口播过违禁词自检（不管福利理由、保障怎么勾）
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { makeCtx, scanAll, toText } from '../shared/engine';
import { normalizeScript } from '../shared/normalize';
import { allFields, defaultState } from '../shared/standard';

const dir = fileURLToPath(new URL('../shared/samples/', import.meta.url));
const files = readdirSync(dir).filter(f => f.endsWith('.json'));

describe.each(files)('示例话术 %s', file => {
  const raw = JSON.parse(readFileSync(dir + file, 'utf8'));
  const { script, warnings } = normalizeScript(raw);

  it('整理后没有警告', () => {
    expect(warnings).toEqual([]);
  });

  it('所有开关组合下都没有风险词', () => {
    const checks = allFields(script).filter(f => f.type === 'check').map(f => f.key);
    for (const on of [false, true]) {
      const st = defaultState(script);
      for (const k of checks) st.values[k] = on;
      const ctx = makeCtx(script, st.values);
      expect(scanAll(ctx, {}).map(h => `${h.where}：${h.word}`)).toEqual([]);
    }
  });

  it('每个开场都能导出完整文本', () => {
    for (const h of script.hooks) {
      const st = { ...defaultState(script), hook: h.id };
      const text = toText(makeCtx(script, st.values), st, 'full');
      expect(text.length).toBeGreaterThan(500);
    }
  });
});
