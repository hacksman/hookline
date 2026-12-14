import { useEffect, useRef, useState } from 'react';
import { FRAMEWORK_MAX, GEN_FIELDS, PHASES, progressOf, type GenEvent, type GenInput } from '../../shared/gen';
import { DEFAULT_FRAMEWORK } from '../../shared/standard';
import { useDocumentTitle } from '../components/ui';
import { Link, navigate } from '../router';
import { saveScript } from '../store';

const DRAFT = 'hookline:draft:new';
const CODE = 'hookline:access-code';
const EMPTY: GenInput = { product: '', brand: '', info: '', variants: '', skus: '', audience: '', room: '', price: '', framework: DEFAULT_FRAMEWORK, extra: '' };

interface Health { ai: boolean; needsCode: boolean; model: string }
type Run =
  | { s: 'idle' }
  | { s: 'running'; started: number; text: string; thinking: string; model: string }
  | { s: 'done'; id: string; product: string; warnings: string[]; seconds: number }
  | { s: 'error'; message: string };

const loadDraft = (): GenInput => {
  try {
    return { ...EMPTY, ...(JSON.parse(localStorage.getItem(DRAFT) || '{}') as Partial<GenInput>) };
  } catch {
    return EMPTY;
  }
};

export default function NewScript() {
  useDocumentTitle('AI 生成话术 · Hookline');
  const [input, setInput] = useState<GenInput>(loadDraft);
  const [code, setCode] = useState(() => localStorage.getItem(CODE) ?? '');
  const [health, setHealth] = useState<Health | null>(null);
  const [healthErr, setHealthErr] = useState(false);
  const [run, setRun] = useState<Run>({ s: 'idle' });
  const [now, setNow] = useState(Date.now());
  const abort = useRef<AbortController | null>(null);
  const side = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch('/api/health').then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(setHealth).catch(() => setHealthErr(true));
    return () => abort.current?.abort();
  }, []);
  useEffect(() => { localStorage.setItem(DRAFT, JSON.stringify(input)); }, [input]);
  useEffect(() => {
    if (run.s !== 'running') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [run.s]);

  const set = (k: keyof GenInput, v: string) => setInput(x => ({ ...x, [k]: v }));
  const ready = input.product.trim() && input.info.trim() && input.framework.trim();

  const start = async () => {
    if (!ready) return;
    localStorage.setItem(CODE, code);
    const ac = new AbortController();
    abort.current = ac;
    const started = Date.now();
    setNow(started);
    setRun({ s: 'running', started, text: '', thinking: '', model: '' });
    requestAnimationFrame(() => side.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(code ? { 'x-hookline-code': code } : {}) },
        body: JSON.stringify(input),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error ?? `服务器返回 ${res.status}`);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '', text = '', thinking = '', model = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i: number;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as GenEvent;
          if (ev.type === 'start') model = ev.model;
          else if (ev.type === 'thinking') thinking = (thinking + ev.text).slice(-600);
          else if (ev.type === 'delta') text += ev.text;
          else if (ev.type === 'error') throw new Error(ev.message);
          else if (ev.type === 'done') {
            const entry = saveScript(ev.script, 'ai');
            if (ev.warnings.length) setRun({ s: 'done', id: entry.id, product: entry.product, warnings: ev.warnings, seconds: ev.seconds });
            else navigate(`/s/${entry.id}`);
            return;
          }
          setRun({ s: 'running', started, text, thinking, model });
        }
      }
      throw new Error('连接断开了，话术没有写完。可以再试一次。');
    } catch (e) {
      if (ac.signal.aborted) setRun({ s: 'idle' });
      else setRun({ s: 'error', message: (e as Error).message });
    } finally {
      abort.current = null;
    }
  };

  const off = health && !health.ai;

  return (
    <>
      <section className="mast">
        <div className="in">
          <p className="kicker"><span className="en">New script</span><i className="sep" />AI 生成</p>
          <h1>把商品交给 AI，<br /><em>写一整轮。</em></h1>
          <p className="lead">填商品信息和你的话术框架，写出能直接念的口播：几个场景开场、价格钩子、塑品、过款式、算账上车、快讲版和弹幕快答。价格、销量这些数字不让 AI 编，开播前在设置里填。</p>
        </div>
      </section>
      <div className="in page">
        {healthErr && <p className="notice err">连不上生成服务。本地开发请用 <span className="mono">pnpm dev</span> 启动；已经部署的话检查 Worker 是否正常。</p>}
        {off && (
          <div className="notice">
            服务器还没配置 Claude API Key，暂时不能生成。管理员在 Cloudflare 里加上密钥 <span className="mono">ANTHROPIC_API_KEY</span> 就能用（本地开发写在 <span className="mono">.dev.vars</span>）。现在可以先用<Link to="/">话术库</Link>里的示例，或者导入 JSON。
          </div>
        )}
        <div className="gen">
          <form className="panel" onSubmit={e => { e.preventDefault(); void start(); }}>
            <h2><span className="en">01</span>商品信息</h2>
            <p className="sub">带 <span className="req">*</span> 的必填。写得越具体，话术越像你自己会说的话。</p>
            {GEN_FIELDS.map(f => (
              <div className="f" key={f.key}>
                <label htmlFor={`g-${f.key}`}>{f.label}{f.required && <span className="req">*</span>}</label>
                {f.rows === 1 ? (
                  <input id={`g-${f.key}`} value={input[f.key]} maxLength={f.max} placeholder={f.hint} onChange={e => set(f.key, e.target.value)} />
                ) : (
                  <textarea id={`g-${f.key}`} rows={f.rows} value={input[f.key]} maxLength={f.max} placeholder={f.hint} onChange={e => set(f.key, e.target.value)} />
                )}
              </div>
            ))}
            {health?.needsCode && (
              <div className="f">
                <label htmlFor="g-code">访问码<span className="req">*</span></label>
                <input id="g-code" value={code} onChange={e => setCode(e.target.value)} placeholder="管理员给你的访问码" autoComplete="off" />
              </div>
            )}
            <div className="gen-acts">
              <button type="submit" className="btn pri" disabled={!ready || run.s === 'running' || !!off || (health?.needsCode && !code)}>
                {run.s === 'running' ? '正在生成…' : '开始生成'}
              </button>
              {run.s === 'running' && <button type="button" className="btn" onClick={() => abort.current?.abort()}>停止</button>}
              <p className="hint">一整份大约要几分钟，生成时别关这个页面。填的内容会自动保存在这台设备上。</p>
            </div>
          </form>

          <div className="side" ref={side}>
            {run.s === 'idle' ? (
              <div className="panel butter">
                <h2><span className="en">02</span>主播的话术框架</h2>
                <p className="sub">AI 会按这个框架组织段落。默认是一套常用的带货框架（场景带入 → 价格钩子 → 塑品 → 关注上车 → 过款式 → 算账上车），可以换成你自己的。</p>
                <div className="f">
                  <label htmlFor="g-framework">框架<span className="req">*</span></label>
                  <textarea id="g-framework" className="tall" value={input.framework} maxLength={FRAMEWORK_MAX} onChange={e => set('framework', e.target.value)} />
                </div>
                <button type="button" className="btn" onClick={() => set('framework', DEFAULT_FRAMEWORK)}>恢复默认框架</button>
              </div>
            ) : (
              <Progress run={run} now={now} onRetry={() => void start()} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function Progress({ run, now, onRetry }: { run: Run; now: number; onRetry: () => void }) {
  if (run.s === 'error') {
    return (
      <div className="panel" role="alert">
        <h2>没有生成成功</h2>
        <p className="notice err">{run.message}</p>
        <button type="button" className="btn pri" onClick={onRetry}>再试一次</button>
      </div>
    );
  }
  if (run.s === 'done') {
    return (
      <div className="panel done-p" role="status">
        <h2>写好了：{run.product}</h2>
        <p className="sub">用了 {run.seconds} 秒。整理格式时有几处需要你看一下：</p>
        <ul>{run.warnings.map(w => <li key={w}>{w}</li>)}</ul>
        <Link to={`/s/${run.id}`} className="btn pri">打开话术</Link>
      </div>
    );
  }
  if (run.s !== 'running') return null;
  const { phase, names, live } = progressOf(run.text);
  const secs = Math.max(0, Math.round((now - run.started) / 1000));
  return (
    <div className="panel prog" role="status" aria-live="polite">
      <div className="prog-h">
        <h2><span className="en"><span className="dotlive" />Writing</span>正在写话术</h2>
        <span className="clock" aria-label={`已用 ${Math.floor(secs / 60)} 分 ${secs % 60} 秒`}>{String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}</span>
      </div>
      <div className="bar2"><i style={{ width: `${Math.min(96, Math.max(3, Math.round((run.text.length / 42000) * 100)))}%` }} /></div>
      <ol className="phases">
        {PHASES.map((p, i) => (
          <li key={p} className={i < phase ? 'done' : i === phase ? 'on' : ''}>
            <span>{p}{i === phase && names.length > 0 && <small>：{names.join('、')}</small>}</span>
          </li>
        ))}
      </ol>
      <div className="live">
        <span className="lab">{phase === 0 ? 'AI 正在构思' : '正在写'}</span>
        {phase === 0 ? (run.thinking ? run.thinking.slice(-160) : '先通读商品信息和你的框架，想清楚开场和卖点怎么排…') : live || '…'}
      </div>
      {run.model && <p className="hint" style={{ margin: 0 }}>模型：<span className="mono">{run.model}</span></p>}
    </div>
  );
}
