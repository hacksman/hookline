/**
 * 和原型页面（prototype/kekafu-live-script.html）逐字对比（话术内容用 tests/fixtures/kekafu-v1.json，示例话术以后可以改写，这里只验证引擎）：
 * 同样的设置值下，新引擎导出的完整版、快讲版、每一段、弹幕快答、
 * 估算时长、必填提示、违禁词自检，都要和原型一模一样。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { makeCtx, missing, plain, scanAll, secs, stageLines, stageText, toText } from '../shared/engine';
import { normalizeScript } from '../shared/normalize';
import type { ScriptState } from '../shared/schema';
import sample from './fixtures/kekafu-v1.json';
import { defaultState } from '../shared/standard';

const html = readFileSync(fileURLToPath(new URL('../prototype/kekafu-live-script.html', import.meta.url)), 'utf8');
const start = html.indexOf('const $ = ');
const end = html.indexOf('let tt;');
const code = html.slice(start, end) + `
globalThis.__T = {
  S, DEF, HOOKS, STAGES, QUICK, FAQ,
  set(values, h, o) { Object.assign(S, DEF, values); hook = h; ov = o; K = computeK(); },
  toText, stageText, scanAll, missing, secs, stageLines, plain, tx,
};`;

type Orig = {
  S: Record<string, unknown>;
  STAGES: { id: string }[];
  QUICK: unknown[];
  FAQ: { q: string; x: string }[];
  set(values: Record<string, unknown>, hook: string, ov: Record<string, string>): void;
  toText(v: string): string;
  stageText(st: unknown): string;
  scanAll(): [string, string, string[]][];
  missing(): string[];
  secs(ls: unknown[]): number;
  stageLines(st: unknown): unknown[];
  plain(t: string): string;
};

const sandbox: Record<string, unknown> = { document: {}, console };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const O = sandbox.__T as Orig;

/** 原型的设置项名 → 新引擎的变量名 */
const KEYMAP: Record<string, string> = {
  store: '门店价', p1: '单里价', p2: '加绒价', link: '链接号', ship: '发货时效', size: '尺码', heel: '跟型', leather: '皮料',
  sole: '大底', lining: '单里', pNew: '新号开播', pIn: '当季款', pYear: '年末宠粉', pSold: '讲销量', soldDays: '销量天数',
  soldNum: '销量', gFreight: '运费险', g7: '七天无理由', gReal: '正品保障', stock: '库存', extra: '额外福利', brand: '品牌介绍',
  mall: '商场价位', call: '称呼', rate: '语速',
};

/** 新引擎有意改进的地方：“二块多钱”“二毛钱”改成“两块多钱”“两毛钱” */
const fixOrig = (s: string) => s.replace(/也就二块多钱/g, '也就两块多钱').replace(/一天二毛钱/g, '一天两毛钱').replace(/不到二毛钱/g, '不到两毛钱');

const { script } = normalizeScript(sample);

const CASES: Record<string, Record<string, unknown>> = {
  默认: {},
  测试价全勾: { store: '599', p1: '199', p2: '219', ship: '48', size: '标准码', pNew: true, pIn: true, pYear: true, pSold: true, soldDays: '3', soldNum: '2000', stock: '50', extra: '拍两双再减 20 元。', brand: '专注真皮女鞋 20 年', gReal: true, call: '宝宝们', rate: '6' },
  同价坡跟: { store: '399', p1: '199', p2: '199', ship: '24', size: '偏小', heel: '坡跟', sole: '橡胶', lining: '羊皮', leather: '头层牛皮', gFreight: false, gReal: true },
  不打折: { store: '199', p1: '199', p2: '259', ship: '72', size: '偏大', heel: '细跟', sole: '牛筋', lining: '超纤' },
  只填一个价: { store: '500', p1: '260', mall: '', link: '3' },
  每天两块多: { store: '900', p1: '650', p2: '650', g7: false, gFreight: false },
  每天两毛: { store: '200', p1: '60', p2: '45', stock: '0' },
  整折: { store: '500', p1: '300', p2: '' , sole: 'TPR', lining: '猪皮' },
};

describe('和原型逐字一致', () => {
  for (const [name, vals] of Object.entries(CASES)) {
    for (const hook of ['A', 'C', 'F']) {
      it(`${name} · 开场 ${hook}`, () => {
        const ov: Record<string, string> = name === '测试价全勾' ? { 'hA-1': '改过的一句：最好的鞋。', 's2-0-4': '门店挂牌价，{门店价} 元一双，吊牌给大家看。' } : {};
        const origOv: Record<string, string> = name === '测试价全勾' ? { hA1: '改过的一句：最好的鞋。', 's2-4': '门店挂牌价，{门店价} 元一双，吊牌给大家看。' } : {};
        O.set(vals, hook, origOv);

        const st: ScriptState = { ...defaultState(script), hook, ov };
        for (const [k, v] of Object.entries(vals)) st.values[KEYMAP[k]!] = v as string | boolean;
        const ctx = makeCtx(script, st.values);

        expect(toText(ctx, st, 'full')).toBe(fixOrig(O.toText('full')));
        expect(toText(ctx, st, 'quick')).toBe(fixOrig(O.toText('quick')));
        script.stages.forEach((stg, i) => {
          expect(stageText(ctx, st, stg)).toBe(fixOrig(O.stageText(O.STAGES[i])));
          expect(secs(ctx, stageLines(ctx, stg, hook), ov)).toBe(O.secs(O.stageLines(O.STAGES[i])));
        });
        expect(stageText(ctx, st, 'quick')).toBe(fixOrig(O.stageText({ id: 'quick', blocks: [{ lines: O.QUICK }] })));
        script.faq.forEach((f, i) => expect(plain(ctx, f.a)).toBe(fixOrig(O.plain(O.FAQ[i]!.x))));
        expect(missing(ctx).map(m => m.name)).toEqual(O.missing());
        expect(scanAll(ctx, ov).map(h => [h.where, h.word])).toEqual(O.scanAll().map(h => [h[0], h[1]]));
      });
    }
  }
});
