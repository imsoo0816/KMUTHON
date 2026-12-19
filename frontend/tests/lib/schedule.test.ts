import { describe, expect, it } from 'vitest';
import { msUntilNextScheduleBoundary, resolveCurrentClass, validateSchedule } from '../../src/lib/schedule';
import type { Course, Semester } from '../../src/types/api';

const semester: Semester = {
  id: 's', name: '학기', startDate: '2026-09-01', endDate: '2026-12-18', timezone: 'Asia/Seoul',
};
const course = (id: string, weekday: 1 | 2 | 3, start: string, end: string): Course => ({
  id, semesterId: 's', name: id,
  schedules: [{ id: `${id}_s`, courseId: id, weekday, startTime: start, endTime: end }],
});
const courses = [course('design', 1, '10:00', '12:00'), course('math', 1, '12:00', '13:00')];
const at = (iso: string) => new Date(iso);

describe('현재 수업 판정 (§6.2)', () => {
  it('시간표가 하나 일치하면 matched', () => {
    const r = resolveCurrentClass(semester, courses, at('2026-09-14T10:12:00+09:00'));
    expect(r).toMatchObject({ status: 'matched', course: { id: 'design' }, weekNumber: 3, weekStartDate: '2026-09-14' });
  });

  it('시작 시각 포함, 종료 시각 제외', () => {
    expect(resolveCurrentClass(semester, courses, at('2026-09-14T10:00:00+09:00'))).toMatchObject({ course: { id: 'design' } });
    expect(resolveCurrentClass(semester, courses, at('2026-09-14T12:00:00+09:00'))).toMatchObject({ course: { id: 'math' } });
  });

  it('일치 없음 / 중복 / 학기 밖', () => {
    expect(resolveCurrentClass(semester, courses, at('2026-09-14T09:59:00+09:00'))).toEqual({
      status: 'needs_manual_selection', reason: 'no_matching_schedule', suggestedWeekNumber: 3,
    });
    const overlap = [...courses, course('art', 1, '11:00', '12:30')];
    expect(resolveCurrentClass(semester, overlap, at('2026-09-14T11:30:00+09:00'))).toMatchObject({ reason: 'ambiguous_schedule' });
    expect(resolveCurrentClass(semester, courses, at('2026-12-21T10:30:00+09:00'))).toEqual({
      status: 'needs_manual_selection', reason: 'outside_semester', suggestedWeekNumber: null,
    });
  });

  it('같은 과목의 일정이 겹치면 중복이 아님', () => {
    const c = course('design', 1, '10:00', '12:00');
    c.schedules.push({ id: 'x', courseId: 'design', weekday: 1, startTime: '11:00', endTime: '13:00' });
    expect(resolveCurrentClass(semester, [c], at('2026-09-14T11:30:00+09:00'))).toMatchObject({ status: 'matched' });
  });

  it('다음 경계까지 남은 시간', () => {
    expect(msUntilNextScheduleBoundary(semester, courses, at('2026-09-14T11:59:00+09:00'))).toBe(60_000);
    expect(msUntilNextScheduleBoundary(semester, courses, at('2026-09-14T09:00:30+09:00'))).toBe(59 * 60_000 + 30_000);
  });

  it('시간표 입력 검증', () => {
    expect(validateSchedule({ weekday: 1, startTime: '10:00', endTime: '12:00' })).toEqual([]);
    expect(validateSchedule({ weekday: 1, startTime: '12:00', endTime: '10:00' })[0].field).toBe('endTime');
    expect(validateSchedule({}).map((e) => e.field)).toEqual(['weekday', 'startTime', 'endTime']);
  });
});
