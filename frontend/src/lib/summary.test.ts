import { describe, expect, it } from 'vitest';
import { summaryAvailability } from './summary';
import type { WeekDetail } from './types';

const week = (counts: Partial<WeekDetail['analysisCounts']>, photos = 1) => ({
  photos: Array.from({ length: photos }, () => ({})),
  analysisCounts: { completed: 0, pending: 0, processing: 0, failed: 0, ...counts },
}) as unknown as WeekDetail;

describe('통합 요약 생성 가능 조건', () => {
  it('모든 사진의 분석이 끝나야 요약할 수 있다', () => {
    expect(summaryAvailability(week({ completed: 2 }, 2))).toEqual({ canGenerate: true, reason: null });
    expect(summaryAvailability(week({}, 0)).canGenerate).toBe(false);
    expect(summaryAvailability(week({ completed: 1, processing: 1 }, 2)).reason).toContain('분석이 끝나면');
    expect(summaryAvailability(week({ completed: 1, failed: 1, pending: 1 }, 3)).reason).toContain('2장');
  });
});
