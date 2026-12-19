import { describe, expect, it } from 'vitest';
import { scheduleSummary } from './schedule';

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
