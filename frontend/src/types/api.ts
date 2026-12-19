/**
 * FE/BE 데이터 계약 (campus_archive_dev_spec.md §5, §8 기준).
 * 필드명·상태값을 바꿀 때는 백엔드와 합의 후 이 파일과 mock을 함께 수정합니다.
 */

export type ISODateString = string; // 'YYYY-MM-DD'
export type ISODateTimeString = string; // ISO 8601, 시간대 포함
export type HHmm = string; // 'HH:mm'
/** ISO 요일: 1=월요일 … 7=일요일 */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type ExportMethod = 'copy' | 'txt' | 'ai_prompt';
export type MaterialType = 'full_text' | 'summary';
export type LearningPurpose = 'review' | 'exam' | 'quiz' | 'custom';

export type PhotoSource = 'camera' | 'gallery';
export type Classification = 'automatic' | 'manual';
export type AnalysisStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type SummaryStatus = 'not_generated' | 'generating' | 'completed' | 'stale' | 'failed';

export type AnalysisCounts = Record<AnalysisStatus, number>;

// ---------- 사용자 / 학기 / 시간표 ----------

export interface Me {
  id: string;
  onboardingCompleted: boolean;
  defaultExportMethod: ExportMethod;
}

export interface UpdateSettingsRequest {
  defaultExportMethod: ExportMethod;
}

export interface Semester {
  id: string;
  name: string;
  startDate: ISODateString;
  endDate: ISODateString;
  timezone: string; // 기본 'Asia/Seoul'
}

export type SemesterInput = Omit<Semester, 'id'>;

export interface Schedule {
  id: string;
  courseId: string;
  weekday: Weekday;
  startTime: HHmm;
  endTime: HHmm;
}

export type ScheduleInput = Pick<Schedule, 'weekday' | 'startTime' | 'endTime'>;

export interface Course {
  id: string;
  semesterId: string;
  name: string;
  schedules: Schedule[];
}

export interface CourseInput {
  name: string;
  schedules?: ScheduleInput[];
}

// ---------- 현재 수업 (§8.1) ----------

export interface CurrentClassMatched {
  status: 'matched';
  course: { id: string; name: string };
  weekNumber: number;
  weekStartDate: ISODateString;
  weekEndDate: ISODateString;
  schedule: ScheduleInput;
  sessionPhotoCount: number;
}

export type ManualSelectionReason = 'no_matching_schedule' | 'ambiguous_schedule' | 'outside_semester';

export interface CurrentClassNeedsManual {
  status: 'needs_manual_selection';
  reason: ManualSelectionReason;
  suggestedWeekNumber: number | null;
}

export type CurrentClassResponse = CurrentClassMatched | CurrentClassNeedsManual;

// ---------- 사진 (§8.2) ----------

export interface UploadPhotoRequest {
  file: Blob;
  fileName?: string;
  semesterId: string;
  source: PhotoSource;
  /** 카메라는 필수. 갤러리에서 촬영 일시를 모르면 생략 */
  capturedAt?: ISODateTimeString;
  classification: Classification;
  courseId?: string;
  weekNumber?: number;
  clientRequestId: string;
  captureSessionId?: string;
}

export interface UploadPhotoResponse {
  id: string;
  courseId: string;
  courseName: string;
  weekNumber: number;
  capturedAt: ISODateTimeString | null;
  imageUrl: string;
  thumbnailUrl: string;
  analysisStatus: AnalysisStatus;
  sessionPhotoCount?: number;
}

export interface WeekPhoto {
  id: string;
  capturedAt: ISODateTimeString | null;
  uploadedAt?: ISODateTimeString;
  thumbnailUrl: string;
  imageUrl: string;
  analysisStatus: AnalysisStatus;
  rawText: string | null;
  imageDescription: string | null;
  unreadableNotes?: string[] | null;
}

/** GET /api/photos/:id — 확인 필요: 응답 필드는 FE 제안 */
export interface PhotoDetail extends WeekPhoto {
  courseId: string;
  courseName: string;
  weekNumber: number;
  source: PhotoSource;
}

export interface UpdatePhotoRequest {
  courseId?: string;
  weekNumber?: number;
}

export interface UpdatePhotoAnalysisRequest {
  rawText: string;
}

// ---------- 아카이브 / 주차 (§8.3) ----------

/** GET /api/semesters/:id/archive — 확인 필요: 응답 형태는 FE 제안 */
export interface ArchiveCourseSummary {
  courseId: string;
  courseName: string;
  photoCount: number;
  recordedWeekCount: number;
  analysisCounts: AnalysisCounts;
}

export interface ArchiveResponse {
  semesterId: string;
  courses: ArchiveCourseSummary[];
}

/** GET /api/courses/:id/weeks — 확인 필요: 응답 형태는 FE 제안 */
export interface WeekListItem {
  weekNumber: number;
  weekStartDate: ISODateString;
  weekEndDate: ISODateString;
  photoCount: number;
  summaryStatus: SummaryStatus;
  analysisCounts: AnalysisCounts;
}

export interface CourseWeeksResponse {
  courseId: string;
  courseName: string;
  weeks: WeekListItem[];
}

export interface WeeklySummary {
  status: SummaryStatus;
  text: string | null;
  basedOnVersion: number | null;
  generatedAt: ISODateTimeString | null;
}

export interface WeekDetail {
  courseId: string;
  courseName: string;
  weekNumber: number;
  weekStartDate: ISODateString;
  weekEndDate: ISODateString;
  photoCount: number;
  contentVersion: number;
  analysisCounts: AnalysisCounts;
  photos: WeekPhoto[];
  summary: WeeklySummary;
}

export interface GenerateSummaryResponse {
  status: SummaryStatus;
  basedOnVersion: number;
}

/** GET /api/semesters/:id/photos — 확인 필요: 응답 형태는 FE 제안 */
export interface GalleryPhoto {
  id: string;
  courseId: string;
  courseName: string;
  weekNumber: number;
  capturedAt: ISODateTimeString | null;
  uploadedAt: ISODateTimeString;
  thumbnailUrl: string;
  analysisStatus: AnalysisStatus;
}

export interface GalleryPhotosResponse {
  photos: GalleryPhoto[];
}

// ---------- 오류 (§8.5) ----------

export type ApiErrorCode =
  | 'NEEDS_MANUAL_SELECTION'
  | 'CLASSIFICATION_CONFLICT'
  | 'INVALID_WEEK'
  | 'INVALID_SCHEDULE'
  | 'UPLOAD_FAILED'
  | 'UNSUPPORTED_IMAGE'
  | 'ANALYSIS_FAILED'
  | 'SUMMARY_NOT_READY'
  | 'SUMMARY_FAILED'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  // FE 전용: 네트워크 단절, 형식이 맞지 않는 응답
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

export interface ApiErrorBody {
  error: { code: ApiErrorCode | string; message: string };
}
