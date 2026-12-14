import { normalizeScript, newId } from '../shared/normalize';
import type { Script, ScriptState } from '../shared/schema';
import { allFields, defaultState } from '../shared/standard';

/**
 * 话术库和使用状态都存在这台设备的浏览器里（localStorage），不上传。
 * 内置示例从代码里读，只把它的使用状态存下来。
 */

export type Source = 'sample' | 'ai' | 'import' | 'copy';

export interface Entry {
  id: string;
  product: string;
  source: Source;
  createdAt: number;
  updatedAt: number;
}

const LIB = 'hookline:lib:v1';
const SCRIPT = (id: string) => `hookline:script:${id}`;
const STATE = (id: string) => `hookline:state:${id}`;

/** shared/samples 下的每个 JSON 都是内置话术：放一个新文件进去、重新发布，大家刷新就能看到 */
const SAMPLES = import.meta.glob<unknown>('../shared/samples/*.json', { eager: true, import: 'default' });

const BUILTIN: Record<string, Script> = {};
for (const raw of Object.values(SAMPLES)) {
  const { script } = normalizeScript(raw);
  BUILTIN[script.id] = script;
}
export const isBuiltin = (id: string) => id in BUILTIN;

/** 内置示例换过 id（内容大改，旧的改稿记录对不上新句子），旧链接还能打开 */
const ALIAS: Record<string, string> = { 'sample-kekafu': 'sample-kekafu-v2' };

const read = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};

const entries = (): Entry[] => read<Entry[]>(LIB, []).filter(e => e && typeof e.id === 'string');

export function listEntries(): Entry[] {
  const own = entries().sort((a, b) => b.updatedAt - a.updatedAt);
  const builtins = Object.values(BUILTIN).map((s): Entry => ({ id: s.id, product: s.meta.product, source: 'sample', createdAt: 0, updatedAt: 0 }));
  return [...own, ...builtins];
}

export function loadScript(id: string): Script | null {
  id = ALIAS[id] ?? id;
  const builtin = BUILTIN[id];
  if (builtin) return builtin;
  const raw = read<unknown>(SCRIPT(id), null);
  if (!raw) return null;
  try {
    return normalizeScript(raw).script;
  } catch {
    return null;
  }
}

export function saveScript(script: Script, source: Source): Entry {
  const now = Date.now();
  const list = entries();
  const old = list.find(e => e.id === script.id);
  const entry: Entry = { id: script.id, product: script.meta.product, source: old?.source ?? source, createdAt: old?.createdAt ?? now, updatedAt: now };
  if (!write(SCRIPT(script.id), script)) throw new Error('浏览器存储空间满了，先删掉几份不用的话术再试');
  write(LIB, [entry, ...list.filter(e => e.id !== script.id)]);
  return entry;
}

export function touch(id: string) {
  const list = entries();
  const e = list.find(x => x.id === id);
  if (!e) return;
  e.updatedAt = Date.now();
  write(LIB, list);
}

export function removeScript(id: string) {
  if (isBuiltin(id)) return;
  write(LIB, entries().filter(e => e.id !== id));
  try {
    localStorage.removeItem(SCRIPT(id));
    localStorage.removeItem(STATE(id));
  } catch { /* 忽略 */ }
}

/** 复制一份（连同已经填好的设置和改稿） */
export function duplicate(id: string): Entry | null {
  const s = loadScript(id);
  if (!s) return null;
  const copy: Script = { ...structuredClone(s), id: newId() };
  const entry = saveScript(copy, 'copy');
  saveState(copy.id, loadState(s));
  return entry;
}

/** 读使用状态；话术改过结构时，丢掉对不上的旧值 */
export function loadState(s: Script): ScriptState {
  const d = defaultState(s);
  const raw = read<Partial<ScriptState> | null>(STATE(s.id), null);
  if (!raw || typeof raw !== 'object') return d;
  const fields = new Map(allFields(s).map(f => [f.key, f]));
  const values = { ...d.values };
  for (const [k, v] of Object.entries(raw.values ?? {})) {
    const f = fields.get(k);
    if (!f) continue;
    if (f.type === 'check') values[k] = v === true;
    else if (f.type === 'select') { if (f.options?.some(o => o.value === v)) values[k] = v as string; }
    else if (typeof v === 'string') values[k] = v;
  }
  const ids = new Set([
    ...s.hooks.flatMap(h => h.lines), ...s.variants.flatMap(v => v.lines), ...s.stages.flatMap(x => x.blocks.flatMap(b => b.lines)), ...s.quick.lines,
  ].map(l => l.id));
  const ov: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.ov ?? {})) if (ids.has(k) && typeof v === 'string') ov[k] = v;
  const props: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw.props ?? {})) if (v === true) props[k] = true;
  return {
    values,
    hook: s.hooks.some(h => h.id === raw.hook) ? raw.hook! : d.hook,
    ver: raw.ver === 'quick' ? 'quick' : 'full',
    ov,
    props,
  };
}

export const hasSavedState = (id: string) => read(STATE(id), null) !== null;

export function saveState(id: string, st: ScriptState) {
  write(STATE(id), st);
}

/* ---------- 导入导出 ---------- */

export function exportBundle(id: string): string | null {
  const s = loadScript(id);
  if (!s) return null;
  return JSON.stringify({ schema: 'hookline/export@1', exportedAt: new Date().toISOString(), script: s, state: loadState(s) }, null, 2);
}

export function importBundle(text: string): { entry: Entry; warnings: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('文件不是有效的 JSON');
  }
  const { script, warnings } = normalizeScript(raw);
  if (isBuiltin(script.id) || entries().some(e => e.id === script.id)) script.id = newId();
  const entry = saveScript(script, 'import');
  const st = (raw as { state?: Partial<ScriptState> }).state;
  if (st && typeof st === 'object') {
    write(STATE(script.id), st);
    saveState(script.id, loadState(script));
  }
  return { entry, warnings };
}

export function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
