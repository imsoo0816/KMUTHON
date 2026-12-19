import type { Schedule } from './types';

const shortWeekdays = ['월', '화', '수', '목', '금', '토', '일'];

/**
 * One line for a course's timetable, as in the Figma course sheet: "월, 수 | 10:00~11:30".
 * Days that share a time are joined; different times are separated by " · ".
 */
export function scheduleSummary(schedules: Pick<Schedule, 'weekday' | 'startTime' | 'endTime'>[]) {
  if (!schedules.length) return '등록된 시간 없음';
  const byTime = new Map<string, number[]>();
  for (const s of schedules) {
    const time = `${s.startTime}~${s.endTime}`;
    byTime.set(time, [...(byTime.get(time) || []), s.weekday]);
  }
  return [...byTime.entries()]
    .sort(([, a], [, b]) => Math.min(...a) - Math.min(...b))
    .map(([time, days]) => `${[...new Set(days)].sort((a, b) => a - b).map(d => shortWeekdays[d - 1]).join(', ')} | ${time}`)
    .join(' · ');
}

/**
 * Class days inside one week, for the date chips on the course and week pages.
 * `start`/`end` are the week's ISO dates (already clamped to the semester by the API).
 */
export function classDatesInWeek(schedules: Pick<Schedule, 'weekday'>[], start: string, end: string) {
  const days = new Set(schedules.map(s => s.weekday));
  const result: string[] = [];
  const last = Date.parse(end + 'T00:00:00Z');
  for (let t = Date.parse(start + 'T00:00:00Z'); Number.isFinite(t) && t <= last; t += 86400000) {
    const date = new Date(t);
    if (days.has(((date.getUTCDay() + 6) % 7) + 1)) result.push(date.toISOString().slice(0, 10));
  }
  return result;
}
