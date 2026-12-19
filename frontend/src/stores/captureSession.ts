/**
 * 촬영 세션 상태 (§4.3, §6.3).
 * 카메라 화면·과목 선택 바텀시트 등 여러 컴포넌트가 공유하므로 모듈 단위 store로 둡니다.
 * Provider가 필요 없고 외부 라이브러리(Zustand)도 쓰지 않습니다.
 *
 * 세션 경계 (MVP 제안):
 * - 촬영 탭을 벗어나거나 앱을 다시 실행하면 수동 지정 해제 (useCaptureSessionLifecycle)
 * - 수동 지정 후 날짜가 바뀌면 재선택 (useCaptureTarget에서 확인)
 */
import { useSyncExternalStore } from 'react';
import { createId } from '../lib/id';

export interface CaptureTarget {
  courseId: string;
  courseName: string;
  weekNumber: number;
}

export interface ManualSelection extends CaptureTarget {
  /** 지정한 날짜(학기 시간대 'YYYY-MM-DD'). 날짜가 바뀌면 무효 */
  localDate: string;
}

export interface RecentCapture {
  photoId: string;
  thumbnailUrl: string;
  courseId: string;
  courseName: string;
  weekNumber: number;
  savedAt: number;
}

export interface CaptureSessionState {
  sessionId: string;
  manual: ManualSelection | null;
  /** 수동 모드에서 이번 세션에 저장한 장수 (과목·주차별) */
  manualSavedCounts: Record<string, number>;
  /** 앱에서 촬영해 저장에 성공한 최근 사진 (최신순) */
  recentCaptures: RecentCapture[];
  /** 응답을 기다리는 업로드 수 (작은 진행 표시용) */
  pendingUploads: number;
}

const MAX_RECENT = 20;

let state: CaptureSessionState = {
  sessionId: createId('cap'),
  manual: null,
  manualSavedCounts: {},
  recentCaptures: [],
  pendingUploads: 0,
};

const listeners = new Set<() => void>();

function setState(updater: (prev: CaptureSessionState) => CaptureSessionState) {
  state = updater(state);
  listeners.forEach((l) => l());
}

export function manualCountKey(target: Pick<CaptureTarget, 'courseId' | 'weekNumber'>) {
  return `${target.courseId}:${target.weekNumber}`;
}

export const captureSessionActions = {
  /** 바텀시트에서 과목·주차 적용. 이번 세션 동안 재사용 */
  setManualSelection(target: CaptureTarget, localDate: string) {
    setState((s) => ({ ...s, manual: { ...target, localDate } }));
  },
  /** 수동 지정 해제 → 시간표 자동 판정으로 복귀 */
  clearManualSelection() {
    setState((s) => (s.manual ? { ...s, manual: null } : s));
  },
  /** 세션 종료: 수동 지정·세션 장수 초기화, 새 세션 ID 발급. 최근 사진은 유지 */
  endSession() {
    setState((s) => ({ ...s, sessionId: createId('cap'), manual: null, manualSavedCounts: {} }));
  },
  recordSaved(capture: RecentCapture, manualCount?: number) {
    setState((s) => ({
      ...s,
      recentCaptures: [capture, ...s.recentCaptures.filter((c) => c.photoId !== capture.photoId)].slice(0, MAX_RECENT),
      manualSavedCounts:
        manualCount === undefined
          ? s.manualSavedCounts
          : { ...s.manualSavedCounts, [manualCountKey(capture)]: manualCount },
    }));
  },
  /** 사진 삭제·이동 시 최근 사진에서 제거 */
  forgetCapture(photoId: string) {
    setState((s) => ({ ...s, recentCaptures: s.recentCaptures.filter((c) => c.photoId !== photoId) }));
  },
  uploadStarted() {
    setState((s) => ({ ...s, pendingUploads: s.pendingUploads + 1 }));
  },
  uploadFinished() {
    setState((s) => ({ ...s, pendingUploads: Math.max(0, s.pendingUploads - 1) }));
  },
};

export function getCaptureSessionState(): CaptureSessionState {
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 선택자로 필요한 값만 구독. 선택자는 원시값이나 store 내부 참조를 반환해야 합니다. */
export function useCaptureSession<T>(selector: (s: CaptureSessionState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state),
  );
}
