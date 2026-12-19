import type { Semester } from './types';
const day = 86400000;
export function weekForDate(semester: Pick<Semester, 'startDate' | 'endDate'>, date: string): number | null {
  const start = Date.parse(semester.startDate + 'T00:00:00Z');
  const end = Date.parse(semester.endDate + 'T00:00:00Z');
  const current = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(current) || current < start || current > end) return null;
  const monday = start - ((new Date(start).getUTCDay() + 6) % 7) * day;
  return Math.floor((current - monday) / (7 * day)) + 1;
}
export function dateInZone(date: Date, timezone = 'Asia/Seoul') {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const p = Object.fromEntries(parts.map(v => [v.type, v.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function shortDate(date: string | null) { return date ? date.slice(5, 10).replace('-', '.') : '날짜 미확인'; }
export function photoTime(date: string | null) {
  return date ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(date)) : '촬영 일시 미확인';
}
export function defaultSemester() {
  const now = new Date(); const year = now.getFullYear(); const second = now.getMonth() >= 7;
  return { name: `${year}년 ${second ? 2 : 1}학기`, startDate: `${year}-${second ? '09-01' : '03-01'}`, endDate: `${year}-${second ? '12-18' : '06-19'}`, timezone: 'Asia/Seoul' };
}
/** Date chip on the course and week pages: "2026-09-14" → "9월 14일 (월)". */
export function chipDateLabel(day: string) {
  const date = new Date(day + 'T12:00:00Z');
  if (Number.isNaN(date.getTime())) return day;
  const weekday = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', weekday: 'short' }).format(date);
  return `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 (${weekday})`;
}
/** Heading for a gallery date group: "2026-12-18" → "12월 18일 금요일". */
export function galleryDateLabel(day: string) {
  const date = new Date(day + 'T12:00:00Z');
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'long' }).format(date);
}
