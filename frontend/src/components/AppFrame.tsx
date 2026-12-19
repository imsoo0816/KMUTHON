import { useSyncExternalStore, type ReactNode } from 'react';
import { StatusBar } from './StatusBar';

// Only a desktop preview needs a simulated phone. Keep the same mode across
// every route, including the home screen where the bar is part of the image.
const desktop = typeof window === 'undefined' ? undefined
  : window.matchMedia('(min-width: 601px) and (hover: hover) and (pointer: fine)');

function subscribe(listener: () => void) {
  desktop?.addEventListener('change', listener);
  return () => desktop?.removeEventListener('change', listener);
}
const isPreview = () => desktop?.matches ?? false;

type FrameProps = {
  variant?: 'home' | 'camera' | 'archive' | 'detail';
  children: ReactNode;
};

export function AppFrame({ variant, children }: FrameProps) {
  const preview = useSyncExternalStore(subscribe, isPreview, isPreview);
  const frame = variant ? ' app-frame--' + variant : '';
  return <div className={'app-frame' + frame} data-display={preview ? 'preview' : 'device'}>
    {preview && variant !== 'home' && <StatusBar />}
    {children}
  </div>;
}
