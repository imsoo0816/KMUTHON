/** HTTP 구현과 mock 구현이 공유하는 API 인터페이스 (§8) */
import type {
  ArchiveResponse,
  Course,
  CourseInput,
  CourseWeeksResponse,
  CurrentClassResponse,
  GalleryPhotosResponse,
  GenerateSummaryResponse,
  Me,
  PhotoDetail,
  Schedule,
  ScheduleInput,
  Semester,
  SemesterInput,
  UpdatePhotoAnalysisRequest,
  UpdatePhotoRequest,
  UpdateSettingsRequest,
  UploadPhotoRequest,
  UploadPhotoResponse,
  WeekDetail,
} from '../types/api';

export interface ApiService {
  getMe(): Promise<Me>;
  updateSettings(body: UpdateSettingsRequest): Promise<Me>;
  completeOnboarding(): Promise<Me>;

  listSemesters(): Promise<Semester[]>;
  createSemester(body: SemesterInput): Promise<Semester>;
  updateSemester(id: string, body: Partial<SemesterInput>): Promise<Semester>;

  listCourses(semesterId: string): Promise<Course[]>;
  createCourse(semesterId: string, body: CourseInput): Promise<Course>;
  updateCourse(courseId: string, body: { name: string }): Promise<Course>;
  deleteCourse(courseId: string): Promise<void>;

  createSchedule(courseId: string, body: ScheduleInput): Promise<Schedule>;
  updateSchedule(scheduleId: string, body: Partial<ScheduleInput>): Promise<Schedule>;
  deleteSchedule(scheduleId: string): Promise<void>;

  getCurrentClass(semesterId: string, at: string): Promise<CurrentClassResponse>;

  uploadPhoto(body: UploadPhotoRequest): Promise<UploadPhotoResponse>;
  getPhoto(photoId: string): Promise<PhotoDetail>;
  updatePhoto(photoId: string, body: UpdatePhotoRequest): Promise<PhotoDetail>;
  deletePhoto(photoId: string): Promise<void>;
  updatePhotoAnalysis(photoId: string, body: UpdatePhotoAnalysisRequest): Promise<PhotoDetail>;
  retryAnalysis(photoId: string): Promise<PhotoDetail>;

  getArchive(semesterId: string): Promise<ArchiveResponse>;
  getCourseWeeks(courseId: string): Promise<CourseWeeksResponse>;
  getWeekDetail(courseId: string, weekNumber: number): Promise<WeekDetail>;
  listGalleryPhotos(semesterId: string, courseId?: string): Promise<GalleryPhotosResponse>;
  generateSummary(courseId: string, weekNumber: number): Promise<GenerateSummaryResponse>;
}
