import { useMemo, useState } from 'react';
import { plain, scanAll, type Ctx } from '../../shared/engine';
import { scanText } from '../../shared/risk';
import type { ScriptState } from '../../shared/schema';
import { Hl, Rich } from './Rich';

export function Faq({ ctx, onBlank }: { ctx: Ctx; onBlank: (k: string) => void }) {
  const [q, setQ] = useState('');
  const items = ctx.script.faq.filter(f => !q.trim() || (f.q + plain(ctx, f.a)).includes(q.trim()));
  return (
    <section className="stage tone-sage" id="faq">
      <div className="sh">
        <div>
          <p className="step"><span className="en">Q &amp; A</span>{ctx.script.faq.length} 条</p>
          <h2>弹幕快答</h2>
        </div>
      </div>
      <p className="goal">公屏常见问题的标准回答。直播时搜关键词（比如“码”“退”），马上找到怎么回。</p>
      <div className="f search">
        <label htmlFor="faqQ">搜索问题</label>
        <input id="faqQ" type="search" placeholder="输入关键词" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <div className="fq">
        {items.length ? items.map(f => (
          <article key={f.id}>
            <h3>{f.q}</h3>
            <p><Rich ctx={ctx} tpl={f.a} risk onBlank={onBlank} /></p>
          </article>
        )) : <p className="hint">没有匹配的问题，换个关键词试试。</p>}
      </div>
    </section>
  );
}

export function Words({ ctx, ov }: { ctx: Ctx; ov: ScriptState['ov'] }) {
  const [text, setText] = useState('');
  const hits = useMemo(() => scanAll(ctx, ov), [ctx, ov]);
  const found = scanText(text);
  const cnt: Record<string, number> = {};
  found.forEach(h => { cnt[h.cat] = (cnt[h.cat] ?? 0) + 1; });
  const s = ctx.script;
  return (
    <section className="stage tone-terra" id="words">
      <div className="sh">
        <div>
          <p className="step"><span className="en">Check</span>{hits.length ? `${hits.length} 处风险词` : '全部通过'}</p>
          <h2>违禁词自检</h2>
        </div>
      </div>
      <p className="goal">直播平台对极限词、虚假价格、功效承诺查得很严。改过的话术先在这里过一遍。</p>
      <div className={`self ${hits.length ? 'bad' : 'ok'}`}>
        {hits.length ? (
          <>
            <span className="warn">当前口播里有 {hits.length} 处风险词：</span>
            <ul>{hits.map((h, i) => <li key={i}>{h.where}：“{h.word}”（{h.cat}，{h.tip}）</li>)}</ul>
          </>
        ) : (
          <span>✓ 当前全部口播（{s.hooks.length} 个开场、完整版、快讲版、弹幕快答，含你的改稿和填的内容）没查到常见风险词。</span>
        )}
      </div>
      <div className="wgrid">
        <div>
          <h3>别这么说 → 换成</h3>
          <div className="scroll">
            <table>
              <thead><tr><th>别说</th><th>换成</th></tr></thead>
              <tbody>{s.avoid.map(r => <tr key={r.bad}><td>{r.bad}</td><td>{r.good}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
        <div>
          <h3>粘贴你改过的话术</h3>
          <label htmlFor="chkIn" className="hint">风险词会标红，鼠标放上去看原因。</label>
          <textarea id="chkIn" placeholder="把要检查的话术粘贴到这里" value={text} onChange={e => setText(e.target.value)} />
          <div id="chkOut">{text ? <Hl s={text} on /> : <span className="hint">结果会显示在这里</span>}</div>
          <div className="hint" id="chkSum">
            {!text ? '' : found.length ? `找到 ${Object.entries(cnt).map(([c, n]) => `${c} ${n} 处`).join('、')}` : '没查到常见风险词。'}
          </div>
        </div>
      </div>
    </section>
  );
}
