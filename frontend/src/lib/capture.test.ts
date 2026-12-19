import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { localDate, msUntilClassEnd, msUntilNextClassStart, uploadFailure } from './capture';
import type { CurrentClass } from './types';

const err = (code: string, status = 409) => new ApiError('x', code, status);

describe('촬영 저장 실패 처리', () => {
  it('오류 코드별 다음 동작', () => {
    expect(uploadFailure(err('NEEDS_MANUAL_SELECTION'))).toBe('select');
    expect(uploadFailure(err('INVALID_WEEK', 400))).toBe('select');
    expect(uploadFailure(err('CLASSIFICATION_CONFLICT'))).toBe('reclassify');
    expect(uploadFailure(err('UNSUPPORTED_IMAGE', 400))).toBe('discard');
    expect(uploadFailure(err('NETWORK', 0))).toBe('retry');
    expect(uploadFailure(err('INTERNAL_ERROR', 500))).toBe('retry');
    expect(uploadFailure(new Error('unknown'))).toBe('retry');
  });
});

describe('수업 종료 시각까지 남은 시간', () => {
  const matched: CurrentClass = { status: 'matched', course: { id: 'c', name: '디자인 연구' }, weekNumber: 3, schedule: { weekday: 1, startTime: '10:00', endTime: '12:00' } };
  it('학기 시간대 기준으로 계산한다', () => {
    expect(msUntilClassEnd(matched, 'Asia/Seoul', new Date('2026-09-14T11:59:00+09:00'))).toBe(60_000);
    expect(msUntilClassEnd(matched, 'Asia/Seoul', new Date('2026-09-14T10:30:30+09:00'))).toBe(89 * 60_000 + 30_000);
  });
  it('수업이 없거나 이미 끝났으면 null', () => {
    expect(msUntilClassEnd({ status: 'needs_manual_selection', reason: 'no_matching_schedule', suggestedWeekNumber: 3 }, 'Asia/Seoul')).toBeNull();
    expect(msUntilClassEnd(matched, 'Asia/Seoul', new Date('2026-09-14T12:00:00+09:00'))).toBeNull();
  });
  it('수동 지정 만료 판단용 날짜', () => {
    expect(localDate(new Date('2026-09-13T15:30:00Z'), 'Asia/Seoul')).toBe('2026-09-14');
  });
});

describe('다음 수업 시작까지 남은 시간', () => {
  // 2026-09-14 is a Monday.
  const timetable = [{ weekday: 1, startTime: '10:00' }, { weekday: 3, startTime: '09:00' }];
  it('오늘 남은 수업이 있으면 그 시작 시각까지', () => {
    expect(msUntilNextClassStart(timetable, 'Asia/Seoul', new Date('2026-09-14T09:59:30+09:00'))).toBe(30_000);
  });
  it('오늘 수업이 끝났으면 다음 수업 요일까지', () => {
    expect(msUntilNextClassStart(timetable, 'Asia/Seoul', new Date('2026-09-14T10:00:00+09:00'))).toBe((47 * 60) * 60_000);
  });
  it('한 주를 넘기면 다음 주 같은 요일', () => {
    expect(msUntilNextClassStart([{ weekday: 1, startTime: '10:00' }], 'Asia/Seoul', new Date('2026-09-14T11:00:00+09:00'))).toBe((7 * 24 - 1) * 3_600_000);
  });
  it('시간표가 없으면 null', () => {
    expect(msUntilNextClassStart([], 'Asia/Seoul')).toBeNull();
  });
});
