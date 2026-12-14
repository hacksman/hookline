import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { blankTarget, hookOf, makeCtx, missing, secs, stageLines, stageText, toText, vis } from '../../shared/engine';
import type { Script, ScriptState } from '../../shared/schema';
import { fmt, mmss } from '../../shared/util';
import { colorBg, HeroArt, SvgDefs } from '../components/Art';
import { Faq, Words } from '../components/Checks';
import { fieldId, Setup } from '../components/Setup';
import { StageView, toneOf } from '../components/StageView';
import { Teleprompter } from '../components/Teleprompter';
import { useDocumentTitle, useUI } from '../components/ui';
import { Link } from '../router';
import { loadState, saveState, touch } from '../store';

const wide = () => window.matchMedia('(min-width:1120px)').matches;
const pad2 = (n: number) => String(n).padStart(2, '0');
/** 节目单里的紧凑时长：3:56 */
const clock = (n: number) => `${Math.floor(n / 60)}:${pad2(n % 60)}`;

export default function Workspace({ script }: { script: Script }) {
  const { copy, toast } = useUI();
  const [st, setSt] = useState<ScriptState>(() => loadState(script));
  const [editing, setEditing] = useState<string | null>(null);
  const [tp, setTp] = useState(false);
  const [setupOpen, setSetupOpen] = useState(wide);
  const ctx = useMemo(() => makeCtx(script, st.values), [script, st.values]);
  useDocumentTitle(`${script.meta.product}直播话术 · Hookline`);

  const first = useRef(true);
  useEffect(() => {
    saveState(script.id, st);
    if (first.current) { first.current = false; return; }
    touch(script.id);
  }, [script.id, st]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width:1120px)');
    const on = () => { if (mq.matches) setSetupOpen(true); };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const update = useCallback((fn: (s: ScriptState) => ScriptState) => setSt(s => fn(s)), []);

  const focusField = useCallback((key: string) => {
    setSetupOpen(true);
    requestAnimationFrame(() => {
      const el = document.getElementById(fieldId(key));
      if (!el) return;
      el.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
    });
  }, []);

  const onBlank = useCallback((k: string) => {
    const key = blankTarget(ctx, k);
    if (key) focusField(key);
  }, [ctx, focusField]);

  const s = script;
  const stageById = (id: string) => (id === 'quick' ? 'quick' as const : s.stages.find(x => x.id === id)!);

  const handlers = {
    onBlank,
    onHook: (id: string) => { if (editing && s.stages.find(x => x.id === editing)?.hooks) setEditing(null); update(x => ({ ...x, hook: id })); },
    onEdit: setEditing,
    onSave: (_id: string, edits: Record<string, string>) => {
      const all = new Map([...s.hooks.flatMap(h => h.lines), ...s.variants.flatMap(v => v.lines), ...s.stages.flatMap(x => x.blocks.flatMap(b => b.lines)), ...s.quick.lines].map(l => [l.id, l]));
      update(x => {
        const ov = { ...x.ov };
        for (const [id, v] of Object.entries(edits)) {
          const l = all.get(id);
          if (!l) continue;
          const t = v.trim();
          if (!t || t === l.x) delete ov[id];
          else ov[id] = t;
        }
        return { ...x, ov };
      });
      setEditing(null);
      toast('改稿已保存');
    },
    onReset: (_id: string, ids: string[]) => {
      update(x => {
        const ov = { ...x.ov };
        ids.forEach(i => delete ov[i]);
        return { ...x, ov };
      });
      setEditing(null);
      toast('已恢复原稿');
    },
    onCopy: (id: string) => copy(stageText(ctx, st, stageById(id)), '本段'),
  };

  const segs = s.stages.map(x => [x, secs(ctx, stageLines(ctx, x, st.hook), st.ov)] as const);
  const total = segs.reduce((n, x) => n + x[1], 0);
  const longest = Math.max(1, ...segs.map(x => x[1]));
  const quickSecs = secs(ctx, s.quick.lines.filter(l => vis(ctx, l)), st.ov);
  const rate = Number(st.values['语速']) || 5;
  const stars = s.variants.filter(v => v.star).map(v => v.name);
  const hook = hookOf(s, st.hook);
  const miss = missing(ctx);
  const required = ctx.fields.filter(f => f.required).length;
  const done = required - miss.length;
  const an = s.pricing.anchorName;
  const base = Math.max(0, ...ctx.prices);

  return (
    <>
      <SvgDefs />
      <header className="hero">
        <div className="in">
          <div>
            <p className="kicker">
              <span className="en">Live script</span><i className="sep" />
              {s.stages.length} 段<i className="sep" />{s.hooks.length} 个开场<i className="sep" />一轮约 {mmss(total)}
            </p>
            <h1>{s.meta.product}<span className="sub">直播话术</span></h1>
            <ul className="specs">
              {s.meta.specs.map(x => <li key={x}>{x}</li>)}
              {s.variants.length > 0 && (
                <li>{s.variants.length} 色 {s.variants.map(v => <span key={v.name} className="dot" style={{ background: colorBg(v.color) }} title={v.name} />)}</li>
              )}
              {stars.length > 0 && (s.meta.art === 'none' || !s.variants.length) && <li>主推 {stars.join(' · ')}</li>}
            </ul>
            {required > 0 && (
              <div className="ready">
                <div className="track" role="progressbar" aria-label="开播准备" aria-valuenow={done} aria-valuemin={0} aria-valuemax={required}>
                  <i className={done === required ? 'full' : ''} style={{ width: `${Math.max(4, (done / required) * 100)}%` }} />
                </div>
                <p><span className="num">{done}/{required}</span>开播准备</p>
                <small>
                  {miss.length ? (
                    <>还差 {miss.map(m => m.name).join('、')} · <button type="button" onClick={() => focusField(miss[0]!.key)}>去填</button></>
                  ) : '必填已齐，可以开播。价格、福利、保障都按真实情况填的就行。'}
                </small>
              </div>
            )}
          </div>
          <div className="hero-side">
            {s.meta.art !== 'none' && s.variants.length > 0 && (
              <div className="art-tile">
                {stars.length > 0 && <span className="badge-live">主推 · {stars.join(' / ')}</span>}
                <HeroArt script={s} />
              </div>
            )}
            {ctx.calc ? (
              <div className="stat">
                <span className="lbl"><span className="en">Save</span> · 对比{an}</span>
                <span className="big"><small>¥</small>{fmt(ctx.calc.save)}</span>
                <p>{ctx.calc.d}{ctx.calc.per ? `，一天${ctx.calc.per}` : ''}</p>
              </div>
            ) : base && ctx.anchor ? (
              <div className="stat">
                <span className="lbl"><span className="en">Price</span> · 到手价</span>
                <span className="big"><small>¥</small>{fmt(base)}</span>
                <p>不低于{an}，算账那段别讲折扣</p>
              </div>
            ) : (
              <div className="stat empty">
                <span className="lbl"><span className="en">Save</span> · 自动算账</span>
                <span className="big"><small>¥</small>?</span>
                <p>填好{an}和到手价，折扣、省多少、每天多少钱自动算</p>
              </div>
            )}
          </div>
        </div>
      </header>

      <section className="show in" aria-label="一轮节目单">
        <div className="show-h">
          <h2><span className="en">Run of show</span>一轮节目单</h2>
          <p>完整版约 {mmss(total)} · 快讲版约 {mmss(quickSecs)} · 按每秒 {rate} 字估算</p>
        </div>
        <div className="strip">
          {segs.map(([x, n], i) => (
            <a key={x.id} href={`#${x.id}`} className={toneOf(i)}>
              <span className="tile"><b>{pad2(i + 1)}</b><span>STEP</span></span>
              <span className="txt">
                <strong>{x.name}{x.hooks && hook ? ` ${hook.id}` : ''}</strong>
                <em><span className="num">{clock(n)}</span></em>
                <span className="meter"><i style={{ width: `${(n / longest) * 100}%` }} /></span>
              </span>
            </a>
          ))}
          <a href="#quick" className="fast">
            <span className="tile"><b>快</b><span>FAST</span></span>
            <span className="txt"><strong>快讲版</strong><em><span className="num">{clock(quickSecs)}</span></em></span>
          </a>
        </div>
      </section>

      <nav className="bar" aria-label="话术分段">
        <div className="in">
          <div className="links">
            {s.stages.map((x, i) => <a key={x.id} href={`#${x.id}`}><span className="num">{pad2(i + 1)}</span>{x.hooks ? '开场' : x.name}</a>)}
            <a href="#quick">快讲版</a>
            <a href="#faq">弹幕快答</a>
            <a href="#words">违禁词</a>
          </div>
          <div className="acts">
            <div className="seg" role="group" aria-label="复制和提词用哪个版本">
              <button type="button" aria-pressed={st.ver === 'full'} onClick={() => update(x => ({ ...x, ver: 'full' }))}>完整版</button>
              <button type="button" aria-pressed={st.ver === 'quick'} onClick={() => update(x => ({ ...x, ver: 'quick' }))}>快讲版</button>
            </div>
            <button type="button" className="btn sm" onClick={() => copy(toText(ctx, st, st.ver), st.ver === 'quick' ? '快讲版' : '完整版')}>复制全文</button>
            <Link to={`/s/${s.id}/print`} className="btn sm">PDF</Link>
            <button type="button" className="btn pri sm" onClick={() => setTp(true)}><span className="dotlive" />提词器</button>
          </div>
        </div>
      </nav>

      <div className="in layout">
        <aside id="setup">
          <Setup
            ctx={ctx}
            st={st}
            open={setupOpen}
            onOpen={setSetupOpen}
            onValue={(k, v) => update(x => ({ ...x, values: { ...x.values, [k]: v } }))}
            onProp={(i, v) => update(x => ({ ...x, props: { ...x.props, [i]: v } }))}
          />
        </aside>

        <main>
          {s.meta.notes && s.meta.notes.length > 0 && (
            <details className="notes">
              <summary>开播前要核实的 {s.meta.notes.length} 件事</summary>
              <ul>{s.meta.notes.map(n => <li key={n}>{n}</li>)}</ul>
            </details>
          )}
          {s.stages.map(x => <StageView key={x.id} ctx={ctx} st={st} stage={x} editing={editing} h={handlers} />)}
          <StageView ctx={ctx} st={st} stage="quick" editing={editing} h={handlers} />
          <Faq ctx={ctx} onBlank={onBlank} />
          <Words ctx={ctx} ov={st.ov} />
        </main>
      </div>

      <footer>
        <div className="in">
          <p>价格、销量、库存、保障都按店铺真实情况填，没把握的话别说。违禁词自检只覆盖常见说法，以平台官方规则为准。</p>
          <p>填写的内容和改稿只保存在这台设备的浏览器里，不会上传。换设备时可以在话术库里导出、再导入。</p>
        </div>
      </footer>

      {tp && <Teleprompter ctx={ctx} st={st} onClose={() => setTp(false)} />}
    </>
  );
}
