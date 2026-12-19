import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { api } from '../api';
import { queryKeys } from '../api/queryKeys';
import type { CourseInput, ExportMethod, SemesterInput } from '../types/api';

export interface OnboardingInput {
  semester: SemesterInput;
  courses: CourseInput[];
  /** 건너뛰면 'copy' (§4.2) */
  defaultExportMethod?: ExportMethod;
}

/**
 * 온보딩 01~05에서 모은 입력을 한 번에 저장합니다.
 * 중간에 실패해 다시 시도해도 이미 만든 학기·과목·일정을 중복 생성하지 않습니다.
 * 성공 후 화면은 카메라로 이동합니다.
 */
export function useCompleteOnboarding() {
  const qc = useQueryClient();
  const progress = useRef<{
    semesterId?: string;
    courseIds: Record<number, string>;
    scheduleDone: Record<string, true>;
  }>({ courseIds: {}, scheduleDone: {} });

  return useMutation({
    mutationFn: async (input: OnboardingInput) => {
      const p = progress.current;
      if (!p.semesterId) p.semesterId = (await api.createSemester(input.semester)).id;

      for (const [i, course] of input.courses.entries()) {
        if (!p.courseIds[i]) p.courseIds[i] = (await api.createCourse(p.semesterId, { name: course.name })).id;
        for (const [j, schedule] of (course.schedules ?? []).entries()) {
          const key = `${i}:${j}`;
          if (p.scheduleDone[key]) continue;
          await api.createSchedule(p.courseIds[i], schedule);
          p.scheduleDone[key] = true;
        }
      }

      await api.updateSettings({ defaultExportMethod: input.defaultExportMethod ?? 'copy' });
      return api.completeOnboarding();
    },
    onSuccess: (me) => {
      progress.current = { courseIds: {}, scheduleDone: {} };
      qc.setQueryData(queryKeys.me, me);
      return qc.invalidateQueries({ queryKey: queryKeys.semesters });
    },
  });
}
