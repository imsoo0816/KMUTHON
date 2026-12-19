import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { api, isApiError } from '../api';
import { invalidatePhotoData } from '../api/invalidate';
import { queryKeys } from '../api/queryKeys';
import { now } from '../lib/clock';
import { toZonedISOString } from '../lib/datetime';
import { createId } from '../lib/id';
import { captureSavedMessage, getErrorMessage, CAPTURE_FAILED_MESSAGE } from '../lib/messages';
import { resolveCurrentClass } from '../lib/schedule';
import {
  captureSessionActions,
  getCaptureSessionState,
  manualCountKey,
  type CaptureTarget,
} from '../stores/captureSession';
import type { Course, CurrentClassResponse, Semester, UploadPhotoResponse } from '../types/api';

interface Shot {
  blob: Blob;
  capturedAt: Date;
  clientRequestId: string;
  captureSessionId: string;
  classification: 'automatic' | 'manual';
  target: CaptureTarget;
}

export interface CaptureFailure {
  shotId: string;
  message: string;
  /** 과목·주차를 다시 골라야 하는 실패 (바텀시트 열기) */
  needsSelection: boolean;
}

export interface UseCapturePhotoOptions {
  /** 저장 성공 → '디자인 연구 · 3주차에 저장했어요.' 토스트 */
  onSaved?: (message: string, result: UploadPhotoResponse) => void;
  /** 저장 실패 → 오류 토스트. 성공 건수는 증가하지 않습니다. */
  onFailed?: (failure: CaptureFailure) => void;
}

/**
 * 셔터 → 원본 사진 저장 (§4.3, §8.2).
 * - 미리보기·확인 없이 바로 업로드하고 화면은 카메라에 유지합니다.
 * - 셔터 시각 기준으로 수업을 다시 판정해 예상 과목·주차를 함께 보냅니다.
 * - 사진마다 clientRequestId를 붙여, 재시도해도 서버에서 중복 저장되지 않게 합니다.
 * - 업로드 중에도 추가 촬영이 가능합니다.
 */
export function useCapturePhoto(
  semester: Semester | null | undefined,
  courses: Course[] | undefined,
  options: UseCapturePhotoOptions = {},
) {
  const qc = useQueryClient();
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const failedShots = useRef(new Map<string, Shot>());
  const [failures, setFailures] = useState<CaptureFailure[]>([]);

  const mutation = useMutation({
    mutationFn: (shot: Shot) =>
      api.uploadPhoto({
        file: shot.blob,
        fileName: `${shot.clientRequestId}.jpg`,
        semesterId: semester!.id,
        source: 'camera',
        capturedAt: toZonedISOString(shot.capturedAt, semester!.timezone),
        classification: shot.classification,
        courseId: shot.target.courseId,
        weekNumber: shot.target.weekNumber,
        clientRequestId: shot.clientRequestId,
        captureSessionId: shot.captureSessionId,
      }),
    onMutate: () => captureSessionActions.uploadStarted(),
    onSettled: () => captureSessionActions.uploadFinished(),
  });

  const handleSuccess = useCallback(
    (shot: Shot, result: UploadPhotoResponse) => {
      failedShots.current.delete(shot.clientRequestId);
      setFailures((f) => f.filter((x) => x.shotId !== shot.clientRequestId));

      const isManual = shot.classification === 'manual';
      const prevManual = getCaptureSessionState().manualSavedCounts[manualCountKey(result)] ?? 0;
      captureSessionActions.recordSaved(
        {
          photoId: result.id,
          thumbnailUrl: result.thumbnailUrl,
          courseId: result.courseId,
          courseName: result.courseName,
          weekNumber: result.weekNumber,
          savedAt: Date.now(),
        },
        isManual ? (result.sessionPhotoCount ?? prevManual + 1) : undefined,
      );

      if (!isManual && semester) {
        qc.setQueryData<CurrentClassResponse>(queryKeys.currentClass(semester.id), (prev) =>
          prev && prev.status === 'matched' && prev.course.id === result.courseId && prev.weekNumber === result.weekNumber
            ? { ...prev, sessionPhotoCount: result.sessionPhotoCount ?? prev.sessionPhotoCount + 1 }
            : prev,
        );
      }

      void invalidatePhotoData(qc, {
        semesterId: semester?.id,
        courseId: result.courseId,
        weekNumber: result.weekNumber,
      });
      optionsRef.current.onSaved?.(captureSavedMessage(result.courseName, result.weekNumber), result);
    },
    [qc, semester],
  );

  const handleFailure = useCallback(
    (shot: Shot, error: unknown) => {
      const needsSelection =
        isApiError(error, 'NEEDS_MANUAL_SELECTION') || isApiError(error, 'CLASSIFICATION_CONFLICT');
      if (needsSelection && semester) {
        void qc.invalidateQueries({ queryKey: queryKeys.currentClass(semester.id) });
      }
      // 분류 문제는 같은 위치로 재시도해도 실패하므로 재시도 목록에 넣지 않음
      if (!needsSelection) failedShots.current.set(shot.clientRequestId, shot);
      const failure: CaptureFailure = {
        shotId: shot.clientRequestId,
        message: needsSelection ? getErrorMessage(error) : CAPTURE_FAILED_MESSAGE,
        needsSelection,
      };
      if (!needsSelection) setFailures((f) => [...f.filter((x) => x.shotId !== failure.shotId), failure]);
      optionsRef.current.onFailed?.(failure);
    },
    [qc, semester],
  );

  const send = useCallback(
    async (shot: Shot) => {
      try {
        handleSuccess(shot, await mutation.mutateAsync(shot));
        return true;
      } catch (error) {
        handleFailure(shot, error);
        return false;
      }
    },
    [mutation, handleSuccess, handleFailure],
  );

  /** 셔터. 저장할 위치를 정할 수 없으면 false (UI는 선택 바텀시트 안내) */
  const capture = useCallback(
    async (blob: Blob): Promise<boolean> => {
      if (!semester) return false;
      const capturedAt = now();
      const session = getCaptureSessionState();
      let classification: Shot['classification'];
      let target: CaptureTarget | null = null;

      if (session.manual) {
        classification = 'manual';
        target = session.manual;
      } else {
        classification = 'automatic';
        // 실제 셔터 시각으로 재판정. 시간표를 아직 못 불러왔으면 조회 결과 사용
        const resolved = courses
          ? resolveCurrentClass(semester, courses, capturedAt)
          : qc.getQueryData<CurrentClassResponse>(queryKeys.currentClass(semester.id));
        if (resolved?.status === 'matched') {
          target = { courseId: resolved.course.id, courseName: resolved.course.name, weekNumber: resolved.weekNumber };
        }
      }

      if (!target) {
        void qc.invalidateQueries({ queryKey: queryKeys.currentClass(semester.id) });
        optionsRef.current.onFailed?.({
          shotId: '',
          message: '저장할 과목과 주차를 선택해 주세요.',
          needsSelection: true,
        });
        return false;
      }

      return send({
        blob,
        capturedAt,
        clientRequestId: createId('shot'),
        captureSessionId: session.sessionId,
        classification,
        target: { courseId: target.courseId, courseName: target.courseName, weekNumber: target.weekNumber },
      });
    },
    [semester, courses, qc, send],
  );

  /** 실패한 촬영을 같은 clientRequestId로 다시 저장 */
  const retry = useCallback(
    (shotId: string) => {
      const shot = failedShots.current.get(shotId);
      return shot ? send(shot) : Promise.resolve(false);
    },
    [send],
  );

  const dismissFailure = useCallback((shotId: string) => {
    failedShots.current.delete(shotId);
    setFailures((f) => f.filter((x) => x.shotId !== shotId));
  }, []);

  return { capture, retry, dismissFailure, failures };
}
