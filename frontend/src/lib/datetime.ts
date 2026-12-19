/**
 * 시간대 처리 유틸. 학기 timezone(기본 Asia/Seoul) 기준의 날짜·시각을 다룹니다.
 * 외부 라이브러리 없이 Intl API만 사용합니다.
 */
import type { ISODateString, Weekday } from '../types/api';

export const DEFAULT_TIMEZONE = 'Asia/Seoul';

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: Weekday;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 날짜만으로 ISO 요일 계산 (1=월 … 7=일) */
export function isoWeekdayOf(year: number, month: number, day: number): Weekday {
  const js = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=일
  return (js === 0 ? 7 : js) as Weekday;
}

export function getZonedParts(date: Date, timeZone: string = DEFAULT_TIMEZONE): ZonedParts {
  const parts: Record<string, number> = {};
  for (const p of getFormatter(timeZone).formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
    weekday: isoWeekdayOf(parts.year, parts.month, parts.day),
  };
}

/** 시간대 기준 'YYYY-MM-DD' */
export function toLocalDateString(date: Date, timeZone: string = DEFAULT_TIMEZONE): ISODateString {
  const p = getZonedParts(date, timeZone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** 시간대 기준 'HH:mm' */
export function toLocalTimeString(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const p = getZonedParts(date, timeZone);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** 지정 시간대의 UTC 오프셋(ms). 예: Asia/Seoul → +9h */
function getOffsetMs(date: Date, timeZone: string): number {
  const p = getZonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** 시간대 기준 벽시계 시각 → 실제 시각(Date). EXIF처럼 시간대가 없는 값을 해석할 때 사용 */
export function zonedTimeToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string = DEFAULT_TIMEZONE,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  let result = guess - getOffsetMs(new Date(guess), timeZone);
  // 서머타임 경계 보정 (Asia/Seoul은 해당 없음)
  const second2 = guess - getOffsetMs(new Date(result), timeZone);
  if (second2 !== result) result = second2;
  return new Date(result);
}

/** 오프셋 포함 ISO 문자열. 예: 2026-09-14T10:12:00+09:00 */
export function toZonedISOString(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const p = getZonedParts(date, timeZone);
  const offsetMin = Math.round(getOffsetMs(date, timeZone) / 60000);
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  return (
    `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}` +
    `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
  );
}

// ---------- 날짜 문자열 연산 (시간대 무관, 달력 날짜 기준) ----------

/** 'YYYY-MM-DD' → UTC 자정 기준 일 수 */
export function dateStringToDayNumber(date: ISODateString): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function dayNumberToDateString(dayNumber: number): ISODateString {
  const d = new Date(dayNumber * 86_400_000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function addDays(date: ISODateString, days: number): ISODateString {
  return dayNumberToDateString(dateStringToDayNumber(date) + days);
}

export function weekdayOfDateString(date: ISODateString): Weekday {
  const [y, m, d] = date.split('-').map(Number);
  return isoWeekdayOf(y, m, d);
}

/** 'HH:mm' → 분 */
export function hhmmToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function isValidHHmm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return dayNumberToDateString(dateStringToDayNumber(value)) === value;
}

// ---------- 표시용 포맷 (§9: 2026.09.14 10:12) ----------

export function formatDotDate(date: ISODateString): string {
  return date.replaceAll('-', '.');
}

/** ISO 문자열 → 'YYYY.MM.DD HH:mm' (학기 시간대 기준). null이면 null */
export function formatDotDateTime(iso: string | null | undefined, timeZone: string = DEFAULT_TIMEZONE) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${formatDotDate(toLocalDateString(date, timeZone))} ${toLocalTimeString(date, timeZone)}`;
}
