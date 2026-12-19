import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { queryKeys } from '../api/queryKeys';
import { now } from '../lib/clock';
import { dateStringToDayNumber, toLocalDateString } from '../lib/datetime';
import type { Semester, SemesterInput } from '../types/api';

export function useSemesters() {
  return useQuery({ queryKey: queryKeys.semesters, queryFn: () => api.listSemesters(), staleTime: 5 * 60_000 });
}

/** 오늘이 포함된 학기, 없으면 개강일이 가장 늦은 학기 */
export function pickActiveSemester(semesters: Semester[], at: Date = now()): Semester | null {
  if (semesters.length === 0) return null;
  const containing = semesters.find((s) => {
    const today = dateStringToDayNumber(toLocalDateString(at, s.timezone));
    return dateStringToDayNumber(s.startDate) <= today && today <= dateStringToDayNumber(s.endDate);
  });
  if (containing) return containing;
  return [...semesters].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
}

/** 카메라·아카이브가 기준으로 삼는 현재 학기 */
export function useActiveSemester() {
  const query = useSemesters();
  return { ...query, semester: query.data ? pickActiveSemester(query.data) : null };
}

export function useCreateSemester() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SemesterInput) => api.createSemester(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.semesters }),
  });
}

/** 학기 수정 → 주차 범위가 바뀌므로 학기 하위 조회 전체를 갱신 */
export function useUpdateSemester() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<SemesterInput> }) => api.updateSemester(id, input),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.semesters }),
        qc.invalidateQueries({ queryKey: ['courses'] }),
      ]),
  });
}
