import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { queryKeys } from '../api/queryKeys';
import type { CourseInput, ScheduleInput } from '../types/api';

/** 학기의 과목·수업 일정 (시간표 관리, 과목 선택 바텀시트) */
export function useCourses(semesterId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.courses(semesterId ?? ''),
    queryFn: () => api.listCourses(semesterId!),
    enabled: !!semesterId,
    staleTime: 5 * 60_000,
  });
}

/** 시간표가 바뀌면 현재 수업 판정·아카이브 목록도 다시 조회 */
function useInvalidateSchedule(semesterId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.courses(semesterId) }),
      qc.invalidateQueries({ queryKey: queryKeys.currentClass(semesterId) }),
      qc.invalidateQueries({ queryKey: queryKeys.archive(semesterId) }),
    ]);
}

export function useCreateCourse(semesterId: string) {
  const invalidate = useInvalidateSchedule(semesterId);
  return useMutation({
    mutationFn: async (input: CourseInput) => {
      // 스펙의 과목 등록 API가 일정 동시 등록을 지원하는지 미확정 → 과목 생성 후 일정을 개별 등록
      const course = await api.createCourse(semesterId, { name: input.name });
      for (const schedule of input.schedules ?? []) {
        course.schedules.push(await api.createSchedule(course.id, schedule));
      }
      return course;
    },
    onSettled: invalidate,
  });
}

export function useUpdateCourse(semesterId: string) {
  const invalidate = useInvalidateSchedule(semesterId);
  return useMutation({
    mutationFn: ({ courseId, name }: { courseId: string; name: string }) => api.updateCourse(courseId, { name }),
    onSuccess: invalidate,
  });
}

export function useDeleteCourse(semesterId: string) {
  const invalidate = useInvalidateSchedule(semesterId);
  return useMutation({ mutationFn: (courseId: string) => api.deleteCourse(courseId), onSuccess: invalidate });
}

export function useCreateSchedule(semesterId: string) {
  const invalidate = useInvalidateSchedule(semesterId);
  return useMutation({
    mutationFn: ({ courseId, input }: { courseId: string; input: ScheduleInput }) =>
      api.createSchedule(courseId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateSchedule(semesterId: string) {
  const invalidate = useInvalidateSchedule(semesterId);
  return useMutation({
    mutationFn: ({ scheduleId, input }: { scheduleId: string; input: Partial<ScheduleInput> }) =>
      api.updateSchedule(scheduleId, input),
    onSuccess: invalidate,
  });
}

export function useDeleteSchedule(semesterId: string) {
  const invalidate = useInvalidateSchedule(semesterId);
  return useMutation({ mutationFn: (scheduleId: string) => api.deleteSchedule(scheduleId), onSuccess: invalidate });
}
