import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { queryKeys } from '../api/queryKeys';
import { now } from '../lib/clock';
import { toLocalDateString, toZonedISOString } from '../lib/datetime';
import { msUntilNextScheduleBoundary } from '../lib/schedule';
import { getWeekRange } from '../lib/week';
import {
  captureSessionActions,
  manualCountKey,
  useCaptureSession,
  type CaptureTarget,
} from '../stores/captureSession';
import type { ManualSelectionReason, Semester } from '../types/api';
import { useCourses } from './useCourses';

const FALLBACK_REFRESH_MS = 60_000;

/**
 * 현재 수업 조회 (§8.1). 다음 시간표 경계(수업 시작·종료, 자정)에 맞춰 다시 조회해
 * 상단 표시와 실제 저장 대상이 어긋나지 않게 합니다.
 */
export function useCurrentClass(semester: Semester | null | undefined) {
  const { data: courses } = useCourses(semester?.id);
  return useQuery({
    queryKey: queryKeys.currentClass(semester?.id ?? ''),
    queryFn: () => api.getCurrentClass(semester!.id, toZonedISOString(now(), semester!.timezone)),
    enabled: !!semester,
    staleTime: 0,
    refetchInterval: () =>
      semester && courses
        ? Math.min(msUntilNextScheduleBoundary(semester, courses, now()) + 1000, FALLBACK_REFRESH_MS * 10)
        : FALLBACK_REFRESH_MS,
    refetchIntervalInBackground: false,
  });
}

export type CaptureTargetState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown; retry: () => void }
  /** 시간표 일치 → 질문 없이 셔터 */
  | {
      status: 'auto';
      target: CaptureTarget;
      weekStartDate: string;
      weekEndDate: string;
      startTime: string;
      endTime: string;
      savedCount: number;
    }
  /** 사용자가 이번 세션에 지정한 위치 */
  | { status: 'manual'; target: CaptureTarget; weekStartDate: string; weekEndDate: string; savedCount: number }
  /** 시간표 없음·중복·학기 밖 → 선택 전 셔터 비활성화 */
  | { status: 'needs_selection'; reason: ManualSelectionReason; suggestedWeekNumber: number | null };

/**
 * 카메라 상단 표시와 셔터 활성 여부를 결정합니다 (§4.3, §6.3).
 * 수동 지정이 있으면 우선하고, 지정한 날짜가 지나면 자동으로 해제합니다.
 */
export function useCaptureTarget(semester: Semester | null | undefined): CaptureTargetState & {
  canCapture: boolean;
} {
  const currentClass = useCurrentClass(semester);
  const manual = useCaptureSession((s) => s.manual);
  const manualCounts = useCaptureSession((s) => s.manualSavedCounts);
  const [today, setToday] = useState(() => (semester ? toLocalDateString(now(), semester.timezone) : ''));

  // 날짜 변경 감지 (1분 간격)
  useEffect(() => {
    if (!semester) return;
    const tick = () => setToday(toLocalDateString(now(), semester.timezone));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [semester]);

  useEffect(() => {
    if (manual && today && manual.localDate !== today) captureSessionActions.clearManualSelection();
  }, [manual, today]);

  const state = useMemo<CaptureTargetState>(() => {
    if (!semester) return { status: 'loading' };
    if (manual && manual.localDate === today) {
      const range = getWeekRange(semester, manual.weekNumber);
      return {
        status: 'manual',
        target: { courseId: manual.courseId, courseName: manual.courseName, weekNumber: manual.weekNumber },
        weekStartDate: range.startDate,
        weekEndDate: range.endDate,
        savedCount: manualCounts[manualCountKey(manual)] ?? 0,
      };
    }
    if (currentClass.isPending) return { status: 'loading' };
    if (currentClass.isError || !currentClass.data) {
      return { status: 'error', error: currentClass.error, retry: () => void currentClass.refetch() };
    }
    const data = currentClass.data;
    if (data.status === 'matched') {
      return {
        status: 'auto',
        target: { courseId: data.course.id, courseName: data.course.name, weekNumber: data.weekNumber },
        weekStartDate: data.weekStartDate,
        weekEndDate: data.weekEndDate,
        startTime: data.schedule.startTime,
        endTime: data.schedule.endTime,
        savedCount: data.sessionPhotoCount,
      };
    }
    return { status: 'needs_selection', reason: data.reason, suggestedWeekNumber: data.suggestedWeekNumber };
  }, [semester, manual, today, manualCounts, currentClass]);

  return { ...state, canCapture: state.status === 'auto' || state.status === 'manual' };
}

/**
 * 과목·주차 선택 바텀시트에서 '적용'할 때 호출합니다. 저장은 이후 셔터에서 실행됩니다.
 */
export function applyManualCaptureTarget(semester: Semester, target: CaptureTarget) {
  captureSessionActions.setManualSelection(target, toLocalDateString(now(), semester.timezone));
}

/**
 * 촬영 탭 화면에서 호출합니다. 탭을 벗어나면(언마운트) 세션을 종료해 수동 지정을 해제합니다.
 */
export function useCaptureSessionLifecycle() {
  useEffect(() => () => captureSessionActions.endSession(), []);
}
