import { describe, expect, it, vi } from 'vitest';
import { demoGallery } from './demo-gallery-data';
import { loadDemoGalleryFile } from './demo-gallery';

describe('synthetic demo photo gallery', () => {
  it('contains the V2 photos with local PNG names and captured dates', () => {
    expect(demoGallery).toHaveLength(43);
    expect(demoGallery.filter(p => p.courseId === 'course_number_theory')).toHaveLength(12);
    expect(new Set(demoGallery.map(p => p.id)).size).toBe(43);
    for (const item of demoGallery) {
      expect(item.asset).toMatch(/^photo_[a-z0-9_]+\.png$/);
      expect(Number.isNaN(Date.parse(item.capturedAt))).toBe(false);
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
