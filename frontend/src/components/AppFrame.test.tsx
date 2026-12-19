import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const variants = [undefined, 'home', 'camera', 'archive', 'detail'] as const;

it('omits the simulated status bar in every device layout', async () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  const { AppFrame } = await import('./AppFrame');
  for (const variant of variants) {
    const html = renderToStaticMarkup(<AppFrame variant={variant}><main /></AppFrame>);
    expect(html).toContain('data-display="device"');
    expect(html).not.toMatch(/status-bar|status-island|9:41/);
    expect(html).toContain('<main>');
  }
});

it('keeps one desktop status bar and never draws over the home wallpaper', async () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  const { AppFrame } = await import('./AppFrame');
  for (const variant of variants) {
    const html = renderToStaticMarkup(<AppFrame variant={variant}><main /></AppFrame>);
    expect(html).toContain('data-display="preview"');
    expect(html.match(/class="status-bar"/g) ?? []).toHaveLength(variant === 'home' ? 0 : 1);
  }
});
