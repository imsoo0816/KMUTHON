import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Scrolling for a bottom-sheet body:
 * - `--sb` holds the width the scrollbar takes, so CSS can take it out of the right padding and the
 *   content keeps the same left/right margins whether or not the sheet scrolls;
 * - `is-scrolling` is set only while the user scrolls, so the thin scrollbar shows just then.
 * Pass values that change the body's content as `deps` so the width is measured again.
 */
export function useSheetScroll<T extends HTMLElement>(deps: unknown[]) {
  const ref = useRef<T>(null);
  const [scrolling, setScrolling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => el.style.setProperty('--sb', `${el.offsetWidth - el.clientWidth}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onScroll = () => { setScrolling(true); clearTimeout(timer.current); timer.current = setTimeout(() => setScrolling(false), 700); };
  return { ref, onScroll, className: scrolling ? 'is-scrolling' : '' };
}
