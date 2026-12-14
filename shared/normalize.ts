import { checkExpr } from './expr';
import { COMMON_AVOID } from './risk';
import type { AvoidRow, Block, FaqItem, Field, FieldGroup, FieldOption, Hook, Line, LineType, PickItem, Script, Sku, Stage, Variant } from './schema';
import { allFields, BUILTIN_FLAGS, COMPUTED_PHRASES, COMPUTED_VALUES, STD } from './standard';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : d);
const arr = <T = Any>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const bool = (v: unknown) => v === true || v === 'true';
const numv = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : parseFloat(String(v)) || d);

const LINE_TYPES: LineType[] = ['s', 'a', 'd', 'n'];
const GROUPS: FieldGroup[] = ['price', 'guarantee', 'perk', 'detail', 'optional', 'broadcast'];
const COLOR_RX = /^(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|leopard|[a-z]{3,20})$/i;
/** 图片地址只收站内绝对路径和 https，不收 javascript: / data: 等 */
const imageUrl = (v: unknown): string | undefined => {
  const u = str(v);
  return /^\/(?!\/)[\w./%-]+$/.test(u) || /^https:\/\/[^\s"'<>]+$/.test(u) ? u : undefined;
};

export class ScriptError extends Error {}

export interface Normalized {
  script: Script;
  warnings: string[];
}

/** 把导入的 JSON / AI 生成的结果整理成一份能用的话术；尽量修，修不了的记到 warnings */
export function normalizeScript(raw: unknown): Normalized {
  if (!raw || typeof raw !== 'object') throw new ScriptError('不是一份话术数据');
  const r = raw as Any;
  if (r.schema === 'hookline/export@1' && r.script) return normalizeScript(r.script);
  if (r.schema !== 'hookline/script@1' && typeof r.product === 'string') return normalizeScript(fromGenerated(r));
  const warnings: string[] = [];
  const warn = (m: string) => { if (!warnings.includes(m)) warnings.push(m); };

  const m = r.meta ?? {};
  const product = str(m.product) || str(r.product);
  if (!product) throw new ScriptError('缺少商品名');
  const meta: Script['meta'] = {
    product,
    unit: str(m.unit) || '件',
    specs: arr(m.specs).map(x => str(x)).filter(Boolean).slice(0, 12),
    art: ['shoe', 'swatch', 'none'].includes(m.art) ? m.art : 'swatch',
    valueLine: str(m.valueLine) || '这个价格已经很实在了，东西到手你自己比一比，就知道值不值。',
  };
  if (str(m.artBadge)) meta.artBadge = str(m.artBadge);
  const hero = imageUrl(m.heroImage);
  if (hero) meta.heroImage = hero;
  if (typeof m.tryNote === 'string' && m.tryNote.trim()) meta.tryNote = m.tryNote.trim();
  const notes = arr(m.notes).map(x => str(x)).filter(Boolean);
  if (notes.length) meta.notes = notes;

  const p = r.pricing ?? {};
  const anchorName = str(p.anchorName) || '门店价';
  const reserved = new Set<string>([...COMPUTED_PHRASES, ...COMPUTED_VALUES, ...BUILTIN_FLAGS, '几折', '省多少', '几毛']);
  const stdKeys = new Set<string>(Object.values(STD));
  const skus: Sku[] = [];
  for (const k of arr(p.skus)) {
    const key = str(k?.key), name = str(k?.name);
    if (!key || !name || reserved.has(key) || stdKeys.has(key) || skus.some(x => x.key === key)) { if (key || name) warn(`跳过了一个版本价格：${key || name}`); continue; }
    skus.push({ key, name, short: str(k?.short) || name });
  }
  if (!skus.length) skus.push({ key: '到手价', name: '直播间', short: '直播间' });
  const u = p.usage ?? {};
  const pricing: Script['pricing'] = {
    anchorName,
    anchorLabel: str(p.anchorLabel) || `${anchorName}（元）`,
    skus,
    usage: { days: Math.max(0, Math.round(numv(u.days))), months: Math.max(0, Math.round(numv(u.months))), basis: str(u.basis) },
  };

  const skuKeys = new Set(skus.map(k => k.key));
  const fields: Field[] = [];
  for (const f of arr(r.fields)) {
    const key = str(f?.key), label = str(f?.label) || key;
    if (!key) continue;
    if (reserved.has(key) || skuKeys.has(key) || fields.some(x => x.key === key)) { warn(`设置项“${key}”和内置变量重名，已跳过`); continue; }
    if (/[{}\s]/.test(key)) { warn(`设置项“${key}”的名字里不能有空格或花括号，已跳过`); continue; }
    let type: Field['type'] = ['number', 'text', 'check', 'select'].includes(f.type) ? f.type : 'text';
    const options: FieldOption[] = arr(f.options).map((o): FieldOption | null => {
      const value = str(o?.value);
      if (!value) return null;
      const opt: FieldOption = { value };
      if (str(o.label) && str(o.label) !== value) opt.label = str(o.label);
      if (bool(o.unset)) opt.unset = true;
      const ph: Record<string, string> = {};
      if (Array.isArray(o.phrases)) for (const x of o.phrases) { if (str(x?.name)) ph[str(x.name)] = String(x.text ?? ''); }
      else if (o.phrases && typeof o.phrases === 'object') for (const [k, v] of Object.entries(o.phrases)) ph[k] = String(v ?? '');
      if (Object.keys(ph).length) opt.phrases = ph;
      return opt;
    }).filter((o): o is FieldOption => !!o);
    if (type === 'select' && !options.length) { type = 'text'; warn(`下拉项“${label}”没有选项，改成了文本`); }
    const field: Field = { key, type, label, group: GROUPS.includes(f.group) ? f.group : 'detail' };
    for (const k of ['blank', 'short', 'placeholder'] as const) if (str(f[k])) field[k] = str(f[k]);
    if (bool(f.required)) field.required = true;
    if (type === 'check') { if (bool(f.default)) field.default = true; }
    else if (str(f.default)) field.default = str(f.default);
    if (type === 'select') {
      field.options = options;
      if (str(f.alt)) field.alt = str(f.alt);
      if (bool(f.altAlways)) field.altAlways = true;
    }
    if (f.inputMode === 'decimal' || f.inputMode === 'numeric') field.inputMode = f.inputMode;
    fields.push(field);
  }

  const draft = { meta, pricing, fields } as Script;
  const known = new Set<string>([...allFields(draft).map(f => f.key), ...BUILTIN_FLAGS]);
  const usedIds = new Set<string>();
  const line = (l: Any, id: string): Line | null => {
    const x = typeof l?.x === 'string' ? l.x.trim() : '';
    if (!x) return null;
    const out: Line = { id: '', t: LINE_TYPES.includes(l.t) ? l.t : 's', x };
    let lid = str(l.id) || id;
    if (usedIds.has(lid)) { let i = 2; while (usedIds.has(`${lid}~${i}`)) i++; lid = `${lid}~${i}`; }
    usedIds.add(lid);
    out.id = lid;
    const w = str(l.when);
    if (w) {
      const c = checkExpr(w);
      if (!c.ok) warn(`条件“${w}”写得不对（${c.error}），这句改成一直显示`);
      else if (c.names.some(n => !known.has(n))) warn(`条件“${w}”里有没定义的设置项：${c.names.filter(n => !known.has(n)).join('、')}，这句改成一直显示`);
      else out.when = w;
    }
    if (str(l.printTag)) out.printTag = str(l.printTag);
    if (str(l.printText)) out.printText = str(l.printText);
    if (bool(l.printOnly)) out.printOnly = true;
    return out;
  };
  const lines = (ls: unknown, prefix: string) => arr(ls).map((l, i) => line(l, `${prefix}${i}`)).filter((l): l is Line => !!l);

  const hooks: Hook[] = [];
  arr(r.hooks).forEach((h, i) => {
    let id = str(h?.id) || String.fromCharCode(65 + i);
    if (hooks.some(x => x.id === id)) id = `${id}${i}`;
    const ls = lines(h?.lines, `h${id}-`);
    if (!ls.length) return;
    hooks.push({ id, name: str(h.name) || `开场 ${id}`, sell: str(h.sell), fit: str(h.fit), lever: str(h.lever), lines: ls });
  });

  const variants: Variant[] = arr(r.variants).map((v, i): Variant | null => {
    const name = str(v?.name);
    if (!name) return null;
    let color = str(v.color);
    if (!COLOR_RX.test(color)) { if (color) warn(`颜色“${name}”的色值“${color}”认不出来，先用了灰色`); color = '#B9AFA4'; }
    return { name, color, star: bool(v.star) || undefined, fit: arr(v.fit).map(x => str(x)).filter(Boolean), lines: lines(v.lines, `v${i}-`), image: imageUrl(v.image) };
  }).filter((v): v is Variant => !!v);
  variants.forEach(v => { if (!v.star) delete v.star; if (!v.image) delete v.image; });

  const stages: Stage[] = [];
  arr(r.stages).forEach((st, i) => {
    let id = str(st?.id) || `s${i + 1}`;
    if (stages.some(x => x.id === id) || ['quick', 'faq', 'words', 'setup'].includes(id)) id = `s${i + 1}x`;
    const blocks: Block[] = arr(st?.blocks).map((b, bi): Block | null => {
      const out: Block = { lines: lines(b?.lines, `${id}-${bi}-`) };
      if (str(b?.title)) out.title = str(b.title);
      if (str(b?.fix)) out.fix = str(b.fix);
      if (bool(b?.variants)) out.variants = true;
      const pick: PickItem[] = arr(b?.pick).map(x => ({ q: str(x?.q), a: str(x?.a) })).filter(x => x.q && x.a);
      if (pick.length) out.pick = pick;
      return out.lines.length || out.variants || out.pick ? out : null;
    }).filter((b): b is Block => !!b);
    const stage: Stage = { id, name: str(st?.name) || `第 ${i + 1} 段`, goal: str(st?.goal), lever: str(st?.lever), blocks };
    if (bool(st?.hooks)) stage.hooks = true;
    if (bool(st?.calc)) stage.calc = true;
    if (stage.blocks.length || stage.hooks) stages.push(stage);
  });
  const hookStages = stages.filter(s => s.hooks);
  if (hooks.length && !hookStages.length) {
    stages.unshift({ id: 'open', name: '场景带入', goal: '先说观众的难受，再让观众想象用上的感觉。', lever: '共鸣 · 想象', hooks: true, blocks: [] });
    warn('没有找到放开场的段落，自动加在了最前面');
  }
  hookStages.slice(1).forEach(s => { delete s.hooks; });
  if (!hooks.length) stages.forEach(s => { delete s.hooks; });
  if (variants.length && !stages.some(s => s.blocks.some(b => b.variants))) warn('款式没有放进任何段落，话术里不会显示款式卡片');
  if (!stages.length) throw new ScriptError('话术里没有任何段落');

  const q = r.quick ?? {};
  const quick = { goal: str(q.goal) || '流量突然涨、新人一下进来很多的时候用：卖点、款式、价格一口气讲完，直接上链接。', lever: str(q.lever) || '承接流量 · 快速成交', lines: lines(q.lines, 'q-') };

  const faq: FaqItem[] = arr(r.faq).map((f, i) => ({ id: str(f?.id) || `f${i}`, q: str(f?.q), a: str(f?.a) || str(f?.x) })).filter(f => f.q && f.a);
  const avoidRows: AvoidRow[] = arr(r.avoid).map(a => (Array.isArray(a) ? { bad: str(a[0]), good: str(a[1]) } : { bad: str(a?.bad), good: str(a?.good) })).filter(a => a.bad && a.good);
  const avoid = avoidRows.length ? avoidRows : COMMON_AVOID;
  const props = arr(r.props).map(x => str(x)).filter(Boolean);

  const script: Script = {
    schema: 'hookline/script@1',
    id: /^[\w-]{1,40}$/.test(str(r.id)) ? str(r.id) : newId(),
    meta, pricing, fields, hooks, variants, stages, quick, faq, avoid, props,
  };

  // 占位符检查：话术里用到、但设置项和引擎都提供不了的 {变量}
  const provided = new Set<string>([
    ...allFields(script).map(f => f.key), ...COMPUTED_PHRASES, ...COMPUTED_VALUES,
    ...allFields(script).flatMap(f => (f.options ?? []).flatMap(o => Object.keys(o.phrases ?? {}))),
    ...allFields(script).filter(f => f.alt).map(f => `${f.key}备选`),
  ]);
  const texts = [
    ...hooks.flatMap(h => h.lines), ...variants.flatMap(v => v.lines), ...stages.flatMap(s => s.blocks.flatMap(b => b.lines)), ...quick.lines,
  ].flatMap(l => [l.x, l.printText ?? '']).concat(faq.map(f => f.a), stages.flatMap(s => s.blocks.map(b => b.title ?? '')), allFields(script).flatMap(f => (f.options ?? []).flatMap(o => Object.values(o.phrases ?? {}))));
  const unknown = new Set<string>();
  for (const t of texts) for (const mm of t.matchAll(/\{([^{}]+)\}/g)) if (!provided.has(mm[1]!)) unknown.add(mm[1]!);
  if (unknown.size) warn(`话术里有设置项提供不了的占位符：${[...unknown].map(k => `{${k}}`).join('、')}，会原样显示`);

  return { script, warnings };
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID().slice(0, 8);
  return Math.random().toString(36).slice(2, 10);
}

/* ---------- AI 生成格式 ⇄ 标准格式 ---------- */

/**
 * AI 输出用的扁平格式：结构化输出要求可选字段尽量少，所以所有字段都必填，
 * 没有的值用空字符串 / false / [] 表示；phrases 用数组。
 */
export function fromGenerated(g: Any): Any {
  const opt = (s: unknown) => (typeof s === 'string' && s.trim() ? s.trim() : undefined);
  const ln = (l: Any) => ({ t: l?.t, x: l?.x, when: opt(l?.when), printTag: opt(l?.printTag) });
  return {
    schema: 'hookline/script@1',
    meta: {
      product: g.product, unit: g.unit, specs: g.specs, art: g.art, artBadge: opt(g.artBadge),
      tryNote: opt(g.tryNote), valueLine: g.valueLine, notes: g.notes,
    },
    pricing: { anchorName: g.anchorName, anchorLabel: g.anchorLabel, skus: g.skus, usage: g.usage },
    fields: arr(g.fields).map(f => ({
      key: f.key, type: f.type, label: f.label, group: f.group, blank: opt(f.blank), short: opt(f.short), placeholder: opt(f.placeholder),
      required: f.required, default: f.type === 'check' ? f.defaultValue === 'true' : opt(f.defaultValue),
      options: arr(f.options).map(o => ({ value: o.value, label: opt(o.label), unset: o.unset, phrases: o.phrases })),
      alt: opt(f.alt), altAlways: f.altAlways,
    })),
    hooks: arr(g.hooks).map(h => ({ ...h, lines: arr(h.lines).map(ln) })),
    variants: arr(g.variants).map(v => ({ ...v, lines: arr(v.lines).map(ln) })),
    stages: arr(g.stages).map(s => ({
      ...s,
      blocks: arr(s.blocks).map(b => ({ title: opt(b.title), fix: opt(b.fix), variants: b.variants, pick: b.pick, lines: arr(b.lines).map(ln) })),
    })),
    quick: { goal: g.quick?.goal, lever: g.quick?.lever, lines: arr(g.quick?.lines).map(ln) },
    faq: g.faq,
    avoid: g.avoid,
    props: g.props,
  };
}

/** 标准格式 → AI 格式（给模型看的示例用） */
export function toGenerated(s: Script): Any {
  const ln = (l: Line) => ({ t: l.t, x: l.printOnly ? '' : l.x, when: l.when ?? '', printTag: l.printTag ?? '' });
  const lns = (ls: Line[]) => ls.filter(l => !l.printOnly).map(ln);
  return {
    product: s.meta.product, unit: s.meta.unit, specs: s.meta.specs, art: s.meta.art, artBadge: s.meta.artBadge ?? '',
    tryNote: s.meta.tryNote ?? '', valueLine: s.meta.valueLine, notes: s.meta.notes ?? [],
    anchorName: s.pricing.anchorName, anchorLabel: s.pricing.anchorLabel, skus: s.pricing.skus, usage: s.pricing.usage,
    fields: s.fields.map(f => ({
      key: f.key, type: f.type, label: f.label, group: f.group, blank: f.blank ?? '', short: f.short ?? '', placeholder: f.placeholder ?? '',
      required: !!f.required, defaultValue: f.type === 'check' ? String(f.default === true) : typeof f.default === 'string' ? f.default : '',
      options: (f.options ?? []).map(o => ({ value: o.value, label: o.label ?? '', unset: !!o.unset, phrases: Object.entries(o.phrases ?? {}).map(([name, text]) => ({ name, text })) })),
      alt: f.alt ?? '', altAlways: !!f.altAlways,
    })),
    hooks: s.hooks.map(h => ({ id: h.id, name: h.name, sell: h.sell, fit: h.fit, lever: h.lever, lines: lns(h.lines) })),
    variants: s.variants.map(v => ({ name: v.name, color: v.color, star: !!v.star, fit: v.fit, lines: lns(v.lines) })),
    stages: s.stages.map(st => ({
      id: st.id, name: st.name, goal: st.goal, lever: st.lever, hooks: !!st.hooks, calc: !!st.calc,
      blocks: st.blocks.map(b => ({ title: b.title ?? '', fix: b.fix ?? '', variants: !!b.variants, pick: b.pick ?? [], lines: lns(b.lines) })),
    })),
    quick: { goal: s.quick.goal, lever: s.quick.lever, lines: lns(s.quick.lines) },
    faq: s.faq.map(f => ({ q: f.q, a: f.a })),
    avoid: s.avoid,
    props: s.props,
  };
}
