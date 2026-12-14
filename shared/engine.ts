import { evalExpr, type Value } from './expr';
import { RX, riskOf } from './risk';
import type { Block, Field, Hook, Line, Script, ScriptState, Stage, Variant } from './schema';
import { allFields, STD } from './standard';
import { chars, cn, cnCount, fmt, near, num, trimP } from './util';

/* ---------- 日期相关的句子 ---------- */

/** 春节日期（月份从 0 开始） */
const CNY: Record<number, [number, number]> = {
  2026: [1, 17], 2027: [1, 6], 2028: [0, 26], 2029: [1, 13], 2030: [1, 3],
  2031: [0, 23], 2032: [1, 11], 2033: [0, 31], 2034: [1, 19], 2035: [1, 8],
};
const cny = (y: number): Date | null => {
  const t = CNY[y];
  return t ? new Date(y, t[0], t[1]) : null;
};

export function season(now: Date): string {
  const y = now.getFullYear(), m = now.getMonth(), today = new Date(y, m, now.getDate());
  if (m === 11) return now.getDate() < 25 ? '马上圣诞、元旦，接着就过年了' : '马上元旦，接着就过年了';
  const c = cny(y);
  if (c && today < c) return '马上就过年了';
  if (c && (today.getTime() - c.getTime()) / 864e5 <= 15) return '正是过年走亲戚的时候';
  return '逢年过节、约会聚会都用得上';
}

export function zodiac(now: Date): string {
  const y = now.getFullYear(), today = new Date(y, now.getMonth(), now.getDate()), c = cny(y);
  let ty = y, coming = false;
  if (c && today < c) coming = true;
  else if (now.getMonth() === 11) { ty = y + 1; coming = true; }
  const an = '鼠牛虎兔龙蛇马羊猴鸡狗猪'[((ty - 2020) % 12 + 12) % 12];
  const yrs = [48, 36, 24].map(n => String(ty - n).slice(2)).join('、');
  return `${coming ? `马上就是${an}年了` : `今年是${an}年`}，${yrs} 年属${an}的，老一辈讲究本命年穿点红，图个喜庆、好彩头。`;
}

/* ---------- 上下文：把设置值变成变量 ---------- */

export interface Calc {
  /** 折扣说法，如“相当于打三折” */
  d: string;
  save: number;
  multi: boolean;
  /** 每天成本，如“不到八毛钱” */
  per?: string;
}

export interface Ctx {
  script: Script;
  fields: Field[];
  fieldMap: Map<string, Field>;
  values: ScriptState['values'];
  print: boolean;
  /** 值变量：null 表示没填，渲染成空格 */
  V: Record<string, string | null>;
  /** 句子变量：展开后再替换 */
  T: Record<string, string>;
  calc: Calc | null;
  anchor: number;
  prices: number[];
  labels: Record<string, string>;
  get: (name: string) => Value;
}

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function selectedOption(f: Field, v: unknown) {
  return f.options?.find(o => o.value === v) ?? f.options?.[0];
}

export function makeCtx(script: Script, values: ScriptState['values'], opts: { print?: boolean; now?: Date } = {}): Ctx {
  const print = !!opts.print, now = opts.now ?? new Date();
  const fields = allFields(script);
  const fieldMap = new Map(fields.map(f => [f.key, f]));
  const { pricing, meta } = script;
  const unit = meta.unit || '件';
  const anchorName = pricing.anchorName || '门店价';
  const val = (k: string) => values[k];

  const V: Record<string, string | null> = Object.create(null);
  const T: Record<string, string> = Object.create(null);
  const labels: Record<string, string> = Object.create(null);

  for (const f of fields) {
    const v = val(f.key);
    labels[f.key] = f.blank || f.short || f.label;
    if (f.type === 'number') V[f.key] = num(v) ? fmt(num(v)) : null;
    else if (f.type === 'text') V[f.key] = trimP(v) || null;
    else if (f.type === 'select') {
      const o = selectedOption(f, v);
      V[f.key] = !o || o.unset ? null : o.value;
      for (const [k, p] of Object.entries(o?.phrases ?? {})) T[k] = p;
    }
  }
  V[STD.call] = String(val(STD.call) || '') || '姐妹们';
  V['折扣'] = null; V['每天'] = null; V['退换'] = null;
  Object.assign(labels, { 折扣: '折扣（填价后自动算）', 每天: '每天成本（填价后自动算）', 退换: '退换政策（勾选保障）' });

  // 打印版“备选说法”：上面按哪个选项写的，换成别的选项该怎么说
  for (const f of fields) {
    if (f.type !== 'select' || !f.alt) continue;
    const o = selectedOption(f, val(f.key));
    const others = (f.options ?? []).filter(x => x !== o && !x.unset && x.phrases?.[f.alt!]);
    let t = '';
    if (o?.unset && others.length) t = `${f.short || f.label}确认后，把“${trimP(o.phrases?.[f.alt] ?? '')}”换成对应的说法：${others.map(x => `${x.value}——“${trimP(x.phrases![f.alt!])}”`).join('；')}。`;
    else if (o && f.altAlways && others.length) t = `上面按${o.value}写。${others.map(x => `如果是${x.value}，换成：“${x.phrases![f.alt!]}”`).join('；')}`;
    T[`${f.key}备选`] = t;
  }

  T['节日句'] = print ? '从现在到过年，节日一个接一个' : season(now);
  T['生肖句'] = zodiac(now);

  const anchor = num(val(STD.anchor));
  const skus = pricing.skus;
  const prices = skus.map(k => num(val(k.key)));
  const set = prices.filter(p => p > 0);
  if (skus.length === 1) T['价格句'] = `到手价 {${skus[0]!.key}} 元`;
  else if (skus.length > 1 && set.length === skus.length && set.every(p => p === set[0])) T['价格句'] = `${skus.map(k => k.short).join('、')}同价，都是 {${skus[0]!.key}} 元`;
  else T['价格句'] = skus.map(k => `${k.name} {${k.key}} 元`).join('，');

  const multi = set.length >= 2 && !set.every(p => p === set[0]);
  const base = set.length ? Math.max(...set) : 0;
  let calc: Calc | null = null;
  if (anchor && base && base < anchor) {
    const r = base / anchor, z = r * 10, zi = Math.round(z);
    let d = r < 0.5 ? `不到${anchorName}的一半` : near(z, zi) ? `相当于打${cn(zi)}折` : `不到${cn(Math.ceil(z))}折`;
    if (multi) d = `${cnCount(set.length)}个版本都${d}`;
    T['算账句'] = `——${d}，一${unit}${multi ? '至少' : '直接'}省下 ${fmt(anchor - base)} 元`;
    calc = { d, save: anchor - base, multi };
  } else if (anchor && base) T['算账句'] = '';
  else T['算账句'] = print ? `——相当于打 {几折} 折，一${unit}直接省下 {省多少} 元` : '——{折扣}';

  const { days, months } = pricing.usage;
  if (base && days > 0) {
    const per = base / days, z = per * 10, zi = Math.round(z), fl = Math.floor(per);
    T['每天句'] = per >= 1
      ? (near(per, Math.round(per)) ? `一天 ${Math.round(per)} 块钱` : `一天也就${fl <= 10 ? cnCount(fl) : ` ${fl} `}块多钱`)
      : z > 9 ? '一天不到一块钱' : near(z, zi) ? `一天${cnCount(zi)}毛钱` : `一天不到${cnCount(Math.ceil(z))}毛钱`;
    const mo = months > 0 ? base / months : Infinity;
    T['奶茶句'] = mo < 15 ? `，一个月也就${mo < 1 ? '不到一块钱' : near(mo, Math.round(mo)) ? ` ${Math.round(mo)} 块` : ` ${Math.floor(mo)} 块多`}，还没一杯奶茶贵` : '';
    if (calc) calc.per = T['每天句'].replace(/^一天/, '');
  } else if (days > 0) {
    T['每天句'] = print ? '一天不到 {几毛} 毛钱' : '{每天}';
    T['奶茶句'] = '';
  } else { T['每天句'] = ''; T['奶茶句'] = ''; }

  const freight = !!val(STD.freight), seven = !!val(STD.seven);
  const g = [seven && '支持 7 天无理由退换', freight && '下单送运费险'].filter(Boolean);
  T['退换句'] = g.length ? `${g.join('，')}。${meta.tryNote ?? ''}不影响二次销售就能退${freight ? '，退货的运费有运费险兜着' : ''}。` : '{退换}';
  T['保障短句'] = freight && seven ? '送运费险、支持 7 天无理由，不合适退回来，运费也不用你出。' : seven ? '支持 7 天无理由，不合适可以退。' : freight ? '下单送运费险，不合适退回来，运费不用你出。' : '';
  T['福利答'] = V[STD.extra] ? `另外今天还有：{${STD.extra}}。` : meta.valueLine;

  if (print) {
    V['几折'] = null; V['省多少'] = null; V['几毛'] = null;
    Object.assign(labels, { 几折: '几', 省多少: '多少', 几毛: '几' });
  }

  const perkKeys = fields.filter(f => f.group === 'perk' && f.type === 'check').map(f => f.key);
  const flags: Record<string, boolean> = {
    anyPerk: perkKeys.some(k => !!val(k)),
    hasPrices: !!anchor && !!base,
    hasDiscount: !!calc,
    noDiscount: !!anchor && !!base && base >= anchor,
  };
  const get = (name: string): Value => {
    if (own(flags, name)) return flags[name];
    const f = fieldMap.get(name);
    if (!f) return undefined;
    const v = val(name);
    if (f.type === 'check') return !!v;
    if (f.type === 'number') return num(v);
    if (f.type === 'select') return String(v ?? '');
    return trimP(v);
  };

  return { script, fields, fieldMap, values, print, V, T, calc, anchor, prices, labels, get };
}

/* ---------- 模板展开 ---------- */

export type Part = { s: string; v?: undefined; b?: undefined } | { s: string; v: true; b?: undefined } | { b: string; s?: undefined; v?: undefined };

export function expand(ctx: Ctx, tpl: string): string {
  let s = String(tpl);
  for (let i = 0; i < 3; i++) s = s.replace(/\{([^{}]+)\}/g, (m, k: string) => (own(ctx.T, k) ? ctx.T[k]! : m));
  return s;
}

export function parts(ctx: Ctx, tpl: string): Part[] {
  const out: Part[] = [], s = expand(ctx, tpl), re = /\{([^{}]+)\}/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ s: s.slice(last, m.index) });
    const k = m[1]!;
    if (own(ctx.V, k)) out.push(ctx.V[k] === null ? { b: k } : { v: true, s: String(ctx.V[k]) });
    else out.push({ s: m[0] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ s: s.slice(last) });
  return out;
}

export const label = (ctx: Ctx, k: string) => ctx.labels[k] ?? k;

export const plain = (ctx: Ctx, tpl: string) => parts(ctx, tpl).map(p => (p.b !== undefined ? `【${label(ctx, p.b)}】` : p.s)).join('');

/** 点空格时该跳到哪个设置项 */
export function blankTarget(ctx: Ctx, k: string): string | null {
  if (k === '折扣' || k === '每天') {
    const miss = [STD.anchor, ...ctx.script.pricing.skus.map(s => s.key)].find(key => !num(ctx.values[key]));
    return miss ?? STD.anchor;
  }
  if (k === '退换') return STD.seven;
  return ctx.fieldMap.has(k) ? k : null;
}

/* ---------- 句子 ---------- */

export const spoken = (l: Line) => l.t === 's' || l.t === 'a';
export const tx = (l: Line, ov: ScriptState['ov']) => ov[l.id] ?? l.x;
export const vis = (ctx: Ctx, l: Line) => !l.printOnly && (!l.when || evalExpr(l.when, ctx.get));
/** 打印版：有条件的口播都印出来并带标签，有条件的提醒不印 */
export const pvis = (l: Line) => !!l.printOnly || !l.when || l.t !== 'n';
export const printTag = (l: Line) => (l.when && l.t !== 'n' && !l.printOnly ? l.printTag || '视情况说' : '');

export const TAG: Record<string, string> = { a: '互动', d: '动作', n: '注意' };

export interface ViewBlock extends Block {
  variant?: Variant;
}

export const hookOf = (s: Script, id: string): Hook | undefined => s.hooks.find(h => h.id === id) ?? s.hooks[0];

/** 把“开场”“款式卡片”展开成普通段落 */
export function blocksOf(s: Script, st: Stage, hookId: string): ViewBlock[] {
  if (st.hooks) return [{ lines: hookOf(s, hookId)?.lines ?? [] }];
  return st.blocks.flatMap((b): ViewBlock[] => (b.variants ? s.variants.map(v => ({ title: v.name, variant: v, lines: v.lines })) : [b]));
}

export const stageLines = (ctx: Ctx, st: Stage, hookId: string) => blocksOf(ctx.script, st, hookId).flatMap(b => b.lines).filter(l => vis(ctx, l));

export const rateOf = (ctx: Ctx) => num(ctx.values[STD.rate]) || 5;

export const secs = (ctx: Ctx, ls: Line[], ov: ScriptState['ov']) =>
  Math.round(ls.filter(spoken).reduce((n, l) => n + chars(plain(ctx, tx(l, ov))), 0) / rateOf(ctx));

export const stageNo = (s: Script, st: Stage) => cn(s.stages.indexOf(st) + 1);

/* ---------- 纯文本：复制、提词器 ---------- */

export type SeqItem = { h: string } | { sub: string } | Line;

export function seq(ctx: Ctx, st: ScriptState, ver: 'full' | 'quick'): SeqItem[] {
  const s = ctx.script, o: SeqItem[] = [];
  const push = (ls: Line[]) => ls.filter(l => vis(ctx, l)).forEach(l => o.push(l));
  if (ver === 'quick') { o.push({ h: '快讲版' }); push(s.quick.lines); return o; }
  for (const stg of s.stages) {
    const hk = stg.hooks ? hookOf(s, st.hook) : null;
    o.push({ h: `${stageNo(s, stg)}、${stg.name}${hk ? `｜开场 ${hk.id}：${hk.name}` : ''}` });
    for (const b of blocksOf(s, stg, st.hook)) {
      if (b.title) o.push({ sub: plain(ctx, b.title) + (b.variant?.star ? '（主推）' : '') });
      push(b.lines);
    }
  }
  return o;
}

export const lineText = (ctx: Ctx, l: Line, ov: ScriptState['ov']) => (l.t === 'a' ? '【互动】' : l.t === 'd' ? '【动作】' : '') + plain(ctx, tx(l, ov));

export function toText(ctx: Ctx, st: ScriptState, ver: 'full' | 'quick'): string {
  const out = [`${ctx.script.meta.product}直播话术（${ver === 'quick' ? '快讲版' : '完整版'}）`];
  for (const it of seq(ctx, st, ver)) {
    if ('h' in it) out.push('', `【${it.h}】`);
    else if ('sub' in it) out.push(`· ${it.sub}`);
    else if (it.t !== 'n') out.push(lineText(ctx, it, st.ov));
  }
  return out.join('\n');
}

export function stageText(ctx: Ctx, st: ScriptState, stg: Stage | 'quick'): string {
  const s = ctx.script, out: string[] = [];
  const bl: ViewBlock[] = stg === 'quick' ? [{ lines: s.quick.lines }] : blocksOf(s, stg, st.hook);
  if (stg !== 'quick' && stg.hooks) { const h = hookOf(s, st.hook); if (h) out.push(`开场 ${h.id}：${h.name}`); }
  for (const b of bl) {
    if (b.title) out.push(`· ${plain(ctx, b.title)}`);
    b.lines.filter(l => vis(ctx, l) && l.t !== 'n').forEach(l => out.push(lineText(ctx, l, st.ov)));
  }
  return out.join('\n');
}

/* ---------- 自检 ---------- */

export interface ScanHit {
  where: string;
  word: string;
  cat: string;
  tip: string;
}

/** 扫一遍全部口播（含改稿和填的内容） */
export function scanAll(ctx: Ctx, ov: ScriptState['ov']): ScanHit[] {
  const s = ctx.script, hits: ScanHit[] = [];
  const scan = (where: string, ls: Line[]) => ls.filter(spoken).forEach(l => {
    for (const m of plain(ctx, tx(l, ov)).matchAll(RX)) hits.push({ where, word: m[0], ...riskOf(m[0]) });
  });
  s.hooks.forEach(h => scan(`开场 ${h.id}`, h.lines));
  s.stages.filter(st => !st.hooks).forEach(st => st.blocks.forEach(b => {
    if (b.variants) s.variants.forEach(v => scan(`${st.name} · ${v.name}`, v.lines.filter(l => vis(ctx, l))));
    else scan(st.name, b.lines.filter(l => vis(ctx, l)));
  }));
  scan('快讲版', s.quick.lines.filter(l => vis(ctx, l)));
  s.faq.forEach(f => scan(`弹幕快答 · ${f.q}`, [{ id: f.id, t: 's', x: f.a }]));
  return hits;
}

/** 必填但还没填的项 */
export function missing(ctx: Ctx): { key: string; name: string }[] {
  return ctx.fields.filter(f => {
    if (!f.required) return false;
    const v = ctx.values[f.key];
    if (f.type === 'number') return !num(v);
    if (f.type === 'select') { const o = selectedOption(f, v); return !o || !!o.unset; }
    if (f.type === 'text') return !trimP(v);
    return false;
  }).map(f => ({ key: f.key, name: f.short || f.blank || f.label }));
}

/** 打印版自动补的提醒：算账方法、商品细节的备选说法 */
export function printExtras(ctx: Ctx, b: ViewBlock, st: Stage): Line[] {
  const out: Line[] = [];
  const text = b.lines.map(l => l.x).join('\n');
  for (const f of ctx.fields) {
    if (f.type === 'select' && f.alt && text.includes(`{${f.alt}}`)) out.push({ id: `px-${f.key}`, t: 'n', x: `{${f.key}备选}`, printOnly: true });
  }
  const { pricing } = ctx.script;
  if (st.calc && /\{(每天句|算账句)\}/.test(text)) {
    const an = pricing.anchorName || '门店价', u = pricing.usage;
    out.push({
      id: `px-calc-${st.id}`, t: 'n', printOnly: true,
      x: `算账方法：到手价 ÷ ${an} × 10 = 几折，不到五折就说“不到${an}的一半”；省下 = ${an} − 到手价${pricing.skus.length > 1 ? '，几款价格不同按贵的算，说“至少省下”' : ''}${u.days > 0 ? `；每天成本 = 到手价 ÷ ${u.days}（${u.basis}）` : ''}。`,
    });
  }
  return out;
}
