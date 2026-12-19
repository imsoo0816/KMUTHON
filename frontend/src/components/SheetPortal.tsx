import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Renders a bottom sheet over the whole phone frame (status bar and safe-area padding included),
 *  not just over the page that opened it. */
export function SheetPortal({ children }: { children: ReactNode }) {
  const frame = document.querySelector('.app-frame');
  return frame ? createPortal(children, frame) : <>{children}</>;
}
