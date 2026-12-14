import { describe, expect, it } from 'vitest';
import { makeCtx, missing, plain, scanAll, stageText, toText } from '../shared/engine';
import { checkExpr, evalExpr } from '../shared/expr';
import { GenScript } from '../shared/genschema';
import { normalizeScript } from '../shared/normalize';
import sample from '../shared/samples/kekafu.json';
import { defaultState } from '../shared/standard';
import thermos from './fixtures/thermos.gen.json';

describe('条件表达式', () => {
  const vals: Record<string, string | number | boolean> = { 运费险: true, 七天无理由: false, 库存: 0, 尺码: '未确认', 品牌介绍: '' };
  const get = (k: string) => vals[k];
  it.each([
    ['运费险 || 七天无理由', true],
    ['运费险 && 七天无理由', false],
    ['!(库存 > 0)', true],
    ['库存 >= 0 && !品牌介绍', true],
    ["尺码 == '未确认'", true],
    ['尺码 != “未确认”', false],
    ['不存在的项', false],
  ])('%s → %s', (src, want) => expect(evalExpr(src, get)).toBe(want));

  it('报错的表达式按“显示”处理，并能检查出来', () => {
    expect(evalExpr('库存 >', get)).toBe(true);
    expect(checkExpr('库存 >').ok).toBe(false);
    expect(checkExpr('(运费险').ok).toBe(false);
    expect(checkExpr('运费险 || 七天无理由')).toEqual({ ok: true, names: ['运费险', '七天无理由'] });
  });
});

describe('算账', () => {
  const { script } = normalizeScript(sample);
  const ctxOf = (v: Record<string, string>) => {
    const st = defaultState(script);
    Object.assign(st.values, v);
    return makeCtx(script, st.values);
  };
  it('原型里验证过的那组测试价', () => {
    const ctx = ctxOf({ 门店价: '599', 单里价: '199', 加绒价: '219' });
    expect(plain(ctx, '{价格句}{算账句}')).toBe('单里四季款 199 元，加绒秋冬款 219 元——两个版本都不到门店价的一半，一双至少省下 380 元');
    expect(plain(ctx, '{每天句}{奶茶句}')).toBe('一天不到八毛钱，一个月也就 9 块多，还没一杯奶茶贵');
  });
  it('同价、整折、没填', () => {
    expect(plain(ctxOf({ 门店价: '500', 单里价: '300', 加绒价: '300' }), '{价格句}{算账句}')).toBe('单里款、加绒款同价，都是 300 元——相当于打六折，一双直接省下 200 元');
    expect(plain(ctxOf({}), '{价格句}{算账句}')).toBe('单里四季款 【单里款到手价】 元，加绒秋冬款 【加绒款到手价】 元——【折扣（填价后自动算）】');
  });
  it('打印版把没填的折扣换成填空', () => {
    const st = defaultState(script);
    const ctx = makeCtx(script, st.values, { print: true });
    expect(plain(ctx, '{算账句}')).toBe('——相当于打 【几】 折，一双直接省下 【多少】 元');
    expect(plain(ctx, '{每天句}')).toBe('一天不到 【几】 毛钱');
    expect(plain(ctx, '{跟型备选}')).toContain('上面按粗跟写。如果是坡跟，换成');
    expect(plain(ctx, '{大底备选}')).toContain('大底材质确认后');
  });
});

describe('别的品类（AI 生成格式的保温杯）', () => {
  it('格式校验通过，整理后没有警告', () => {
    expect(GenScript.safeParse(thermos).success).toBe(true);
    const { warnings } = normalizeScript(thermos);
    expect(warnings).toEqual([]);
  });
  it('单一价格、按一年摊、用“个”做量词', () => {
    const { script } = normalizeScript(thermos);
    const st = defaultState(script);
    Object.assign(st.values, { 门店价: '199', 到手价: '89', 发货时效: '24', 容量: '500ml' });
    const ctx = makeCtx(script, st.values);
    expect(missing(ctx)).toEqual([]);
    expect(plain(ctx, '{价格句}{算账句}')).toBe('到手价 89 元——不到官方价的一半，一个直接省下 110 元');
    expect(plain(ctx, '{每天句}{奶茶句}')).toBe('一天不到三毛钱，一个月也就 7 块多，还没一杯奶茶贵');
    expect(stageText(ctx, st, script.stages[2]!)).toContain('500ml，出门一整天，一杯就够。');
    expect(toText(ctx, st, 'full')).toContain('【一、场景带入｜开场 A：冬天一口热水】');
    expect(scanAll(ctx, st.ov)).toEqual([]);
  });
  it('容量没确认时提示必填，福利理由没勾时显示提醒', () => {
    const { script } = normalizeScript(thermos);
    const st = defaultState(script);
    const ctx = makeCtx(script, st.values);
    expect(missing(ctx).map(m => m.name)).toEqual(['官方价', '直播间到手价', '发货时效', '容量']);
    expect(stageText(ctx, st, script.stages[1]!)).not.toContain('新号开播');
  });
});

describe('导入容错', () => {
  it('坏条件、未知占位符、重名设置项都会被修正并提示', () => {
    const bad = structuredClone(thermos) as typeof thermos;
    bad.hooks[0]!.lines[0]!.when = '运费险 &&';
    bad.hooks[0]!.lines[1]!.when = '不存在的项';
    bad.hooks[0]!.lines[2]!.x = '看这里 {没定义的变量}';
    bad.fields.push({ ...bad.fields[0]!, key: '价格句' });
    const { script, warnings } = normalizeScript(bad);
    expect(script.hooks[0]!.lines[0]!.when).toBeUndefined();
    expect(script.hooks[0]!.lines[1]!.when).toBeUndefined();
    expect(warnings.join('\n')).toMatch(/写得不对/);
    expect(warnings.join('\n')).toMatch(/没定义的设置项/);
    expect(warnings.join('\n')).toMatch(/\{没定义的变量\}/);
    expect(warnings.join('\n')).toMatch(/内置变量重名/);
  });
  it.each([
    ['/images/a.webp', '/images/a.webp'],
    ['https://cdn.example.com/b.png', 'https://cdn.example.com/b.png'],
    ['javascript:alert(1)', undefined],
    ['data:image/png;base64,xx', undefined],
    ['//evil.example/c.png', undefined],
    ['http://plain.example/d.png', undefined],
  ])('图片地址 %s → %s', (url, want) => {
    const raw = structuredClone(thermos) as typeof thermos & { variants: { image?: string }[] };
    raw.variants[0]!.image = url;
    expect(normalizeScript(raw).script.variants[0]!.image).toBe(want);
  });
  it('不是话术的 JSON 会被拒绝', () => {
    expect(() => normalizeScript({ hello: 1 })).toThrow();
    expect(() => normalizeScript(null)).toThrow();
  });
});
