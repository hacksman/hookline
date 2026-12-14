import type { ReactNode } from 'react';
import { missing, type Ctx } from '../../shared/engine';
import type { Field, FieldGroup, ScriptState } from '../../shared/schema';
import { GROUPS } from '../../shared/standard';

export const fieldId = (key: string) => `f-${key}`;

const EN: Record<FieldGroup, string> = { price: 'Price', guarantee: 'Guarantee', perk: 'Perks', detail: 'Details', optional: 'Extras', broadcast: 'On air' };

/** 两个短输入框并排，长的占一整行 */
const isHalf = (f: Field) =>
  f.group !== 'optional' && f.type !== 'check' && !f.placeholder && f.label.length <= 9 &&
  (f.type !== 'select' || (f.options ?? []).every(o => (o.label ?? o.value).length <= 8));

interface Props {
  ctx: Ctx;
  st: ScriptState;
  open: boolean;
  onOpen: (open: boolean) => void;
  onValue: (key: string, v: string | boolean) => void;
  onProp: (i: number, v: boolean) => void;
}

export function Setup({ ctx, st, open, onOpen, onValue, onProp }: Props) {
  const miss = missing(ctx);
  const input = (f: Field): ReactNode => {
    const id = fieldId(f.key);
    const v = st.values[f.key];
    if (f.type === 'check') {
      return (
        <label className="ck" key={f.key}>
          <input type="checkbox" id={id} checked={v === true} onChange={e => onValue(f.key, e.target.checked)} />
          {f.label}
        </label>
      );
    }
    return (
      <div className="f" key={f.key}>
        <label htmlFor={id}>{f.label}{f.required && <span className="req" aria-hidden="true">*</span>}</label>
        {f.type === 'select' ? (
          <select id={id} value={String(v ?? '')} onChange={e => onValue(f.key, e.target.value)}>
            {(f.options ?? []).map(o => <option key={o.value} value={o.value}>{o.label ?? o.value}</option>)}
          </select>
        ) : (
          <input id={id} value={String(v ?? '')} inputMode={f.inputMode ?? (f.type === 'number' ? 'decimal' : undefined)} placeholder={f.placeholder} onChange={e => onValue(f.key, e.target.value)} />
        )}
      </div>
    );
  };

  /** 连续的短输入框放进两列网格，连续的勾选项排成一行小胶囊 */
  const layout = (fs: Field[]) => {
    const out: ReactNode[] = [];
    let pair: Field[] = [], checks: Field[] = [];
    const flush = () => {
      if (pair.length) out.push(<div className="two" key={`two-${pair[0]!.key}`}>{pair.map(input)}</div>);
      if (checks.length) out.push(<div className="cks" key={`ck-${checks[0]!.key}`}>{checks.map(input)}</div>);
      pair = [];
      checks = [];
    };
    for (const f of fs) {
      if (f.type === 'check') { if (pair.length) flush(); checks.push(f); }
      else if (isHalf(f)) { if (checks.length) flush(); pair.push(f); }
      else { flush(); out.push(input(f)); }
    }
    flush();
    return out;
  };

  return (
    <details id="setupBox" open={open} onToggle={e => onOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        <span className="t"><span className="en">Set up</span>开播前设置</span>
        <span className={`miss${miss.length ? '' : ' ok'}`}>{miss.length ? `还差 ${miss.length} 项：${miss.map(m => m.name).join('、')}` : '✓ 必填已齐'}</span>
      </summary>
      <form id="setupForm" autoComplete="off" onSubmit={e => e.preventDefault()}>
        {GROUPS.map(g => {
          const fs = ctx.fields.filter(f => f.group === g.id);
          if (!fs.length) return null;
          return (
            <div className="grp" key={g.id}>
              <h3><span className="en">{EN[g.id]}</span>{g.title}</h3>
              {layout(fs)}
            </div>
          );
        })}
        {ctx.script.props.length > 0 && (
          <div className="grp">
            <h3><span className="en">Props</span>道具清单</h3>
            <div className="cks">
              {ctx.script.props.map((p, i) => (
                <label className="ck prop" key={i}>
                  <input type="checkbox" checked={!!st.props[i]} onChange={e => onProp(i, e.target.checked)} />
                  {p}
                </label>
              ))}
            </div>
          </div>
        )}
      </form>
    </details>
  );
}
