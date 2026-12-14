import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { stripBase, withBase } from './site';

/** 路由里的路径都是站内路径（/、/s/xxx），网站放在子路径下时由 site.ts 加减前缀 */
const subscribe = (cb: () => void) => {
  addEventListener('popstate', cb);
  return () => removeEventListener('popstate', cb);
};

export const usePath = () => useSyncExternalStore(subscribe, () => stripBase(location.pathname));

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (opts.replace) history.replaceState(null, '', withBase(to));
  else history.pushState(null, '', withBase(to));
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
}

export function Link({ to, onClick, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={withBase(to)} onClick={go} {...rest} />;
}
