import { z } from 'zod/v4';
import { FRAMEWORK_MAX, GEN_FIELDS, type GenInput } from './gen';

/**
 * AI 输出格式。Claude 结构化输出限制“可选字段总数 ≤ 24”，所以这里全部必填：
 * 没有的值用空字符串、false 或空数组。normalize.fromGenerated 负责转成标准格式。
 */

const Line = z.object({
  t: z.enum(['s', 'a', 'd', 'n']).describe('s 口播；a 互动（请观众扣 1、打公屏）；d 镜头/手上动作（不念）；n 写给主播的注意事项（不念）'),
  x: z.string().describe('这一句的文字，可以用 {变量}'),
  when: z.string().describe('显示条件表达式，没有条件写空字符串'),
  printTag: z.string().describe('有 when 的口播句在打印版前面的小标签，如“属实才说”“已开通才说”；没有写空字符串'),
});

const Phrase = z.object({ name: z.string().describe('句子变量名，如 跟型句'), text: z.string() });

const Option = z.object({
  value: z.string(),
  label: z.string().describe('下拉里显示的文字，和 value 一样就写空字符串'),
  unset: z.boolean().describe('是不是“未确认”选项'),
  phrases: z.array(Phrase).describe('选中这个选项时提供的句子变量；同一个设置项的每个选项要提供同一组变量名'),
});

const Field = z.object({
  key: z.string().describe('变量名（中文，不带空格），话术里用 {key} 引用，条件里直接写 key'),
  type: z.enum(['number', 'text', 'check', 'select']),
  label: z.string().describe('设置面板里的标签'),
  group: z.enum(['perk', 'detail', 'optional']).describe('perk 福利理由；detail 拿实物确认的商品细节；optional 选填'),
  blank: z.string().describe('话术里没填时黄色空格上显示的字，没有写空字符串'),
  short: z.string().describe('“还差 X 项”里的短名，没有写空字符串'),
  placeholder: z.string(),
  required: z.boolean(),
  defaultValue: z.string().describe('默认值；check 写 "true"/"false"；select 写某个选项的 value；没有写空字符串'),
  options: z.array(Option).describe('select 的选项，第一个是默认；非 select 写 []'),
  alt: z.string().describe('select：打印版列备选说法时用哪个句子变量；不需要写空字符串'),
  altAlways: z.boolean(),
});

const Hook = z.object({
  id: z.string().describe('A、B、C…'),
  name: z.string().describe('四到六个字的场景名'),
  sell: z.string().describe('主打卖点'),
  fit: z.string().describe('适合什么时候用'),
  lever: z.string().describe('用到的心理，如“痛点共鸣 → 想象用上的感觉”'),
  lines: z.array(Line),
});

const Variant = z.object({
  name: z.string(),
  color: z.string().describe('#RRGGBB 色值；豹纹写 leopard'),
  star: z.boolean().describe('是否主推'),
  fit: z.array(z.string()).describe('适合谁，3–4 个短标签'),
  lines: z.array(Line),
});

const Block = z.object({
  title: z.string().describe('小标题，可含 {变量}；没有写空字符串'),
  fix: z.string().describe('这一块帮观众解决什么，如“闷脚 · 磨脚”；没有写空字符串'),
  variants: z.boolean().describe('true 表示在这里放全部款式卡片（lines 写 []）'),
  pick: z.array(z.object({ q: z.string(), a: z.string() })).describe('选择口诀小格子，如 {q:"第一双、不知道选", a:"棕色"}；没有写 []'),
  lines: z.array(Line),
});

const Stage = z.object({
  id: z.string().describe('s1、s2…'),
  name: z.string(),
  goal: z.string().describe('这一段要达到什么，一两句'),
  lever: z.string().describe('用到的心理，用“ · ”分隔'),
  hooks: z.boolean().describe('true 表示这一段放开场（只能有一段，blocks 写 []）'),
  calc: z.boolean().describe('true 表示这一段顶部放算账面板（报价那一段）'),
  blocks: z.array(Block),
});

export const GenScript = z.object({
  product: z.string().describe('商品名，简洁，如“珂卡芙 5cm 牛皮鞋”'),
  unit: z.string().describe('量词：双、件、瓶、盒…'),
  specs: z.array(z.string()).describe('页头卖点小标签，3–5 个'),
  art: z.enum(['shoe', 'swatch', 'none']).describe('鞋类用 shoe，有颜色款式用 swatch，否则 none'),
  artBadge: z.string().describe('插画上的标注，如 5cm；没有写空字符串'),
  tryNote: z.string().describe('退换说明里的试用提示，如“收到后在室内干净的地面上试穿，”（以逗号结尾）；没有写空字符串'),
  valueLine: z.string().describe('观众嫌贵、又没有额外福利时的一句回答'),
  notes: z.array(z.string()).describe('给主播的开播前核实提醒，3–6 条'),
  anchorName: z.string().describe('锚定价的叫法，如 门店价、专柜价、官方价'),
  anchorLabel: z.string().describe('锚定价输入框标签，如“门店 / 专柜挂牌价（元）”'),
  skus: z.array(z.object({ key: z.string(), name: z.string(), short: z.string() })).describe('价格不同的版本；只有一个版本就写一个，如 {key:"到手价", name:"直播间", short:"直播间"}'),
  usage: z.object({ days: z.number(), months: z.number(), basis: z.string() }).describe('摊到每天：使用多少天、多少个月、说法；不适合摊的商品 days 写 0'),
  fields: z.array(Field),
  hooks: z.array(Hook),
  variants: z.array(Variant),
  stages: z.array(Stage),
  quick: z.object({ goal: z.string(), lever: z.string(), lines: z.array(Line) }),
  faq: z.array(z.object({ q: z.string(), a: z.string() })),
  avoid: z.array(z.object({ bad: z.string(), good: z.string() })),
  props: z.array(z.string()),
});

export type GenScriptT = z.infer<typeof GenScript>;

const lim = (n: number) => z.string().max(n).default('');

export const GenInputZ = z.object({
  ...Object.fromEntries(GEN_FIELDS.map(f => [f.key, f.required ? z.string().trim().min(1).max(f.max) : lim(f.max)])),
  framework: z.string().trim().min(1).max(FRAMEWORK_MAX),
}) as unknown as z.ZodType<GenInput>;
