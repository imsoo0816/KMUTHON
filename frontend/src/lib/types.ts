export type ExportMethod = 'copy' | 'txt' | 'ai_prompt';
export type MaterialType = 'full_text' | 'summary';
export type Purpose = 'review' | 'exam' | 'quiz' | 'custom';
export interface Settings { id: string; name?: string | null; defaultExportMethod: ExportMethod; onboardingCompleted: boolean }
export interface Semester { id: string; name: string; startDate: string; endDate: string; timezone: string }
export interface Course { id: string; semesterId: string; name: string }
export interface Schedule { id: string; courseId: string; weekday: number; startTime: string; endTime: string }
export interface CourseDetail extends Course { schedules: Schedule[] }
export interface ArchiveCourse extends Course { photoCount: number; recordedWeekCount: number }
export interface Week { weekNumber: number; weekStartDate: string; weekEndDate: string; photoCount: number; summaryStatus: string }
export interface Photo {
  id: string; semesterId: string; courseId: string; weekNumber: number;
  capturedAt: string | null; uploadedAt: string; source: 'camera' | 'gallery';
  analysisStatus: 'pending' | 'processing' | 'completed' | 'failed';
  rawText: string | null; imageDescription: string | null; unreadableNotes: string | null; imageUrl: string;
  thumbnailUrl?: string; classification?: 'automatic' | 'manual'; captureSessionId?: string | null;
}
export interface Summary { status: 'not_generated' | 'completed' | 'stale'; text: string | null; generatedAt?: string; basedOnVersion?: number }
export interface WeekDetail {
  courseId: string; courseName: string; weekNumber: number; weekStartDate: string; weekEndDate: string;
  photoCount: number; photos: Photo[]; summary: Summary; contentVersion: number;
  analysisCounts: Record<Photo['analysisStatus'], number>;
}
export type CurrentClass =
  | { status: 'matched'; course: Pick<Course, 'id' | 'name'>; weekNumber: number; weekStartDate?: string; weekEndDate?: string; sessionPhotoCount?: number; schedule: Omit<Schedule, 'id' | 'courseId'> }
  | { status: 'needs_manual_selection'; reason: 'no_matching_schedule' | 'ambiguous_schedule' | 'outside_semester' | string; suggestedWeekNumber: number | null };
export const weekdays = ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일'];
