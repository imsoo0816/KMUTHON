import { describe, expect, it, vi } from 'vitest';
import { demoGallery } from './demo-gallery-data';
import { loadDemoGalleryFile } from './demo-gallery';

describe('synthetic demo photo gallery', () => {
  it('contains the 15 synthetic gallery images with local PNG names', () => {
    expect(demoGallery).toHaveLength(15);
    expect(demoGallery.filter(p => p.id.startsWith('gallery_class_'))).toHaveLength(6);
    expect(demoGallery.filter(p => p.id.startsWith('gallery_daily_'))).toHaveLength(9);
    expect(new Set(demoGallery.map(p => p.id)).size).toBe(15);
    for (const item of demoGallery) {
      expect(item.asset).toMatch(/^gallery_(class|daily)_[0-9]+\.png$/);
    }
  });
  it('uploads the selected fixture bytes as a PNG and reports a missing asset', async () => {
    const mock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), { status: 200 })) as unknown as typeof fetch;
    const file = await loadDemoGalleryFile('/demo-gallery/example.png', mock);
    expect(file.type).toBe('image/png'); expect(file.size).toBe(3);
    const missing = vi.fn().mockResolvedValue(new Response(null, { status: 404 })) as unknown as typeof fetch;
    await expect(loadDemoGalleryFile('/missing.png', missing)).rejects.toThrow('시연용 사진을 불러오지 못했어요.');
  });
});
