import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { invalidatePhotoData } from '../api/invalidate';
import { queryKeys } from '../api/queryKeys';
import { captureSessionActions } from '../stores/captureSession';
import type { PhotoDetail, WeekDetail } from '../types/api';

interface PhotoLocation {
  photoId: string;
  courseId: string;
  weekNumber: number;
  semesterId?: string;
}

/** OCR 재시도 (§8: POST /api/photos/:id/analysis/retry) */
export function useRetryAnalysis() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ photoId }: PhotoLocation) => api.retryAnalysis(photoId),
    onMutate: ({ photoId, courseId, weekNumber }) => {
      // 즉시 '분석 중'으로 표시 → polling 시작
      qc.setQueryData<WeekDetail>(queryKeys.weekDetail(courseId, weekNumber), (prev) =>
        prev && {
          ...prev,
          photos: prev.photos.map((p) => (p.id === photoId ? { ...p, analysisStatus: 'pending' } : p)),
          analysisCounts: {
            ...prev.analysisCounts,
            failed: Math.max(0, prev.analysisCounts.failed - 1),
            pending: prev.analysisCounts.pending + 1,
          },
        },
      );
    },
    onSettled: (_d, _e, loc) => invalidatePhotoData(qc, loc),
  });
}

/** 잘못 분류된 사진 이동 (P1). 원래 주차와 새 주차 모두 갱신 */
export function useMovePhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ from, to }: { from: PhotoLocation; to: { courseId: string; weekNumber: number } }) =>
      api.updatePhoto(from.photoId, to),
    onSuccess: (photo: PhotoDetail, { from }) => {
      qc.setQueryData(queryKeys.photo(photo.id), photo);
      return Promise.all([
        invalidatePhotoData(qc, from),
        invalidatePhotoData(qc, { ...from, courseId: photo.courseId, weekNumber: photo.weekNumber }),
      ]);
    },
  });
}

/** 사진 삭제 (P1) */
export function useDeletePhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ photoId }: PhotoLocation) => api.deletePhoto(photoId),
    onSuccess: (_d, loc) => {
      captureSessionActions.forgetCapture(loc.photoId);
      qc.removeQueries({ queryKey: queryKeys.photo(loc.photoId) });
      return invalidatePhotoData(qc, { ...loc, photoId: undefined });
    },
  });
}

/** OCR 텍스트 수동 수정 (P1) → 요약이 stale로 바뀜 */
export function useUpdatePhotoText() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ photoId, rawText }: PhotoLocation & { rawText: string }) =>
      api.updatePhotoAnalysis(photoId, { rawText }),
    onSuccess: (_d, loc) => invalidatePhotoData(qc, loc),
  });
}
