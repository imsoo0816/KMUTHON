import { describe, expect, it } from 'vitest';
import { classDatesInWeek, scheduleSummary } from './schedule';

describe('시간표 한 줄 요약', () => {
  it('같은 시간의 요일을 묶는다', () => {
    expect(scheduleSummary([{ weekday: 3, startTime: '10:00', endTime: '11:30' }, { weekday: 1, startTime: '10:00', endTime: '11:30' }])).toBe('월, 수 | 10:00~11:30');
  });
  it('시간이 다르면 나눠서 이어 붙인다', () => {
    expect(scheduleSummary([{ weekday: 5, startTime: '13:00', endTime: '14:00' }, { weekday: 2, startTime: '09:00', endTime: '10:30' }])).toBe('화 | 09:00~10:30 · 금 | 13:00~14:00');
  });
  it('시간표가 없으면 안내한다', () => {
    expect(scheduleSummary([])).toBe('등록된 시간 없음');
  });
});
describe('주차 안의 수업일', () => {
  it('시간표 요일에 맞는 날짜를 고른다', () => {
    expect(classDatesInWeek([{ weekday: 1 }, { weekday: 3 }], '2026-09-14', '2026-09-20')).toEqual(['2026-09-14', '2026-09-16']);
  });
  it('학기 시작 전 요일은 빼고 같은 요일은 한 번만 넣는다', () => {
    expect(classDatesInWeek([{ weekday: 1 }, { weekday: 3 }, { weekday: 3 }], '2026-09-01', '2026-09-06')).toEqual(['2026-09-02']);
  });
});
