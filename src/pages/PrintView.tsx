import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { blocksOf, label, makeCtx, parts, printExtras, printTag, pvis, secs, stageLines, stageNo, TAG, vis, type Ctx } from '../../shared/engine';
import type { Field, Line, Script, ScriptState, Stage } from '../../shared/schema';
import { defaultState, STD } from '../../shared/standard';
import { fmt, mmss, num, trimP } from '../../shared/util';
import { colorBg, HeroArt, SvgDefs, VariantArt } from '../components/Art';
import { useDocumentTitle } from '../components/ui';
import { Link } from '../router';
import { loadState } from '../store';

const CLS: Record<Line['t'], string> = { s: 'say', a: 'ask', d: 'act', n: 'tip' };
const cssStr = (s: string) => s.replace(/[\\"]/g, m => `\\${m}`).replace(/[\n\r]/g, ' ');

function PLine({ ctx, l, ov }: { ctx: Ctx; l: Line; ov: ScriptState['ov'] }) {
  const t = ov[l.id] ?? l.printText ?? l.x;
  const ps = parts(ctx, t);
  if (!ps.map(p => (p.b !== undefined ? label(ctx, p.b) : p.s)).join('').trim()) return null;
  const tag = printTag(l);
  return (
    <p className={CLS[l.t]}>
      {TAG[l.t] && <span className="tag">{TAG[l.t]}</span>}
      {tag && <span className="opt">{tag}</span>}
      {ps.map((p, i) => (p.b !== undefined ? <span key={i} className="fill">{label(ctx, p.b)}</span> : p.v ? <b key={i} className="v">{p.s}</b> : <span key={i}>{p.s}</span>))}
    </p>
  );
}

function Cover({ ctx, fill }: { ctx: Ctx; fill: boolean }) {
  const s = ctx.script, v = ctx.values, u = s.meta.unit;
  const val = (x: string, wide = false) => (fill && x ? <b className="fv">{x}</b> : <span className={`ln${wide ? ' w' : ''}`} />);
  const box = (on: boolean, text: string) => <span className="cb" key={text}>{on ? '☑' : '☐'} {text}</span>;
  const plainLabel = (f: Field) => f.label.replace(/（[^）]*）$/, '');
  const unitOf = (f: Field) => (f.key === STD.link ? '号' : f.key === STD.ship ? '小时内' : f.key === STD.stock ? `${u}（不限量不填）` : f.type === 'number' && (f.key === STD.anchor || s.pricing.skus.some(k => k.key === f.key)) ? '元' : '');
  const show = (f: Field) => (f.type === 'number' ? (num(v[f.key]) ? fmt(num(v[f.key])) : '') : trimP(v[f.key]));
  const byGroup = (g: string) => ctx.fields.filter(f => f.group === g);
  const wideKeys = new Set<string>([STD.extra, STD.brand]);
  const optText = byGroup('optional').filter(f => f.type === 'text' && wideKeys.has(f.key));
  const price = [...byGroup('price').filter(f => f.type !== 'check'), ...byGroup('optional').filter(f => f.type === 'number' || (f.type === 'text' && !wideKeys.has(f.key)))];
  const opts = (f: Field) => (f.options ?? []).filter(o => !o.unset);
  const inline = (f: Field) => (
    <span key={f.key} style={{ marginRight: '5mm' }}>
      {f.type === 'select'
        ? <><b>{plainLabel(f)}</b> {opts(f).map(o => box(fill && v[f.key] === o.value, o.label ?? o.value))}</>
        : f.type === 'check' ? box(fill && v[f.key] === true, f.label) : <>{plainLabel(f)} {val(show(f))}</>}
    </span>
  );
  // 选项短的下拉两项一行，长的单独一行，封面尽量放进一页
  const short = (f: Field) => f.type !== 'select' || opts(f).every(o => (o.label ?? o.value).length <= 5);
  const rows: Field[][] = [];
  for (const f of byGroup('detail')) {
    const last = rows[rows.length - 1];
    if (short(f) && last && last.length === 1 && short(last[0]!)) last.push(f);
    else rows.push([f]);
  }
  const stars = s.variants.filter(x => x.star).map(x => x.name);
  return (
    <section>
      <div className="pband">
        <div>
          <p className="kicker"><span className="en">Live script</span> · 开播前打印</p>
          <h1><span className="nw">{s.meta.product}</span><span className="nw">直播话术</span></h1>
          <p>一整轮口播按“{s.stages.map(x => x.name).join(' → ')}”排好。开播前先把下面的空填好，再按顺序念{s.hooks.length > 1 ? `；${s.hooks.length} 个开场每轮换一个` : ''}。</p>
          <ul className="specs">
            {s.meta.specs.map(x => <li key={x}>{x}</li>)}
            {s.variants.length > 0 && <li>{s.variants.length} 色 {s.variants.map(x => <span key={x.name} className="dot" style={{ background: colorBg(x.color) }} />)}</li>}
            {stars.length > 0 && <li>主推 {stars.join(' · ')}</li>}
          </ul>
        </div>
        {s.meta.art !== 'none' && s.variants.length > 0 && <div className="art-tile"><HeroArt script={s} eager /></div>}
      </div>
      <div className="pbox">
        <h2>开播前填写</h2>
        <div className="pgrid">
          {price.map(f => <div key={f.key}>{plainLabel(f)}：{val(show(f))} {unitOf(f)}</div>)}
        </div>
        {optText.map(f => <p key={f.key}>{plainLabel(f)}：{val(show(f), true)}</p>)}
        <p><b>保障</b>（已开通的打勾）：{byGroup('guarantee').map(f => box(fill && v[f.key] === true, f.label))}</p>
        {byGroup('perk').length > 0 && (
          <p>
            <b>福利理由</b>（属实的打勾）：{byGroup('perk').filter(f => f.type === 'check').map(f => box(fill && v[f.key] === true, f.label))}
            {byGroup('perk').filter(f => f.type !== 'check').map(f => <span key={f.key} className="cb">{plainLabel(f)} {val(show(f))}</span>)}
          </p>
        )}
        {rows.length > 0 && <p><b>商品细节</b>（拿实物确认后打勾）</p>}
        {rows.map(row => <p key={row[0]!.key}>{row.map(inline)}</p>)}
      </div>
      <div className="pbox">
        <h2>怎么看这份稿</h2>
        <p className="say">正文是口播，照着念。</p>
        <p className="ask"><span className="tag">互动</span>请观众在公屏回应的话，说完停两秒看公屏。</p>
        <p className="act"><span className="tag">动作</span>镜头和手上的动作，不用念。</p>
        <p className="tip"><span className="tag">注意</span>写给主播的提醒，不念出来。</p>
        <p className="say"><span className="opt">属实才说</span>带这种标签的句子有前提，满足才说。<span className="fill">{s.pricing.anchorName}</span>这样的空，按上面填的内容念。</p>
      </div>
    </section>
  );
}

/** 一轮节奏：放在正文第一页顶上，封面多长都不会单独占一页 */
function Rhythm({ ctx }: { ctx: Ctx }) {
  const s = ctx.script;
  const segs = s.stages.map(x => [x, secs(ctx, stageLines(ctx, x, s.hooks[0]?.id ?? ''), {})] as const);
  const total = segs.reduce((n, x) => n + x[1], 0);
  const quick = secs(ctx, s.quick.lines.filter(l => vis(ctx, l)), {});
  return (
    <section className="pst nb">
      <div className="pbox" style={{ marginTop: 0 }}>
        <h2>一轮节奏：完整版约 {mmss(total)}，快讲版约 {mmss(quick)}</h2>
        <div className="psteps">{segs.map(([x, n]) => <div key={x.id} style={{ ['--w' as string]: Math.max(n, 1) }}><b>{x.name}</b>约 {mmss(n)}</div>)}</div>
        <p className="hint" style={{ margin: '2mm 0 0' }}>按每秒 {Number(ctx.values[STD.rate]) || 5} 字估算。人少、需要留人时讲完整版；流量突然进来时用快讲版。</p>
      </div>
    </section>
  );
}

function PStage({ ctx, stage, first, ov }: { ctx: Ctx; stage: Stage | 'quick'; first: boolean; ov: ScriptState['ov'] }) {
  const s = ctx.script;
  const lines = (ls: Line[]) => ls.filter(pvis).map(l => <PLine key={l.id} ctx={ctx} l={l} ov={ov} />);
  if (stage === 'quick') {
    return (
      <section className="pst">
        <h2>快讲版<span className="time">约 {mmss(secs(ctx, s.quick.lines.filter(l => vis(ctx, l)), ov))}</span></h2>
        <p className="goal">{s.quick.goal}</p>
        <p className="lev">心理：{s.quick.lever}</p>
        {lines(s.quick.lines)}
      </section>
    );
  }
  const head = (
    <>
      <h2>{stageNo(s, stage)}、{stage.name}{!stage.hooks && <span className="time">约 {mmss(secs(ctx, stageLines(ctx, stage, ''), ov))}</span>}</h2>
      {stage.goal && <p className="goal">{stage.goal}</p>}
      {stage.lever && <p className="lev">心理：{stage.lever}</p>}
    </>
  );
  if (stage.hooks) {
    return (
      <section className={`pst${first ? ' nb' : ''}`}>
        {head}
        {s.hooks.map(k => (
          <div className="phook" key={k.id}>
            <h3>开场 {k.id}｜{k.name}<span className="time">约 {mmss(secs(ctx, k.lines, ov))}</span></h3>
            <p className="hmeta">
              {k.sell && <span>主打 <b>{k.sell}</b></span>}
              {k.fit && <span>适合 <b>{k.fit}</b></span>}
              {k.lever && <span>心理 <b>{k.lever}</b></span>}
            </p>
            {lines(k.lines)}
          </div>
        ))}
      </section>
    );
  }
  const out: ReactNode[] = [];
  let grid: ReactNode[] = [];
  const flush = () => {
    if (grid.length) out.push(<div className="pcolors" key={`g${out.length}`}>{grid}</div>);
    grid = [];
  };
  blocksOf(s, stage, '').forEach((b, i) => {
    const extras = printExtras(ctx, b, stage);
    if (b.variant) {
      const v = b.variant;
      grid.push(
        <article className={`pcc${v.star ? ' star' : ''}`} key={`v${i}`}>
          <VariantArt v={v} art={s.meta.art} eager />
          <h3>{v.name}{v.star && <span className="badge">主推</span>}</h3>
          {v.fit.length > 0 && <ul className="fit">{v.fit.map(f => <li key={f}>{f}</li>)}</ul>}
          {lines(v.lines)}
        </article>,
      );
      return;
    }
    flush();
    const pick = b.pick && <div className="pick" key={`p${i}`}>{b.pick.map(p => <div key={p.q}>{p.q}<b>{p.a}</b></div>)}</div>;
    if (b.title) {
      out.push(
        <div className="pblk" key={`b${i}`}>
          <h3>{parts(ctx, b.title).map(p => (p.b !== undefined ? label(ctx, p.b) : p.s)).join('')}</h3>
          {b.fix && <p className="fix">解决：{b.fix}</p>}
          {pick}
          {lines([...b.lines, ...extras])}
        </div>,
      );
    } else {
      if (pick) out.push(pick);
      out.push(...lines([...b.lines, ...extras]));
    }
  });
  flush();
  return (
    <section className={`pst${first ? ' nb' : ''}`}>
      {head}
      {out}
    </section>
  );
}

export default function PrintView({ script }: { script: Script }) {
  const saved = useMemo(() => loadState(script), [script]);
  const [fill, setFill] = useState(true);
  const st = fill ? saved : defaultState(script);
  const ctx = useMemo(() => makeCtx(script, st.values, { print: true }), [script, st.values]);
  useDocumentTitle(`${script.meta.product}直播话术`);

  useEffect(() => {
    document.body.classList.add('printing');
    return () => document.body.classList.remove('printing');
  }, []);

  const d = new Date();
  const page = `@page{size:A4;margin:13mm 13mm 15mm;@bottom-center{content:"${cssStr(script.meta.product)}直播话术 · " counter(page) " / " counter(pages);font-family:"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif;font-size:8.5pt;color:#8A7A6A}}`;

  return (
    <>
      <style>{page}</style>
      <SvgDefs />
      <div className="ptool noprint">
        <div className="in">
          <Link to={`/s/${script.id}`} className="btn sm">← 回到话术</Link>
          <button type="button" className="btn pri sm" onClick={() => window.print()}>打印 / 存为 PDF</button>
          <label className="ck"><input type="checkbox" checked={fill} onChange={e => setFill(e.target.checked)} />印上已经填好的内容</label>
          <span className="hint" style={{ margin: 0 }}>在打印窗口里把目标选成「存储为 PDF」，纸张 A4，勾上「背景图形」。</span>
        </div>
      </div>
      <div className="pdoc">
        <Cover ctx={ctx} fill={fill} />
        <Rhythm ctx={ctx} />
        {script.stages.map(x => <PStage key={x.id} ctx={ctx} stage={x} first={false} ov={st.ov} />)}
        <PStage ctx={ctx} stage="quick" first={false} ov={st.ov} />
        <section className="pst">
          <h2>弹幕快答</h2>
          <p className="goal">公屏常见问题的标准回答，有人问到就照着回。</p>
          <div className="pfaq">
            {script.faq.map(f => (
              <article key={f.id}>
                <h3>{f.q}</h3>
                <PLine ctx={ctx} l={{ id: f.id, t: 's', x: f.a }} ov={{}} />
              </article>
            ))}
          </div>
        </section>
        <section className="pst">
          <h2>违禁词：别这么说 → 换成</h2>
          <p className="goal">平台对极限词、虚假价格、功效承诺查得很严，改稿时也别加这些词。以平台官方规则为准。</p>
          <table>
            <thead><tr><th>别说</th><th>换成</th></tr></thead>
            <tbody>{script.avoid.map(r => <tr key={r.bad}><td>{r.bad}</td><td>{r.good}</td></tr>)}</tbody>
          </table>
        </section>
        {script.props.length > 0 && (
          <section className="pst">
            <h2>道具清单</h2>
            <ul className="pprops">{script.props.map(p => <li key={p}>☐ {p}</li>)}</ul>
          </section>
        )}
        <p className="pnote">价格、销量、库存、保障都按店铺真实情况说，没把握的话别说。整理日期：{d.getFullYear()} 年 {d.getMonth() + 1} 月 {d.getDate()} 日。</p>
      </div>
    </>
  );
}

