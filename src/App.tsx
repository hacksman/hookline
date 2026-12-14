import { useMemo } from 'react';
import { AppBar, UIProvider } from './components/ui';
import Library from './pages/Library';
import NewScript from './pages/NewScript';
import PrintView from './pages/PrintView';
import Workspace from './pages/Workspace';
import { Link, usePath } from './router';
import { STATIC } from './site';
import { loadScript } from './store';

function NotFound({ what }: { what: string }) {
  return (
    <div className="in page">
      <div className="empty">
        <p>{what}</p>
        <Link to="/" className="btn">回到话术库</Link>
      </div>
    </div>
  );
}

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export default function App() {
  const path = usePath();
  const m = /^\/s\/([^/]+)(\/print)?\/?$/.exec(path);
  const id = m ? safeDecode(m[1]!) : null;
  const script = useMemo(() => (id ? loadScript(id) : null), [id]);

  let page;
  if (path === '/' || path === '') page = <Library />;
  else if (path === '/new') page = STATIC ? <NotFound what="这个网址是只读版，不能在线生成话术。要新话术，找发你链接的人，做好后会直接出现在话术库里；别人发来的话术文件，可以在话术库点“导入 JSON”打开。" /> : <NewScript />;
  else if (m && !script) page = <NotFound what="这份话术不在这台设备上。话术只存在当初打开它的浏览器里，可以在那边导出 JSON 再导入。" />;
  else if (m && script && m[2]) return <UIProvider><PrintView key={script.id} script={script} /></UIProvider>;
  else if (m && script) page = <Workspace key={script.id} script={script} />;
  else page = <NotFound what="没有这个页面。" />;

  return (
    <UIProvider>
      <AppBar />
      {page}
    </UIProvider>
  );
}
