import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { resultMessage, uploadEach } from './importer';

describe('기존 사진 일괄 저장', () => {
  it('실패해도 나머지를 계속 저장하고 사진별 결과를 남긴다', async () => {
    const sent: string[] = []; const seen: string[] = [];
    const results = await uploadEach([{ id: 'a' }, { id: 'b' }, { id: 'c' }], async item => {
      sent.push(item.id);
      if (item.id === 'b') throw new ApiError('10MB 이하의 JPEG, PNG, WebP 이미지를 선택해 주세요.', 'UNSUPPORTED_IMAGE', 400);
    }, r => seen.push(r.id));
    expect(sent).toEqual(['a', 'b', 'c']);
    expect(seen).toEqual(['a', 'b', 'c']);
    expect(results).toEqual([{ id: 'a', ok: true }, { id: 'b', ok: false, error: '10MB 이하의 JPEG, PNG, WebP 이미지를 선택해 주세요.' }, { id: 'c', ok: true }]);
    expect(resultMessage(results)).toBe('2장 저장, 1장 실패했어요. 실패한 사진만 다시 저장할 수 있어요.');
  });
  it('결과 문구', () => {
    expect(resultMessage([{ id: 'a', ok: true }])).toBe('사진 1장을 저장했어요.');
    expect(resultMessage([{ id: 'a', ok: false }])).toBe('사진 1장을 저장하지 못했어요. 다시 시도해 주세요.');
  });
});
