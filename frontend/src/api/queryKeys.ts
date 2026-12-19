/** TanStack Query 키. 무효화 범위를 맞추기 위해 이 파일에서만 정의합니다. */
export const queryKeys = {
  me: ['me'] as const,
  semesters: ['semesters'] as const,
  courses: (semesterId: string) => ['semesters', semesterId, 'courses'] as const,
  currentClass: (semesterId: string) => ['semesters', semesterId, 'current-class'] as const,
  archive: (semesterId: string) => ['semesters', semesterId, 'archive'] as const,
  gallery: (semesterId: string, courseId?: string) =>
    ['semesters', semesterId, 'photos', courseId ?? 'all'] as const,
  galleryAll: (semesterId: string) => ['semesters', semesterId, 'photos'] as const,
  courseWeeks: (courseId: string) => ['courses', courseId, 'weeks'] as const,
  weekDetail: (courseId: string, weekNumber: number) => ['courses', courseId, 'weeks', weekNumber] as const,
  photo: (photoId: string) => ['photos', photoId] as const,
};
