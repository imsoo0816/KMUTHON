import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { queryKeys } from '../api/queryKeys';
import type { WeekDetail } from '../types/api';

/**
 * 주차 통합 요약 생성/갱신 (§8.4).
 * 202 응답 후 주차 상세를 'generating'으로 표시하고, useWeekDetail의 polling으로 완료를 반영합니다.
 */
export function useGenerateSummary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ courseId, weekNumber }: { courseId: string; weekNumber: number }) =>
      api.generateSummary(courseId, weekNumber),
    onSuccess: (res, { courseId, weekNumber }) => {
      qc.setQueryData<WeekDetail>(queryKeys.weekDetail(courseId, weekNumber), (prev) =>
        prev && { ...prev, summary: { ...prev.summary, status: res.status } },
      );
    },
    onSettled: (_d, _e, { courseId, weekNumber }) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.weekDetail(courseId, weekNumber) }),
        qc.invalidateQueries({ queryKey: queryKeys.courseWeeks(courseId) }),
      ]),
  });
}
