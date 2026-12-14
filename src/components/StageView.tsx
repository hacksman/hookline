import { useRef, type ReactNode } from 'react';
import { blocksOf, hookOf, secs, spoken, TAG, tx, vis, type Ctx, type ViewBlock } from '../../shared/engine';
import type { Line, ScriptState, Stage } from '../../shared/schema';
import { fmt, mmss } from '../../shared/util';
import { VariantArt } from './Art';
import { Rich } from './Rich';

const CLS: Record<Line['t'], string> = { s: 'say', a: 'ask', d: 'act', n: 'tip' };
const TONES = ['tone-terra', 'tone-sage', 'tone-butter'] as const;
/** 每段一个强调色，节目单和段落标题用同一个 */
export const toneOf = (i: number) => TONES[((i % TONES.length) + TONES.length) % TONES.length]!;

export interface StageHandlers {
  onBlank: (k: string) => void;
  onHook: (id: string) => void;
  onEdit: (id: string | null) => void;
  onSave: (id: string, edits: Record<string, string>) => void;
  onReset: (id: string, lineIds: string[]) => void;
  onCopy: (id: string) => void;
}

export function LineView({ ctx, l, ov, onBlank }: { ctx: Ctx; l: Line; ov: ScriptState['ov']; onBlank: (k: string) => void }) {
  const body = (
    <>
      <Rich ctx={ctx} tpl={tx(l, ov)} risk={spoken(l)} onBlank={onBlank} />
      {ov[l.id] != null && <i className="ed">已改</i>}
    </>
  );
  return (
    <p className={CLS[l.t]}>
      {TAG[l.t] && <span className="tag">{TAG[l.t]}</span>}
      {l.t === 'd' ? <span>{body}</span> : body}
    </p>
  );
}

function EditLine({ l, ov }: { l: Line; ov: ScriptState['ov'] }) {
  const t = tx(l, ov);
  return (
    <label className="eline">
      <span className="tag">{TAG[l.t] ?? '口播'}</span>
      <textarea data-id={l.id} defaultValue={t} rows={Math.max(2, Math.ceil(t.length / 30))} />
    </label>
  );
}

function CalcPanel({ ctx }: { ctx: Ctx }) {
  const { script, anchor, prices, calc } = ctx;
  const an = script.pricing.anchorName;
  const basis = script.pricing.usage.basis;
  if (!anchor || !prices.some(p => p > 0)) {
    return (
      <div className="calc empty">
        <div className="calc-h"><span><span className="en">Price check</span> · 算账</span></div>
        <p className="hint">填好{an}和到手价，这里自动算账，话术里的折扣和每天成本也会一起补上。</p>
      </div>
    );
  }
  const rows: [string, number, string][] = [[an, anchor, ''], ...script.pricing.skus.map((k, i): [string, number, string] => [k.name, prices[i]!, 'r']).filter(r => r[1] > 0)];
  const max = Math.max(...rows.map(r => r[1]));
  const u = script.meta.unit;
  return (
    <div className="calc">
      <div className="calc-h"><span><span className="en">Price check</span> · 算账</span>{basis && <span>每天成本按{basis}</span>}</div>
      {rows.map(([n, v, c]) => (
        <div className="prow" key={n}>
          <span>{n}</span>
          <i className={c} style={{ width: `${((v / max) * 100).toFixed(1)}%` }} />
          <em>¥{fmt(v)}</em>
        </div>
      ))}
      {calc ? (
        <div className="figs">
          <div><b>{calc.multi ? '至少' : ''}省 {fmt(calc.save)} 元</b>一{u}</div>
          <div><b>{calc.d.replace(/^.个版本都/, '')}</b>{/^.个版本都/.exec(calc.d)?.[0] ?? `对比${an}`}</div>
          {calc.per && <div><b>{calc.per}</b>摊到每一天</div>}
        </div>
      ) : (
        <p className="hint">到手价不低于{an}，这一段别讲折扣，换成讲品质和保障。</p>
      )}
    </div>
  );
}

export function StageView({ ctx, st, stage, editing, h }: { ctx: Ctx; st: ScriptState; stage: Stage | 'quick'; editing: string | null; h: StageHandlers }) {
  const ref = useRef<HTMLElement>(null);
  const s = ctx.script;
  const quick = stage === 'quick';
  const idx = quick ? -1 : s.stages.indexOf(stage);
  const id = quick ? 'quick' : stage.id;
  const name = quick ? '快讲版' : stage.name;
  const goal = quick ? s.quick.goal : stage.goal;
  const lever = quick ? s.quick.lever : stage.lever;
  const blocks: ViewBlock[] = quick ? [{ lines: s.quick.lines }] : blocksOf(s, stage, st.hook);
  const ed = editing === id;
  const all = blocks.flatMap(b => b.lines);
  const time = secs(ctx, all.filter(l => vis(ctx, l)), st.ov);
  const lines = (ls: Line[]) => ls.filter(l => vis(ctx, l)).map(l => (ed ? <EditLine key={l.id} l={l} ov={st.ov} /> : <LineView key={l.id} ctx={ctx} l={l} ov={st.ov} onBlank={h.onBlank} />));

  const save = () => {
    const edits: Record<string, string> = {};
    ref.current?.querySelectorAll<HTMLTextAreaElement>('textarea[data-id]').forEach(ta => { edits[ta.dataset.id!] = ta.value; });
    h.onSave(id, edits);
  };

  const nStar = s.variants.filter(v => v.star).length;
  const classic = nStar % 2 === 0 && (s.variants.length - nStar) % 3 === 0;
  const body: ReactNode[] = [];
  let grid: ReactNode[] = [];
  const flush = () => {
    if (grid.length) body.push(<div className={`colors${classic ? '' : ' uni'}`} key={`g${body.length}`}>{grid}</div>);
    grid = [];
  };
  blocks.forEach((b, i) => {
    if (b.variant) {
      const v = b.variant;
      grid.push(
        <article className={`cc${v.star ? ' star' : ''}`} key={`v${i}`}>
          <VariantArt v={v} art={s.meta.art} />
          <h3>{v.name}{v.star && <span className="badge">主推</span>}</h3>
          {v.fit.length > 0 && <ul className="fit">{v.fit.map(f => <li key={f}>{f}</li>)}</ul>}
          {lines(v.lines)}
        </article>,
      );
      return;
    }
    flush();
    const pick = b.pick && <div className="pick">{b.pick.map(p => <div key={p.q}>{p.q}<b>{p.a}</b></div>)}</div>;
    if (b.title) {
      body.push(
        <div className="blk" key={`b${i}`}>
          <h3><Rich ctx={ctx} tpl={b.title} /></h3>
          {b.fix && <p className="fix">{b.fix}</p>}
          {pick}
          {lines(b.lines)}
        </div>,
      );
    } else {
      if (pick) body.push(<div key={`p${i}`}>{pick}</div>);
      body.push(...lines(b.lines));
    }
  });
  flush();

  const hook = !quick && stage.hooks ? hookOf(s, st.hook) : undefined;
  const levers = lever.split(/\s*[·・]\s*/).filter(Boolean);

  return (
    <section className={`stage ${quick ? '' : toneOf(idx)}`} id={id} ref={ref}>
      <div className="sh">
        <div>
          <p className="step"><span className="en">{quick ? 'Fast track' : `Step ${String(idx + 1).padStart(2, '0')}`}</span>约 {mmss(time)}</p>
          <h2>{name}</h2>
        </div>
        <div className="tools">
          {ed ? (
            <>
              <button type="button" className="btn pri sm" onClick={save}>保存</button>
              <button type="button" className="btn sm" onClick={() => h.onEdit(null)}>取消</button>
              <button type="button" className="btn sm" onClick={() => h.onReset(id, all.map(l => l.id))}>恢复原稿</button>
            </>
          ) : (
            <>
              <button type="button" className="btn sm" onClick={() => h.onCopy(id)}>复制本段</button>
              <button type="button" className="btn sm" onClick={() => h.onEdit(id)}>改稿</button>
            </>
          )}
        </div>
      </div>
      {goal && <p className="goal">{goal}</p>}
      {levers.length > 0 && <ul className="levers">{levers.map(x => <li key={x}>{x}</li>)}</ul>}
      <div className="body">
        {hook && (
          <>
            <div className="hooks" role="group" aria-label="选择开场">
              {s.hooks.map(x => (
                <button type="button" key={x.id} aria-pressed={x.id === hook.id} onClick={() => h.onHook(x.id)}>
                  <span className="num">{x.id}</span>
                  <b>{x.name}</b>
                  {x.sell && <small>{x.sell}</small>}
                </button>
              ))}
            </div>
            <div className="hmeta">
              {hook.sell && <span>主打<b>{hook.sell}</b></span>}
              {hook.fit && <span>适合<b>{hook.fit}</b></span>}
              {hook.lever && <span>心理<b>{hook.lever}</b></span>}
            </div>
          </>
        )}
        {!quick && stage.calc && <CalcPanel ctx={ctx} />}
        {ed && <p className="hint">花括号里的内容会自动替换成设置里的数（比如 {'{'}{s.pricing.anchorName}{'}'}），改的时候保留花括号。清空一句等于恢复这句原稿。</p>}
        {body}
      </div>
    </section>
  );
}
