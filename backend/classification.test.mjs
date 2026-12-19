import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekForDate, classifyCurrentClass } from './classification.mjs';

const semester = { startDate: '2026-09-01', endDate: '2026-12-18', timezone: 'Asia/Seoul' };
const schedules = [{ weekday: 1, startTime: '10:00', endTime: '12:00', course: { id: 'a', name: '디자인 연구' } }];
test('week uses the Monday containing the first day, clipped to semester', () => {
  assert.deepEqual(weekForDate(semester, '2026-09-01'), { weekNumber: 1, weekStartDate: '2026-09-01', weekEndDate: '2026-09-06' });
  assert.equal(weekForDate(semester, '2026-09-14').weekNumber, 3);
  assert.equal(weekForDate(semester, '2026-08-31'), null);
  assert.equal(weekForDate(semester, '2026-12-19'), null);
});
test('classifies in semester timezone and includes start but excludes end', () => {
  assert.equal(classifyCurrentClass(semester, schedules, '2026-09-14T01:00:00Z').status, 'matched');
  assert.equal(classifyCurrentClass(semester, schedules, '2026-09-14T03:00:00Z').reason, 'no_matching_schedule');
  assert.throws(() => classifyCurrentClass(semester, schedules, '2026-09-14T10:00:00'));
});
test('requires manual selection for conflicting courses, but not overlapping slots of the same course', () => {
  const at = '2026-09-14T10:30:00+09:00';
  assert.equal(classifyCurrentClass(semester, [...schedules, { ...schedules[0] }], at).status, 'matched');
  assert.equal(classifyCurrentClass(semester, [...schedules, { ...schedules[0], course: { id: 'b', name: '다른 과목' } }], at).reason, 'ambiguous_schedule');
});
