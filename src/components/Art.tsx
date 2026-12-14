import { useState } from 'react';
import type { Script, Variant } from '../../shared/schema';
import { withBase } from '../site';

/** 有图用图；图片还没放进来或加载失败时，退回线稿 / 色块 */
function Photo({ src, alt, className, fallback, eager }: { src?: string; alt: string; className: string; fallback: React.ReactNode; eager?: boolean }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) return <>{fallback}</>;
  return (
    <span className={`${className} photo`}>
      <img src={withBase(src)} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setBad(true)} />
      <em>示意图</em>
    </span>
  );
}

/** 内置花色：豹纹 */
export const colorFill = (c: string) => (c === 'leopard' ? 'url(#leo)' : c);
/** 用在 CSS 背景里（小圆点、色块） */
export const colorBg = (c: string) =>
  c === 'leopard'
    ? 'radial-gradient(circle at 30% 30%,#3A2414 22%,transparent 26%),radial-gradient(circle at 72% 68%,#3A2414 20%,transparent 24%),#C9A066'
    : c;

/** 页面里只放一次：豹纹花样 + 鞋子线稿 */
export function SvgDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <pattern id="leo" width="22" height="18" patternUnits="userSpaceOnUse">
          <rect width="22" height="18" fill="#C9A066" />
          <path d="M3 4c2-2 5-1 5 1s-3 3-5 2-1-2 0-3z" fill="#3A2414" />
          <path d="M13 10c1-2 4-2 5 0s-1 4-3 4-3-2-2-4z" fill="#3A2414" />
          <circle cx="15.5" cy="12" r="1.2" fill="#8A5A2E" />
          <path d="M17 2c1.2 0 2 1 1.4 2.2" stroke="#3A2414" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <path d="M6 12.5c-1 1-1 3 1 3.2" stroke="#3A2414" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </pattern>
        <symbol id="shoe" viewBox="0 0 240 130">
          <ellipse cx="112" cy="124" rx="104" ry="4.5" fill="rgba(0,0,0,.22)" />
          <path d="M182 83L210 81L207 122L189 122Z" style={{ fill: 'var(--c)' }} />
          <path d="M182 83L210 81L207 122L189 122Z" fill="rgba(0,0,0,.26)" />
          <path d="M199 82L210 81L207 122L201 122Z" fill="rgba(0,0,0,.18)" />
          <path d="M189 118L207 118L207 122L189 122Z" fill="#2A1D15" />
          <path d="M10 116C10 121 16 122 24 122L100 121C126 116 152 100 182 86L182 82C158 88 132 104 106 114C80 118 40 118 22 118C14 118 10 117 10 116Z" fill="#3A2A20" />
          <path d="M10 116C4 106 12 92 36 88C62 84 90 78 110 66C132 72 160 68 182 52C192 42 206 38 212 42C218 52 217 70 210 80L182 82C158 88 132 104 106 114C80 118 40 118 22 118C14 118 10 117 10 116Z" style={{ fill: 'var(--c)' }} stroke="rgba(30,18,10,.45)" strokeWidth="1.2" />
          <path d="M12 110C30 114 70 114 104 109C132 101 158 87 184 78L211 76L210 80L182 82C158 88 132 104 106 114C80 118 40 118 22 118C14 118 10 117 10 116Z" fill="rgba(30,15,5,.2)" />
          <path d="M197 44C207 40 214 46 214 56C216 66 214 74 210 80L204 80C208 70 208 56 197 44Z" fill="rgba(0,0,0,.13)" />
          <path d="M110 66C132 72 160 68 182 52C168 66 140 78 112 70Z" fill="rgba(0,0,0,.38)" />
          <path d="M16 100C22 92 30 89 40 88C64 84 88 78 104 70" fill="none" stroke="rgba(255,255,255,.62)" strokeWidth="2.4" strokeLinecap="round" />
        </symbol>
      </defs>
    </svg>
  );
}

const cssVar = (c: string) => ({ ['--c' as string]: colorFill(c) });

/** 页头插画：主推的两个款式 */
export function HeroArt({ script, eager }: { script: Script; eager?: boolean }) {
  const { meta, variants } = script;
  const stars = variants.filter(v => v.star);
  const pick = (stars.length ? stars : variants).slice(0, 2);
  if (meta.art === 'none' || !pick.length) return null;
  if (meta.heroImage) {
    const plain = { ...script, meta: { ...meta, heroImage: undefined } };
    return <Photo src={meta.heroImage} eager={eager} alt={`${pick.map(v => v.name).join('和')}的款式示意图`} className="hero-photo" fallback={<HeroArt script={plain} />} />;
  }
  if (meta.art === 'shoe') {
    const [back, front] = pick.length > 1 ? [pick[0]!, pick[1]!] : [pick[0]!, pick[0]!];
    return (
      <svg className="art" viewBox="0 0 330 190" role="img" aria-label={`${pick.map(v => v.name).join('和')}${meta.artBadge ? `，${meta.artBadge}` : ''}`}>
        <use href="#shoe" x="84" y="6" width="226" height="122" style={cssVar(back.color)} />
        <use href="#shoe" x="0" y="34" width="250" height="135" style={cssVar(front.color)} />
        {meta.artBadge && (
          <>
            <g stroke="#FFFFFF" strokeWidth="1.8" fill="none">
              <path d="M230 118.5V161" /><path d="M225 118.5H235" /><path d="M225 161H235" />
            </g>
            <text x="240" y="146" fill="#FFFFFF" fontSize="22" fontWeight="800" fontFamily="Anton, sans-serif" letterSpacing="1">{meta.artBadge}</text>
          </>
        )}
        {pick.length > 1 && <text x="268" y="24" fill="#FFFFFF" fontSize="13" fontWeight="700" textAnchor="middle">{back.name}</text>}
        <text x="64" y="186" fill="#FFFFFF" fontSize="13" fontWeight="700" textAnchor="middle">{front.name}</text>
      </svg>
    );
  }
  const all = [...stars, ...variants.filter(v => !v.star)].slice(0, 6);
  return (
    <div className="hero-sw" role="img" aria-label={`${variants.length} 个款式${stars.length ? `，主推${stars.map(v => v.name).join('、')}` : ''}`}>
      {all.map(v => (
        <span key={v.name} className={v.star ? 'star' : ''}>
          <i style={{ background: colorBg(v.color) }} />
          {v.name}
        </span>
      ))}
    </div>
  );
}

/** 款式卡片里的小图 */
export function VariantArt({ v, art, eager }: { v: Variant; art: Script['meta']['art']; eager?: boolean }) {
  if (v.image) return <Photo src={v.image} eager={eager} alt={`${v.name}的款式示意图`} className="shot" fallback={<VariantArt v={{ ...v, image: undefined }} art={art} />} />;
  if (art === 'shoe') {
    return (
      <svg viewBox="0 0 240 130" role="img" aria-label={`${v.name}的款式`}>
        <use href="#shoe" style={cssVar(v.color)} />
      </svg>
    );
  }
  return (
    <span className="swatch" role="img" aria-label={`${v.name}色块`}>
      <i style={{ background: colorBg(v.color) }} />
    </span>
  );
}

export function HookMark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="var(--red)" />
      <path d="M38 14v20a10 10 0 1 1-20 0" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M18 34l-5-6" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
      <circle cx="38" cy="13" r="4.5" fill="#F2CE7C" />
    </svg>
  );
}
