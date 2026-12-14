import { Fragment, type ReactNode } from 'react';
import { label, parts, type Ctx } from '../../shared/engine';
import { RX, riskOf } from '../../shared/risk';

/** 风险词标红，鼠标放上去看原因 */
export function Hl({ s, on }: { s: string; on: boolean }) {
  if (!on) return <>{s}</>;
  const out: ReactNode[] = [];
  let i = 0;
  for (const m of s.matchAll(RX)) {
    const r = riskOf(m[0]);
    const at = m.index ?? 0;
    if (at > i) out.push(s.slice(i, at));
    out.push(<mark key={at} title={`${r.cat}：${r.tip}`}>{m[0]}</mark>);
    i = at + m[0].length;
  }
  if (i < s.length) out.push(s.slice(i));
  return <>{out}</>;
}

/** 渲染一句话术：填好的值加粗，没填的变成黄色空格按钮 */
export function Rich({ ctx, tpl, risk = false, onBlank }: { ctx: Ctx; tpl: string; risk?: boolean; onBlank?: (k: string) => void }) {
  return (
    <>
      {parts(ctx, tpl).map((p, i) =>
        p.b !== undefined ? (
          onBlank ? (
            <button key={i} type="button" className="blank" onClick={() => onBlank(p.b)} title="点一下去填">
              {label(ctx, p.b)}
            </button>
          ) : (
            <span key={i} className="blank">{label(ctx, p.b)}</span>
          )
        ) : p.v ? (
          <b key={i} className="v"><Hl s={p.s} on={risk} /></b>
        ) : (
          <Fragment key={i}><Hl s={p.s} on={risk} /></Fragment>
        ),
      )}
    </>
  );
}
