import type { Field, FieldGroup, Script, ScriptState } from './schema';

export const GROUPS: { id: FieldGroup; title: string }[] = [
  { id: 'price', title: '价格（必填，只填真实价格）' },
  { id: 'guarantee', title: '保障（只勾店铺已开通的）' },
  { id: 'perk', title: '福利理由（只勾真实的，没勾的句子自动隐藏）' },
  { id: 'detail', title: '商品细节（拿着实物确认）' },
  { id: 'optional', title: '选填' },
  { id: 'broadcast', title: '播出' },
];

/** 引擎认识的标准变量名 */
export const STD = {
  anchor: '门店价',
  link: '链接号',
  ship: '发货时效',
  freight: '运费险',
  seven: '七天无理由',
  genuine: '正品保障',
  extra: '额外福利',
  stock: '库存',
  brand: '品牌介绍',
  mall: '商场价位',
  call: '称呼',
  rate: '语速',
} as const;

/** 引擎算出来的句子变量（模板里可以直接用） */
export const COMPUTED_PHRASES = ['价格句', '算账句', '每天句', '奶茶句', '退换句', '保障短句', '福利答', '节日句', '生肖句'] as const;
/** 引擎算出来、可能为空的值变量 */
export const COMPUTED_VALUES = ['折扣', '每天', '退换'] as const;
/** 条件表达式里可以用的内置判断 */
export const BUILTIN_FLAGS = ['anyPerk', 'hasDiscount', 'noDiscount', 'hasPrices'] as const;

/** 每份话术都有的设置项。话术自己的 fields 里出现同名 key 时，用话术里的定义替换 */
export function standardFields(s: Pick<Script, 'pricing' | 'meta'>): Field[] {
  const u = s.meta.unit || '件';
  return [
    { key: STD.anchor, type: 'number', group: 'price', label: s.pricing.anchorLabel || `${s.pricing.anchorName}（元）`, blank: s.pricing.anchorName, placeholder: '吊牌价或门店价签上的价', required: true, inputMode: 'decimal' },
    ...s.pricing.skus.map((k): Field => ({ key: k.key, type: 'number', group: 'price', label: `${k.name}到手价`, blank: `${k.short}到手价`, required: true, inputMode: 'decimal' })),
    { key: STD.link, type: 'text', group: 'price', label: '链接号', blank: '链接号', default: '1', inputMode: 'numeric' },
    { key: STD.ship, type: 'number', group: 'price', label: '发货时效（小时）', blank: '发货时效', required: true, inputMode: 'numeric' },
    { key: STD.freight, type: 'check', group: 'guarantee', label: '运费险', default: true },
    { key: STD.seven, type: 'check', group: 'guarantee', label: '7 天无理由退换', default: true },
    { key: STD.genuine, type: 'check', group: 'guarantee', label: '正品保障', default: false },
    { key: STD.extra, type: 'text', group: 'optional', label: '额外福利', blank: '额外福利', placeholder: `如：拍两${u}再减 20 元` },
    { key: STD.stock, type: 'number', group: 'optional', label: `本轮库存（${u}）`, blank: '本轮库存', inputMode: 'numeric' },
    { key: STD.brand, type: 'text', group: 'optional', label: '品牌一句话（按品牌方资料）', blank: '品牌一句话', placeholder: '如：专注某个品类 X 年' },
    { key: STD.mall, type: 'text', group: 'optional', label: '商场同类价位', blank: '商场同类价位' },
    { key: STD.call, type: 'select', group: 'broadcast', label: '怎么称呼观众', default: '姐妹们', options: ['姐妹们', '宝宝们', '家人们', '宝子们'].map(value => ({ value })) },
    { key: STD.rate, type: 'select', group: 'broadcast', label: '语速（字 / 秒）', default: '5', options: ['4', '5', '6'].map(value => ({ value })) },
  ];
}

/** 标准项 + 话术自己的设置项，按分组排好 */
export function allFields(s: Pick<Script, 'pricing' | 'meta' | 'fields'>): Field[] {
  const own = new Map(s.fields.map(f => [f.key, f]));
  const std = standardFields(s).map(f => own.get(f.key) ?? f);
  const stdKeys = new Set(std.map(f => f.key));
  const merged = [...std, ...s.fields.filter(f => !stdKeys.has(f.key))];
  return GROUPS.flatMap(g => merged.filter(f => f.group === g.id));
}

export function fieldDefault(f: Field): string | boolean {
  if (f.type === 'check') return f.default === true;
  if (f.type === 'select') {
    const d = typeof f.default === 'string' ? f.default : '';
    return f.options?.some(o => o.value === d) ? d : (f.options?.[0]?.value ?? '');
  }
  return typeof f.default === 'string' ? f.default : '';
}

export function defaultState(s: Script): ScriptState {
  const values: ScriptState['values'] = {};
  for (const f of allFields(s)) values[f.key] = fieldDefault(f);
  return { values, hook: s.hooks[0]?.id ?? '', ver: 'full', ov: {}, props: {} };
}

/** 朋友给的原始框架，新建话术时默认带上，可以改 */
export const DEFAULT_FRAMEWORK = `用（在 xx 场景下，穿 / 用这个产品，有什么感受）开场：用产品的大卖点 / 最大特点，也可以是用户的最大痛点，先把消费者带入进来，产生对产品的兴趣。可以结合品牌价值、产品对比、生活需求、人性心理等。
用户产生兴趣后，加入价格对比：比如专柜正常多少钱，今天直播间新号开播 / 几天卖了多少件 / 门店新款等理由，营造福利感，今天有多么划算（埋下一个价格钩子）。
然后开始塑造产品品质，按产品最关键的四个维度（比如鞋子是鞋面、跟高、鞋底、内里）分别讲：为什么用这个材料，和别人家有什么不一样，这个材料的好处是什么，能帮用户解决什么问题。多站在用户角度思考，真心为他解决问题。
最后：这么好的东西，你们喜欢的点好关注，我们要上车了。
把颜色 / 款式给用户过一遍：分别说出每个颜色怎么选、适合谁、用起来什么感受。
上车前再次对比产品价值：门店的价格、别的品牌的价格、别的直播间同类型的价格（利用产品最大的特点，比如材质 / 款式），提一下消费保障、运费险等。
多站在用户角度，为用户思考问题，帮他们解决问题。`;
