/**
 * 话术里“这句什么时候说”的条件表达式。
 *
 * 支持：变量名（可以是中文）、数字、字符串、true/false、括号、
 * ! && || 和 > >= < <= == !=。例如：
 *   运费险 || 七天无理由
 *   库存 > 0
 *   !anyPerk
 *   尺码 == '未确认'
 *
 * 只做求值，不执行任何代码，导入的 JSON 和 AI 生成的话术都可以放心用。
 */

export type Value = string | number | boolean | null | undefined;

type Node =
  | { k: 'lit'; v: Value }
  | { k: 'id'; name: string }
  | { k: 'not'; a: Node }
  | { k: 'and' | 'or'; a: Node; b: Node }
  | { k: 'cmp'; op: string; a: Node; b: Node };

type Tok = { t: 'num' | 'str' | 'id' | 'op' | 'eof'; v: string };

export class ExprError extends Error {}

const QUOTES: Record<string, string> = { "'": "'", '"': '"', '“': '”', '‘': '’', '「': '」' };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) { i++; continue; }
    const two = src.slice(i, i + 3);
    const op = ['===', '!=='].includes(two) ? two : ['&&', '||', '>=', '<=', '==', '!='].includes(src.slice(i, i + 2)) ? src.slice(i, i + 2) : '()!<>'.includes(c) ? c : '';
    if (op) { out.push({ t: 'op', v: op === '===' ? '==' : op === '!==' ? '!=' : op }); i += op.length; continue; }
    if (QUOTES[c]) {
      const end = src.indexOf(QUOTES[c]!, i + 1);
      if (end < 0) throw new ExprError('引号没有闭合');
      out.push({ t: 'str', v: src.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    const n = /^\d+(?:\.\d+)?/.exec(src.slice(i));
    if (n) { out.push({ t: 'num', v: n[0] }); i += n[0].length; continue; }
    const id = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(i));
    if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
    throw new ExprError(`看不懂的字符“${c}”`);
  }
  out.push({ t: 'eof', v: '' });
  return out;
}

function parse(src: string): Node {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p]!;
  const isOp = (v: string) => peek().t === 'op' && peek().v === v;
  const eat = (v: string) => {
    if (!isOp(v)) throw new ExprError(`这里应该是“${v}”`);
    p++;
  };
  const atom = (): Node => {
    const t = peek();
    if (t.t === 'num') { p++; return { k: 'lit', v: parseFloat(t.v) }; }
    if (t.t === 'str') { p++; return { k: 'lit', v: t.v }; }
    if (t.t === 'id') {
      p++;
      if (t.v === 'true') return { k: 'lit', v: true };
      if (t.v === 'false') return { k: 'lit', v: false };
      return { k: 'id', name: t.v };
    }
    if (isOp('(')) { p++; const e = or(); eat(')'); return e; }
    throw new ExprError(t.t === 'eof' ? '表达式不完整' : `这里不该出现“${t.v}”`);
  };
  const cmp = (): Node => {
    const a = atom();
    const t = peek();
    if (t.t === 'op' && ['>', '>=', '<', '<=', '==', '!='].includes(t.v)) {
      p++;
      return { k: 'cmp', op: t.v, a, b: atom() };
    }
    return a;
  };
  const not = (): Node => (isOp('!') ? (p++, { k: 'not', a: not() }) : cmp());
  const and = (): Node => {
    let a = not();
    while (isOp('&&')) { p++; a = { k: 'and', a, b: not() }; }
    return a;
  };
  const or = (): Node => {
    let a = and();
    while (isOp('||')) { p++; a = { k: 'or', a, b: and() }; }
    return a;
  };
  const e = or();
  if (peek().t !== 'eof') throw new ExprError(`多出来“${peek().v}”`);
  return e;
}

const truthy = (v: Value): boolean => (typeof v === 'string' ? v.trim() !== '' : !!v);
const asNum = (v: Value): number => (typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : parseFloat(String(v ?? '')) || 0);

function evalNode(n: Node, get: (name: string) => Value): Value {
  switch (n.k) {
    case 'lit': return n.v;
    case 'id': return get(n.name);
    case 'not': return !truthy(evalNode(n.a, get));
    case 'and': return truthy(evalNode(n.a, get)) && truthy(evalNode(n.b, get));
    case 'or': return truthy(evalNode(n.a, get)) || truthy(evalNode(n.b, get));
    case 'cmp': {
      const a = evalNode(n.a, get), b = evalNode(n.b, get);
      if (n.op === '==' || n.op === '!=') {
        const eq = typeof a === 'number' || typeof b === 'number' ? asNum(a) === asNum(b) : String(a ?? '').trim() === String(b ?? '').trim();
        return n.op === '==' ? eq : !eq;
      }
      const x = asNum(a), y = asNum(b);
      return n.op === '>' ? x > y : n.op === '>=' ? x >= y : n.op === '<' ? x < y : x <= y;
    }
  }
}

function ids(n: Node, out: Set<string>): Set<string> {
  if (n.k === 'id') out.add(n.name);
  else if (n.k === 'not') ids(n.a, out);
  else if (n.k !== 'lit') { ids(n.a, out); ids(n.b, out); }
  return out;
}

const cache = new Map<string, Node | ExprError>();

function compiled(src: string): Node {
  let n = cache.get(src);
  if (!n) {
    try { n = parse(src); } catch (e) { n = e instanceof ExprError ? e : new ExprError(String(e)); }
    cache.set(src, n);
  }
  if (n instanceof ExprError) throw n;
  return n;
}

/** 检查表达式能不能解析，返回用到的变量名 */
export function checkExpr(src: string): { ok: true; names: string[] } | { ok: false; error: string } {
  try {
    return { ok: true, names: [...ids(compiled(src), new Set())] };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** 求值；表达式写错时按“显示”处理，宁可多显示一句也不要悄悄丢掉 */
export function evalExpr(src: string, get: (name: string) => Value): boolean {
  try {
    return truthy(evalNode(compiled(src), get));
  } catch {
    return true;
  }
}
