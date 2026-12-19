/**
 * 학기 주차 계산 (§6.1).
 * 개강일이 포함된 월~일 주를 1주차로 하며, 학기 범위 밖이면 자동 배정하지 않습니다.
 */
import type { ISODateString, Semester } from '../types/api';
import {
  addDays,
  dateStringToDayNumber,
  toLocalDateString,
  weekdayOfDateString,
} from './datetime';

export interface WeekRange {
  weekNumber: number;
  /** UI 표시용 범위. 1주차 시작과 마지막 주차 끝은 학기 날짜에 맞춥니다. */
  startDate: ISODateString;
  endDate: ISODateString;
}

type SemesterRange = Pick<Semester, 'startDate' | 'endDate'>;

/** 개강일이 속한 주의 월요일 */
export function firstWeekMonday(startDate: ISODateString): ISODateString {
  return addDays(startDate, -(weekdayOfDateString(startDate) - 1));
}

/** 학기 내 날짜의 주차. 학기 밖이면 null */
export function getWeekNumberForDate(semester: SemesterRange, localDate: ISODateString): number | null {
  const day = dateStringToDayNumber(localDate);
  if (day < dateStringToDayNumber(semester.startDate) || day > dateStringToDayNumber(semester.endDate)) {
    return null;
  }
  const diff = day - dateStringToDayNumber(firstWeekMonday(semester.startDate));
  return Math.floor(diff / 7) + 1;
}

/** 실제 시각 → 학기 시간대 기준 주차. 학기 밖이면 null */
export function getWeekNumberAt(semester: Semester, at: Date): number | null {
  return getWeekNumberForDate(semester, toLocalDateString(at, semester.timezone));
}

export function getTotalWeeks(semester: SemesterRange): number {
  return getWeekNumberForDate(semester, semester.endDate) ?? 0;
}

export function getWeekRange(semester: SemesterRange, weekNumber: number): WeekRange {
  const monday = addDays(firstWeekMonday(semester.startDate), (weekNumber - 1) * 7);
  const sunday = addDays(monday, 6);
  const clampStart = dateStringToDayNumber(monday) < dateStringToDayNumber(semester.startDate);
  const clampEnd = dateStringToDayNumber(sunday) > dateStringToDayNumber(semester.endDate);
  return {
    weekNumber,
    startDate: clampStart ? semester.startDate : monday,
    endDate: clampEnd ? semester.endDate : sunday,
  };
}

/** 주차 선택 바텀시트 등에 쓰는 전체 주차 목록 */
export function getWeekOptions(semester: SemesterRange): WeekRange[] {
  const total = getTotalWeeks(semester);
  return Array.from({ length: total }, (_, i) => getWeekRange(semester, i + 1));
}

export function isValidWeekNumber(semester: SemesterRange, weekNumber: number): boolean {
  return Number.isInteger(weekNumber) && weekNumber >= 1 && weekNumber <= getTotalWeeks(semester);
}

/** 'n주차' 표기 */
export function formatWeekLabel(weekNumber: number): string {
  return `${weekNumber}주차`;
}
