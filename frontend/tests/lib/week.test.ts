import { describe, expect, it } from 'vitest';
import { getWeekNumberAt, getWeekNumberForDate, getWeekRange, getTotalWeeks } from '../../src/lib/week';
import type { Semester } from '../../src/types/api';

const semester: Semester = {
  id: 's',
  name: '2026년 2학기',
  startDate: '2026-09-01', // 화요일
  endDate: '2026-12-18',
  timezone: 'Asia/Seoul',
};

describe('학기 주차 계산 (§6.1)', () => {
  it('개강일이 포함된 월~일 주가 1주차', () => {
    expect(getWeekNumberForDate(semester, '2026-09-01')).toBe(1);
    expect(getWeekNumberForDate(semester, '2026-09-06')).toBe(1);
    expect(getWeekNumberForDate(semester, '2026-09-07')).toBe(2);
    expect(getWeekNumberForDate(semester, '2026-09-14')).toBe(3);
  });

  it('학기 밖이면 null, 종강일은 포함', () => {
    expect(getWeekNumberForDate(semester, '2026-08-31')).toBeNull();
    expect(getWeekNumberForDate(semester, '2026-12-19')).toBeNull();
    expect(getWeekNumberForDate(semester, '2026-12-18')).toBe(16);
    expect(getTotalWeeks(semester)).toBe(16);
  });

  it('1주차 표시 범위는 개강일부터', () => {
    expect(getWeekRange(semester, 1)).toEqual({ weekNumber: 1, startDate: '2026-09-01', endDate: '2026-09-06' });
    expect(getWeekRange(semester, 3)).toEqual({ weekNumber: 3, startDate: '2026-09-14', endDate: '2026-09-20' });
    expect(getWeekRange(semester, 16).endDate).toBe('2026-12-18');
  });

  it('학기 시간대 기준으로 날짜를 해석', () => {
    // UTC 9/13 15:30 = 서울 9/14 00:30 (월) → 3주차
    expect(getWeekNumberAt(semester, new Date('2026-09-13T15:30:00Z'))).toBe(3);
    expect(getWeekNumberAt(semester, new Date('2026-09-13T14:30:00Z'))).toBe(2);
  });
});
