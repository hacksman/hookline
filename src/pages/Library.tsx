import { useRef, useState } from 'react';
import { makeCtx, missing } from '../../shared/engine';
import { colorBg } from '../components/Art';
import { toneOf } from '../components/StageView';
import { useDocumentTitle, useUI } from '../components/ui';
import { Link, navigate } from '../router';
import { STATIC } from '../site';
import { download, duplicate, exportBundle, importBundle, isBuiltin, listEntries, loadScript, loadState, removeScript, type Entry } from '../store';

const SOURCE: Record<Entry['source'], string> = { sample: '示例', ai: 'AI 生成', import: '导入', copy: '副本' };

const when = (t: number) => {
  if (!t) return '';
  const d = new Date(t);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export default function Library() {
  useDocumentTitle('Hookline 直播话术');
  const { toast } = useUI();
  const [list, setList] = useState(listEntries);
  const [warn, setWarn] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => setList(listEntries());

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    setErr('');
    setWarn([]);
    try {
      const { entry, warnings } = importBundle(await f.text());
      refresh();
      setWarn(warnings);
      toast(`已导入：${entry.product}`);
      if (!warnings.length) navigate(`/s/${entry.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      if (file.current) file.current.value = '';
    }
  };

  return (
    <>
      <section className="mast">
        <div className="in">
          <p className="kicker"><span className="en">Live script studio</span><i className="sep" />给带货主播的话术工作台</p>
          <h1>一轮讲透，<br /><em>再上车。</em></h1>
          <p className="lead">按你自己的框架写整轮口播：场景开场、价格钩子、塑品、过款式、算账上车。开播前填真实价格自动算账，提词器照着念，违禁词自检，一键出 PDF。</p>
          <div className="mast-acts">
            {!STATIC && <Link to="/new" className="btn pri">AI 生成新话术</Link>}
            <button type="button" className={STATIC ? 'btn pri' : 'btn'} onClick={() => file.current?.click()}>导入 JSON</button>
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => onImport(e.target.files?.[0])} />
          </div>
          <div className="feats">
            <div className="tone-terra"><b>01 · Write</b>按框架写一整轮，几个开场换着用</div>
            <div className="tone-sage"><b>02 · Price</b>填真实价格，折扣、省多少自动算</div>
            <div className="tone-butter"><b>03 · On air</b>提词器念稿，违禁词自检，出 PDF</div>
          </div>
        </div>
      </section>

      <div className="in page">
        {err && <p className="notice err" role="alert">导入失败：{err}</p>}
        {warn.length > 0 && (
          <div className="notice" role="status">
            导入成功，但有几处需要看一下：
            <ul>{warn.map(w => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
        <div className="sect-h">
          <h2><span className="en">Library</span>话术库 · {list.length} 份</h2>
          <p>都存在这台设备的浏览器里，换设备用“导出”带走。</p>
        </div>
        <div className="lib">
          {list.map((e, i) => {
            const s = loadScript(e.id);
            if (!s) return null;
            const ctx = makeCtx(s, loadState(s).values);
            const req = ctx.fields.filter(f => f.required).length;
            const miss = missing(ctx).length;
            return (
              <article className={`card ${toneOf(i)}`} key={e.id}>
                <div className="tile">
                  <b>{[...s.meta.product.replace(/^[\s\d]+/, '')][0] ?? '话'}</b>
                  <span>{SOURCE[e.source]}</span>
                </div>
                <div className="body">
                  <h3><Link to={`/s/${e.id}`}>{s.meta.product}</Link></h3>
                  <div className="meta">
                    <span>{s.hooks.length} 个开场</span>
                    <span>{s.stages.length} 段</span>
                    <span>{s.faq.length} 条快答</span>
                    {s.variants.length > 0 && (
                      <span className="sw" title={s.variants.map(v => v.name).join('、')}>
                        {s.variants.slice(0, 8).map(v => <i key={v.name} style={{ background: colorBg(v.color) }} />)}
                      </span>
                    )}
                  </div>
                  {req > 0 && (
                    <>
                      <div className="mini"><i className={miss ? '' : 'full'} style={{ width: `${Math.max(4, ((req - miss) / req) * 100)}%` }} /></div>
                      <div className="meta"><span>开播准备 {req - miss}/{req}</span>{e.updatedAt > 0 && <span>{when(e.updatedAt)} 改过</span>}</div>
                    </>
                  )}
                  <div className="row">
                    <Link to={`/s/${e.id}`} className="btn pri sm">打开</Link>
                    <Link to={`/s/${e.id}/print`} className="btn sm">PDF</Link>
                    <button type="button" className="btn sm" onClick={() => { const n = duplicate(e.id); refresh(); if (n) toast('已复制一份'); }}>复制一份</button>
                    <button type="button" className="btn sm" onClick={() => { const t = exportBundle(e.id); if (t) download(`${s.meta.product}-话术.json`, t); }}>导出</button>
                    {!isBuiltin(e.id) && (
                      <button type="button" className="btn sm danger" onClick={() => { if (confirm(`删除“${s.meta.product}”？删除后找不回来。`)) { removeScript(e.id); refresh(); } }}>删除</button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </>
  );
}
