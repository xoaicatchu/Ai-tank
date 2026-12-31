import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import './Rail.css';

/** One row of choices that never wraps: swipe it, turn the wheel over it, or use the arrows with a mouse. The chosen one is brought into view. */
export function Rail({ at, children, className = '', ...rest }: { /** changes when another one is chosen */ at: string; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const box = useRef<HTMLDivElement>(null), seen = useRef(false), [end, setEnd] = useState({ l: false, r: false });
  const look = () => { const b = box.current; if (!b) return; const l = b.scrollLeft > 4, r = b.scrollLeft < b.scrollWidth - b.clientWidth - 4; setEnd((e) => (e.l === l && e.r === r ? e : { l, r })); };
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const push = (d: number) => box.current?.scrollBy({ left: d * box.current.clientWidth * 0.75, behavior: still() ? 'instant' : 'smooth' });
  useEffect(() => {
    const b = box.current!;
    const show = (behavior: ScrollBehavior) => { const e = b.querySelector<HTMLElement>('[aria-checked="true"],[aria-pressed="true"]'); if (e) b.scrollTo({ left: e.offsetLeft + e.offsetWidth / 2 - b.clientWidth / 2, behavior }); look(); };
    show(seen.current && !still() ? 'smooth' : 'instant'); seen.current = true;
    let first = true; const sized = new ResizeObserver(() => { if (first) first = false; else show('instant'); }); sized.observe(b); // it always reports once at the start
    return () => sized.disconnect();
  }, [at]);
  // React listens to the wheel passively, and the page must not move along
  useEffect(() => { const b = box.current!, f = (e: WheelEvent) => { if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || b.scrollWidth <= b.clientWidth) return; e.preventDefault(); b.scrollLeft += e.deltaY; }; b.addEventListener('wheel', f, { passive: false }); return () => b.removeEventListener('wheel', f); }, []);
  return <div className={`rail ${end.l ? 'more-l' : ''} ${end.r ? 'more-r' : ''} ${className}`}><div ref={box} data-scroll="x" className="rail-in" onScroll={look} {...rest}>{children}</div>
    <button type="button" tabIndex={-1} aria-hidden className="rail-go rail-l" onClick={() => push(-1)} /><button type="button" tabIndex={-1} aria-hidden className="rail-go rail-r" onClick={() => push(1)} /></div>;
}
