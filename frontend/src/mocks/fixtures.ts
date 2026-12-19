/** mock 초기 데이터 (§5.1, §8.3 예시 기준). 실제 데이터가 아닌 데모용입니다. */
import type { Course, ExportMethod, Semester, WeekPhoto } from '../types/api';

export interface MockPhoto extends WeekPhoto {
  semesterId: string;
  courseId: string;
  weekNumber: number;
  uploadedAt: string;
  source: 'camera' | 'gallery';
  classification: 'automatic' | 'manual';
  clientRequestId: string;
  captureSessionId?: string;
  /** mock 전용: 분석을 실패시킬지 */
  failAnalysis?: boolean;
}

export interface MockWeekRecord {
  contentVersion: number;
  summaryText: string | null;
  summaryBasedOnVersion: number | null;
  summaryGeneratedAt: string | null;
  summaryGenerating: boolean;
  summaryFailed: boolean;
}

/** 회색 플레이스홀더 이미지 (Figma 회색 사진 영역과 동일한 역할) */
export function placeholderImage(label: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">` +
    `<rect width="100%" height="100%" fill="#d9d9d9"/>` +
    `<text x="50%" y="50%" font-family="sans-serif" font-size="24" fill="#666" ` +
    `text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createFixtures() {
  const me = {
    id: 'user_demo',
    onboardingCompleted: true,
    defaultExportMethod: 'ai_prompt' as ExportMethod,
  };

  const semesters: Semester[] = [
    {
      id: 'sem_2026_2',
      name: '2026년 2학기',
      startDate: '2026-09-01',
      endDate: '2026-12-18',
      timezone: 'Asia/Seoul',
    },
  ];

  const courses: Course[] = [
    {
      id: 'course_design',
      semesterId: 'sem_2026_2',
      name: '디자인 연구',
      schedules: [{ id: 'sch_design_1', courseId: 'course_design', weekday: 1, startTime: '10:00', endTime: '12:00' }],
    },
    {
      id: 'course_ds',
      semesterId: 'sem_2026_2',
      name: '자료구조',
      schedules: [
        { id: 'sch_ds_1', courseId: 'course_ds', weekday: 3, startTime: '13:00', endTime: '15:00' },
        { id: 'sch_ds_2', courseId: 'course_ds', weekday: 5, startTime: '13:00', endTime: '14:00' },
      ],
    },
  ];

  const photo = (
    id: string,
    courseId: string,
    weekNumber: number,
    capturedAt: string,
    rawText: string | null,
    analysisStatus: MockPhoto['analysisStatus'] = 'completed',
  ): MockPhoto => ({
    id,
    semesterId: 'sem_2026_2',
    courseId,
    weekNumber,
    capturedAt,
    uploadedAt: capturedAt,
    source: 'camera',
    classification: 'automatic',
    clientRequestId: `seed_${id}`,
    thumbnailUrl: placeholderImage(id),
    imageUrl: placeholderImage(id),
    analysisStatus,
    rawText,
    imageDescription: null,
    unreadableNotes: null,
  });

  const photos: MockPhoto[] = [
    photo('photo_001', 'course_design', 3, '2026-09-14T10:12:00+09:00', 'Visual Hierarchy — 시각적 위계\n크기 / 대비 / 위치 / 여백'),
    photo('photo_002', 'course_design', 3, '2026-09-14T10:35:00+09:00', 'Grid System — 그리드 시스템\n정렬 / 구조 / 일관성'),
    photo('photo_003', 'course_design', 3, '2026-09-14T11:20:00+09:00', '정보의 중요도 → 시각적 강조 → 읽는 순서'),
    photo('photo_004', 'course_design', 2, '2026-09-07T10:20:00+09:00', '디자인 리서치 방법론\n관찰 / 인터뷰 / 설문'),
    photo('photo_005', 'course_design', 2, '2026-09-07T11:05:00+09:00', null, 'failed'),
    photo('photo_006', 'course_ds', 3, '2026-09-16T13:30:00+09:00', 'Stack — LIFO\npush / pop / peek'),
  ];

  const weekRecords = new Map<string, MockWeekRecord>([
    [
      'course_design:3',
      {
        contentVersion: 7,
        summaryText:
          '1. 시각적 위계\n정보의 중요도에 따라 읽는 순서를 설정한다.\n' +
          '2. 시각적 위계의 구성 요소\n크기, 대비, 위치, 여백을 활용한다.\n' +
          '3. 그리드 시스템\n레이아웃의 구조와 일관성을 형성한다.',
        summaryBasedOnVersion: 7,
        summaryGeneratedAt: '2026-09-14T11:25:00+09:00',
        summaryGenerating: false,
        summaryFailed: false,
      },
    ],
    ['course_design:2', emptyWeekRecord(2)],
    ['course_ds:3', emptyWeekRecord(1)],
  ]);

  return { me, semesters, courses, photos, weekRecords };
}

export function emptyWeekRecord(contentVersion = 0): MockWeekRecord {
  return {
    contentVersion,
    summaryText: null,
    summaryBasedOnVersion: null,
    summaryGeneratedAt: null,
    summaryGenerating: false,
    summaryFailed: false,
  };
}
