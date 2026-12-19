import { describe, expect, it } from 'vitest';
import { dateInZone, weekForDate } from './dates';

const semester = { startDate: '2026-09-01', endDate: '2026-12-18' };
describe('학기 주차 계산', () => {
  it('개강일이 포함된 주의 월요일을 기준으로 계산한다', () => {
    expect(weekForDate(semester, '2026-09-01')).toBe(1);
    expect(weekForDate(semester, '2026-09-06')).toBe(1);
    expect(weekForDate(semester, '2026-09-07')).toBe(2);
    expect(weekForDate(semester, '2026-09-14')).toBe(3);
  });
  it('학기 밖의 사진은 직접 분류하도록 반환한다', () => {
    expect(weekForDate(semester, '2026-08-31')).toBeNull();
    expect(weekForDate(semester, '2026-12-19')).toBeNull();
    expect(weekForDate(semester, 'invalid')).toBeNull();
  });
  it('학기 시간대의 날짜를 사용한다', () => {
    expect(dateInZone(new Date('2026-09-06T16:00:00Z'))).toBe('2026-09-07');
  });
});
