import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, usePath } from '../router';
import { STATIC } from '../site';
import { HookMark } from './Art';

export function AppBar() {
  const path = usePath();
  return (
    <div className="appbar noprint">
      <div className="in">
        <Link to="/" className="brand">
          <HookMark />
          <b>Hookline</b>
          <small>直播话术</small>
        </Link>
        <nav aria-label="主导航">
          <Link to="/" aria-current={path === '/' ? 'page' : undefined}>话术库</Link>
          {!STATIC && <Link to="/new" aria-current={path === '/new' ? 'page' : undefined}>AI 生成</Link>}
        </nav>
      </div>
    </div>
  );
}

interface UI {
  toast: (msg: string) => void;
  copy: (text: string, what: string) => Promise<void>;
}

const Ctx = createContext<UI>({ toast: () => {}, copy: async () => {} });
export const useUI = () => useContext(Ctx);

/** 提示条 + 复制（剪贴板不让写时，弹窗让人手动复制） */
export function UIProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('');
  const [on, setOn] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dlg = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  const toast = useCallback((m: string) => {
    setMsg(m);
    setOn(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), 1800);
  }, []);

  const copy = useCallback(async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`已复制${what}`);
    } catch {
      setManual(text);
    }
  }, [toast]);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (manual !== null) {
      if (!d.open) { try { d.showModal(); } catch { d.setAttribute('open', ''); } }
      area.current?.select();
    } else if (d.open) d.close();
  }, [manual]);

  return (
    <Ctx.Provider value={{ toast, copy }}>
      {children}
      <dialog ref={dlg} onClose={() => setManual(null)}>
        <p>浏览器不让直接写剪贴板，请全选下面的文字复制：</p>
        <textarea ref={area} readOnly value={manual ?? ''} />
        <button type="button" className="btn" onClick={() => setManual(null)}>关闭</button>
      </dialog>
      <div id="toast" className={on ? 'on' : ''} role="status" aria-live="polite">{msg}</div>
    </Ctx.Provider>
  );
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
