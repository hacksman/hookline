import { useCallback, useEffect, useRef, useState } from 'react';
import { label, parts, seq, tx, type Ctx } from '../../shared/engine';
import type { Line, ScriptState } from '../../shared/schema';
import { useUI } from './ui';

const CLS: Record<Line['t'], string> = { s: 'say', a: 'ask', d: 'act', n: 'tip' };

const Play = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>;
const Pause = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z" fill="currentColor" /></svg>;

/** 全屏提词器：自动滚动、调速、字号、镜像、可隐藏动作提示 */
export function Teleprompter({ ctx, st, onClose }: { ctx: Ctx; st: ScriptState; onClose: () => void }) {
  const { toast } = useUI();
  const root = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [ver, setVer] = useState<'full' | 'quick'>(st.ver);
  const [speed, setSpeed] = useState(50);
  const [fs, setFs] = useState(40);
  const [mirror, setMirror] = useState(false);
  const [acts, setActs] = useState(true);
  const [playing, setPlaying] = useState(false);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const back = () => text.current?.focus({ preventScroll: true });

  useEffect(() => {
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    back();
    return () => {
      document.documentElement.style.overflow = prev;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const el = text.current;
    if (!el) return;
    let last = 0, pos = el.scrollTop, raf = 0;
    const step = (t: number) => {
      if (last) {
        if (Math.abs(el.scrollTop - pos) > 3) pos = el.scrollTop;
        pos += (speedRef.current * Math.min(t - last, 100)) / 1000;
        el.scrollTop = pos;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { setPlaying(false); return; }
      }
      last = t;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const toggle = useCallback(() => setPlaying(p => !p), []);
  const faster = () => setSpeed(v => Math.min(200, v + 10));
  const slower = () => setSpeed(v => Math.max(10, v - 10));
  const bigger = () => setFs(v => Math.min(96, v + 4));
  const smaller = () => setFs(v => Math.max(20, v - 4));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.key === 'Escape') onClose();
      else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'SELECT' && tag !== 'INPUT') { e.preventDefault(); toggle(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); faster(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); slower(); }
      else if (e.key === '+' || e.key === '=') bigger();
      else if (e.key === '-') smaller();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, toggle]);

  const full = () => {
    const el = root.current;
    try {
      const p = el?.requestFullscreen?.();
      if (p) p.catch(() => toast('这个窗口不支持全屏'));
      else toast('这个窗口不支持全屏');
    } catch {
      toast('这个窗口不支持全屏');
    }
    back();
  };

  const rich = (l: Line) => parts(ctx, tx(l, st.ov)).map((p, i) => (p.b !== undefined ? <span key={i} className="bl">{label(ctx, p.b)}</span> : <span key={i}>{p.s}</span>));
  const items = seq(ctx, st, ver);

  return (
    <div className="tp" ref={root} role="dialog" aria-label="提词器" aria-modal="true">
      <div className="tp-top">
        <span className={`onair${playing ? '' : ' idle'}`}><span className="dotlive" />{playing ? 'ON AIR' : 'READY'}</span>
        <b>{ctx.script.meta.product} · {ver === 'quick' ? '快讲版' : '完整版'}</b>
        <button type="button" className="x" onClick={onClose}>关闭</button>
      </div>
      <div className="tpw">
        <div className="guide" aria-hidden="true" />
        <div id="tpText" ref={text} tabIndex={-1} onClick={toggle} style={{ ['--fs' as string]: `${fs}px`, transform: mirror ? 'scaleX(-1)' : undefined }}>
          <div className="col">
            {items.map((it, i) => {
              if ('h' in it) return <p key={i} className="h">{it.h}</p>;
              if ('sub' in it) return <p key={i} className="h2">{it.sub}</p>;
              if (it.t === 'n' || (it.t === 'd' && !acts)) return null;
              return <p key={i} className={CLS[it.t]}>{it.t === 'd' ? <>（{rich(it)}）</> : rich(it)}</p>;
            })}
          </div>
        </div>
      </div>
      <div className="tp-dock">
        <div className="grp2">
          <select aria-label="版本" value={ver} onChange={e => { setVer(e.target.value as 'full' | 'quick'); if (text.current) text.current.scrollTop = 0; }}>
            <option value="full">完整版</option>
            <option value="quick">快讲版</option>
          </select>
          <button type="button" onClick={() => { smaller(); back(); }} aria-label="字小一号">A-</button>
          <button type="button" onClick={() => { bigger(); back(); }} aria-label="字大一号">A+</button>
        </div>
        <label className="speed">
          慢
          <input type="range" min={10} max={200} step={10} value={speed} onChange={e => setSpeed(Number(e.target.value))} onPointerUp={back} aria-label="滚动速度" />
          快
        </label>
        <button type="button" className="play" onClick={() => { toggle(); back(); }} aria-label={playing ? '暂停' : '开始滚动'}>{playing ? <Pause /> : <Play />}</button>
        <div className="grp2">
          <button type="button" aria-pressed={mirror} onClick={() => { setMirror(m => !m); back(); }}>镜像</button>
          <button type="button" aria-pressed={acts} onClick={() => { setActs(a => !a); back(); }}>动作提示</button>
          <button type="button" onClick={full}>全屏</button>
        </div>
      </div>
    </div>
  );
}
