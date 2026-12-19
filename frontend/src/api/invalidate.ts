import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';

/** 사진 추가·이동·삭제·분석 변경 후 영향을 받는 조회를 다시 불러옵니다. */
export function invalidatePhotoData(
  qc: QueryClient,
  params: { semesterId?: string; courseId: string; weekNumber: number; photoId?: string },
) {
  const tasks = [
    qc.invalidateQueries({ queryKey: queryKeys.weekDetail(params.courseId, params.weekNumber) }),
    qc.invalidateQueries({ queryKey: queryKeys.courseWeeks(params.courseId) }),
  ];
  if (params.semesterId) {
    tasks.push(
      qc.invalidateQueries({ queryKey: queryKeys.archive(params.semesterId) }),
      qc.invalidateQueries({ queryKey: queryKeys.galleryAll(params.semesterId) }),
    );
  } else {
    // 학기를 모를 때는 모든 학기의 아카이브·갤러리를 갱신
    tasks.push(qc.invalidateQueries({ queryKey: queryKeys.semesters, refetchType: 'active' }));
  }
  if (params.photoId) tasks.push(qc.invalidateQueries({ queryKey: queryKeys.photo(params.photoId) }));
  return Promise.all(tasks);
}
