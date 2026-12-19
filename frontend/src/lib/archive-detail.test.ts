import { describe, expect, it } from 'vitest';
import { captureDayLabel, groupPhotoDates } from '../components/ArchiveDetailUI';
import type { Photo } from './types';

const photo = (id: string, capturedAt: string | null) => ({ id, capturedAt } as Photo);
describe('과목 및 주차 상세의 촬영 날짜', () => {
  it('학기 시간대로 같은 날짜의 사진을 묶는다', () => {
    const groups = groupPhotoDates([
      photo('a', '2026-09-13T16:00:00Z'), photo('b', '2026-09-14T08:00:00Z'),
      photo('c', '2026-09-15T16:00:00Z'), photo('d', null),
    ], 'Asia/Seoul');
    expect(groups.map(([day, photos]) => [day, photos.length])).toEqual([
      ['2026-09-14', 2], ['2026-09-16', 1], ['', 1],
    ]);
  });
  it('요일을 포함한 날짜 칩과 미확인 문구를 표시한다', () => {
    expect(captureDayLabel('2026-09-14')).toBe('9월 14일 (월)');
    expect(captureDayLabel('')).toBe('촬영 날짜 미확인');
  });
});
