import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isAtScrollEnd, PULL_REFRESH_THRESHOLD, upwardPullDistance } from '../lib/pull-refresh';

export function ArchivePullRefresh({ children, refreshing, onRefresh }: {
  children: ReactNode; refreshing: boolean; onRefresh: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(0);
  useEffect(() => {
    const screen = root.current?.closest<HTMLElement>('.screen');
    if (!screen) return;
    let start: { x: number; y: number; id: number } | null = null;
    let pulled = 0;
    const reset = () => { start = null; pulled = 0; setDistance(0); };
    const onStart = (event: TouchEvent) => {
      reset();
      const target = event.target as Element | null;
      if (refreshing || event.touches.length !== 1 || target?.closest('input, select, textarea') ||
          !isAtScrollEnd(screen.scrollTop, screen.scrollHeight, screen.clientHeight)) return;
      const touch = event.touches[0];
      start = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      if (event.touches.length !== 1 || !isAtScrollEnd(screen.scrollTop, screen.scrollHeight, screen.clientHeight)) {
        reset(); return;
      }
      const touch = Array.from(event.touches).find(t => t.identifier === start?.id);
      if (!touch) { reset(); return; }
      pulled = upwardPullDistance(start.x, start.y, touch.clientX, touch.clientY);
      if (pulled > 12 && event.cancelable) event.preventDefault();
      setDistance(pulled > 12 ? pulled : 0);
    };
    const onEnd = () => {
      const shouldRefresh = pulled >= PULL_REFRESH_THRESHOLD;
      reset();
      if (shouldRefresh) onRefresh();
    };
    screen.addEventListener('touchstart', onStart, { passive: true });
    screen.addEventListener('touchmove', onMove, { passive: false });
    screen.addEventListener('touchend', onEnd);
    screen.addEventListener('touchcancel', reset);
    return () => {
      screen.removeEventListener('touchstart', onStart);
      screen.removeEventListener('touchmove', onMove);
      screen.removeEventListener('touchend', onEnd);
      screen.removeEventListener('touchcancel', reset);
    };
  }, [onRefresh, refreshing]);

  return <div ref={root} className="archive-refresh">
    {children}
    <div className="archive-refresh-action">
      <button type="button" onClick={onRefresh} disabled={refreshing}>새로고침</button>
    </div>
    {(distance > 0 || refreshing) && <div className="archive-refresh-indicator" aria-hidden="true">
      {refreshing ? '새로고침 중…' : distance >= PULL_REFRESH_THRESHOLD ? '놓으면 새로고침' : '위로 밀어 새로고침'}
    </div>}
    <span className="sr-only" role="status">{refreshing ? '아카이브를 새로고침하는 중이에요.' : ''}</span>
  </div>;
}
