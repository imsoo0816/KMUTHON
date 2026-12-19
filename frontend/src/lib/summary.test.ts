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

it('removes only the old demo banner from displayed and exported summaries', async () => {
  const { displaySummary } = await import('./summary');
  expect(displaySummary('[시연용 예시 요약: 사진과 내용이 다를 수 있습니다]\n핵심 개념\n페르마의 소정리')).toBe('핵심 개념\n페르마의 소정리');
  expect(displaySummary('[시연용 가상 요약] 실제 AI가 생성한 요약이 아닙니다.\n\n핵심 내용')).toBe('핵심 내용');
  expect(displaySummary('일반 요약\n[시연용 예시 요약: 사진과 내용이 다를 수 있습니다]')).toBe('일반 요약\n[시연용 예시 요약: 사진과 내용이 다를 수 있습니다]');
  expect(displaySummary(null)).toBeNull();
});

it('hides the legacy demo label at the start of photo text', async () => {
  const { displayText } = await import('./summary');
  expect(displayText('[시연용 예시 텍스트: 사진과 내용이 다를 수 있습니다]\n나눗셈 정리')).toBe('나눗셈 정리');
  expect(displayText('나눗셈 정리\n[시연용 예시 텍스트: 사진과 내용이 다를 수 있습니다]')).toBe('나눗셈 정리\n[시연용 예시 텍스트: 사진과 내용이 다를 수 있습니다]');
  expect(displayText('[시연용 가상 분석] 실제 사진을 인식한 결과가 아닙니다.\n저장된 사진을 확인해 주세요.')).toBe('저장된 사진을 확인해 주세요.');
  expect(displayText(null)).toBeNull();
});
