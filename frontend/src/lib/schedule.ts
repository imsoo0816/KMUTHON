/**
 * 시간표 기반 현재 수업 판정 (§6.2).
 * 서버가 최종 판정·검증하며, 이 함수는 mock과 화면 갱신 시점 계산에 사용합니다.
 */
import type {
  Course,
  CurrentClassMatched,
  CurrentClassNeedsManual,
  ScheduleInput,
  Semester,
  Weekday,
} from '../types/api';

export type ResolvedClass = Omit<CurrentClassMatched, 'sessionPhotoCount'> | CurrentClassNeedsManual;
import { getZonedParts, hhmmToMinutes, isValidHHmm, toLocalDateString } from './datetime';
import { getWeekNumberForDate, getWeekRange } from './week';

export function resolveCurrentClass(
  semester: Semester,
  courses: Course[],
  at: Date,
): ResolvedClass {
  const localDate = toLocalDateString(at, semester.timezone);
  const weekNumber = getWeekNumberForDate(semester, localDate);
  if (weekNumber === null) {
    return { status: 'needs_manual_selection', reason: 'outside_semester', suggestedWeekNumber: null };
  }

  const p = getZonedParts(at, semester.timezone);
  const minutes = p.hour * 60 + p.minute;
  const matches: { course: Course; schedule: ScheduleInput }[] = [];
  for (const course of courses) {
    for (const s of course.schedules) {
      if (s.weekday !== p.weekday) continue;
      // 시작 포함, 종료 제외
      if (hhmmToMinutes(s.startTime) <= minutes && minutes < hhmmToMinutes(s.endTime)) {
        matches.push({ course, schedule: s });
      }
    }
  }

  const distinctCourseIds = new Set(matches.map((m) => m.course.id));
  if (distinctCourseIds.size === 0) {
    return { status: 'needs_manual_selection', reason: 'no_matching_schedule', suggestedWeekNumber: weekNumber };
  }
  if (distinctCourseIds.size > 1) {
    return { status: 'needs_manual_selection', reason: 'ambiguous_schedule', suggestedWeekNumber: weekNumber };
  }

  const { course, schedule } = matches[0];
  const range = getWeekRange(semester, weekNumber);
  return {
    status: 'matched',
    course: { id: course.id, name: course.name },
    weekNumber,
    weekStartDate: range.startDate,
    weekEndDate: range.endDate,
    schedule: { weekday: schedule.weekday, startTime: schedule.startTime, endTime: schedule.endTime },
  };
}

/**
 * 다음 시간표 경계(수업 시작/종료, 자정)까지 남은 ms.
 * 카메라 상단 표시와 실제 저장 대상이 어긋나지 않도록 이 시점에 현재 수업을 다시 조회합니다.
 */
export function msUntilNextScheduleBoundary(semester: Semester, courses: Course[], at: Date): number {
  const p = getZonedParts(at, semester.timezone);
  const nowMinutes = p.hour * 60 + p.minute;
  const boundaries = new Set<number>([24 * 60]);
  for (const course of courses) {
    for (const s of course.schedules) {
      if (s.weekday !== p.weekday) continue;
      boundaries.add(hhmmToMinutes(s.startTime));
      boundaries.add(hhmmToMinutes(s.endTime));
    }
  }
  const next = Math.min(...[...boundaries].filter((b) => b > nowMinutes));
  const msIntoMinute = p.second * 1000 + at.getMilliseconds();
  return Math.max(1000, (next - nowMinutes) * 60_000 - msIntoMinute);
}

export interface ScheduleValidationError {
  field: 'weekday' | 'startTime' | 'endTime';
  message: string;
}

/** 시간표 입력 검증 (온보딩·설정 공용) */
export function validateSchedule(input: Partial<ScheduleInput>): ScheduleValidationError[] {
  const errors: ScheduleValidationError[] = [];
  const weekday = input.weekday as number | undefined;
  if (!weekday || weekday < 1 || weekday > 7) {
    errors.push({ field: 'weekday', message: '요일을 선택해 주세요.' });
  }
  if (!input.startTime || !isValidHHmm(input.startTime)) {
    errors.push({ field: 'startTime', message: '시작 시간을 입력해 주세요.' });
  }
  if (!input.endTime || !isValidHHmm(input.endTime)) {
    errors.push({ field: 'endTime', message: '종료 시간을 입력해 주세요.' });
  }
  if (
    input.startTime && input.endTime && isValidHHmm(input.startTime) && isValidHHmm(input.endTime) &&
    hhmmToMinutes(input.startTime) >= hhmmToMinutes(input.endTime)
  ) {
    errors.push({ field: 'endTime', message: '종료 시간은 시작 시간보다 늦어야 해요.' });
  }
  return errors;
}

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  1: '월', 2: '화', 3: '수', 4: '목', 5: '금', 6: '토', 7: '일',
};
