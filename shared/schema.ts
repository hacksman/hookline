/**
 * Hookline 话术数据格式（hookline/script@1）。
 *
 * 一份话术 = 商品信息 + 开播前设置项 + 若干段口播。口播里的 {变量} 在渲染时
 * 替换成设置里填的值或引擎算出的句子；没填的值显示成黄色空格。
 */

/** s 口播 · a 互动（请观众在公屏回应）· d 动作（镜头 / 手上的动作，不念）· n 注意（写给主播，不念） */
export type LineType = 's' | 'a' | 'd' | 'n';

export interface Line {
  /** 改稿时用来存覆盖文本；normalize 会按位置自动补 */
  id: string;
  t: LineType;
  /** 文本，可含 {变量} */
  x: string;
  /** 条件表达式，为真才显示，比如 `运费险 || 七天无理由`、`库存 > 0`、`!anyPerk` */
  when?: string;
  /** 打印版：有条件的句子前面加的小标签，如“属实才说” */
  printTag?: string;
  /** 打印版用这段文字替换 x */
  printText?: string;
  /** 只在打印版出现 */
  printOnly?: boolean;
}

/** 设置面板里的分组 */
export type FieldGroup = 'price' | 'guarantee' | 'perk' | 'detail' | 'optional' | 'broadcast';

export interface FieldOption {
  value: string;
  /** 下拉里显示的文字，默认等于 value */
  label?: string;
  /** “未确认”这类选项：变量按空处理，必填时会提示 */
  unset?: boolean;
  /** 选中这个选项时提供的句子变量，如 { 跟型句: '…' } */
  phrases?: Record<string, string>;
}

export interface Field {
  /** 变量名，也是话术里 {key} 的名字 */
  key: string;
  type: 'number' | 'text' | 'check' | 'select';
  label: string;
  group: FieldGroup;
  /** 话术里空着时，黄色按钮上的字 */
  blank?: string;
  /** “还差 X 项”里显示的短名 */
  short?: string;
  placeholder?: string;
  required?: boolean;
  default?: string | boolean;
  options?: FieldOption[];
  /** select：打印版列“备选说法”时用哪个句子变量 */
  alt?: string;
  /** select：打印版总是列出其他选项的说法（否则只在“未确认”时列） */
  altAlways?: boolean;
  inputMode?: 'decimal' | 'numeric';
}

export interface Hook {
  id: string;
  name: string;
  /** 主打卖点 */
  sell: string;
  /** 适合什么时候用 */
  fit: string;
  /** 用到的心理 */
  lever: string;
  lines: Line[];
}

export interface Variant {
  name: string;
  /** CSS 颜色，或内置花色 `leopard` */
  color: string;
  star?: boolean;
  fit: string[];
  lines: Line[];
  /** 款式图：站内路径（/images/…）或 https 地址；没有就画色块 / 线稿 */
  image?: string;
}

export interface PickItem {
  q: string;
  a: string;
}

export interface Block {
  title?: string;
  /** “解决：…” */
  fix?: string;
  /** 在这里放款式卡片（script.variants） */
  variants?: boolean;
  /** 选择口诀小格子 */
  pick?: PickItem[];
  lines: Line[];
}

export interface Stage {
  id: string;
  name: string;
  goal: string;
  lever: string;
  /** 这一段用开场切换（script.hooks） */
  hooks?: boolean;
  /** 这一段顶部放算账面板 */
  calc?: boolean;
  blocks: Block[];
}

export interface Sku {
  /** 到手价字段的变量名，如 单里价 */
  key: string;
  /** 全称，如 单里四季款 */
  name: string;
  /** 简称，如 单里款 */
  short: string;
}

export interface FaqItem {
  id: string;
  q: string;
  a: string;
}

export interface AvoidRow {
  bad: string;
  good: string;
}

export interface Script {
  schema: 'hookline/script@1';
  id: string;
  meta: {
    /** 商品名，如 珂卡芙 5cm 牛皮鞋 */
    product: string;
    /** 量词：双 / 件 / 瓶 */
    unit: string;
    /** 页头的卖点小标签 */
    specs: string[];
    /** 页头插画：鞋子线稿 / 色块 / 不要 */
    art: 'shoe' | 'swatch' | 'none';
    /** 插画上的标注，如 5cm */
    artBadge?: string;
    /** 页头大图（站内路径或 https 地址）；没有就用款式拼的插画 */
    heroImage?: string;
    /** 退换句里的试用说明，如“收到后在室内干净的地面上试穿，” */
    tryNote?: string;
    /** 观众嫌贵、又没有额外福利时的回答 */
    valueLine: string;
    /** 生成或导入时留给主播的核实提醒 */
    notes?: string[];
  };
  pricing: {
    /** 锚定价的叫法，如 门店价 */
    anchorName: string;
    /** 锚定价输入框的标签 */
    anchorLabel: string;
    skus: Sku[];
    /** 摊到每天：days 天、months 个月；days 为 0 表示不算 */
    usage: { days: number; months: number; basis: string };
  };
  /** 本商品的设置项（福利理由、商品细节等）；标准项由 normalize 补齐 */
  fields: Field[];
  hooks: Hook[];
  variants: Variant[];
  stages: Stage[];
  quick: { goal: string; lever: string; lines: Line[] };
  faq: FaqItem[];
  avoid: AvoidRow[];
  props: string[];
}

/** 每份话术在这台设备上的使用状态 */
export interface ScriptState {
  values: Record<string, string | boolean>;
  hook: string;
  ver: 'full' | 'quick';
  /** 改稿：line id → 新文本 */
  ov: Record<string, string>;
  /** 道具清单勾选 */
  props: Record<string, boolean>;
}
