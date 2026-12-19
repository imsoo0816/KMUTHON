/**
 * 메모리 기반 mock API. §8 계약과 같은 응답 형태를 반환합니다.
 * - 사진 업로드 후 OCR이 pending → processing → completed 로 진행됩니다.
 * - 요약 생성은 generating 후 완료되며, 자료가 바뀌면 stale이 됩니다.
 * - 브라우저 콘솔에서 window.__mockControls 로 실패 상황을 재현할 수 있습니다.
 */
import { ApiError } from '../api/client';
import type { ApiService } from '../api/types';
import { toLocalDateString } from '../lib/datetime';
import { createId } from '../lib/id';
import { resolveCurrentClass } from '../lib/schedule';
import { isValidWeekNumber, getWeekRange } from '../lib/week';
import type {
  AnalysisCounts,
  Course,
  PhotoDetail,
  Semester,
  SummaryStatus,
  WeekDetail,
  WeekPhoto,
} from '../types/api';
import { createFixtures, emptyWeekRecord, type MockPhoto, type MockWeekRecord } from './fixtures';

const db = createFixtures();

const controls = {
  /** 다음 n번의 업로드를 UPLOAD_FAILED로 실패시킴 */
  failNextUploads: 0,
  /** 다음 n번의 업로드 사진 분석을 실패시킴 */
  failNextAnalyses: 0,
  /** 다음 요약 생성을 실패시킴 */
  failNextSummary: false,
  /** 응답 지연(ms) */
  latencyMs: 250,
  analysisDelayMs: 2500,
  summaryDelayMs: 2000,
  reset() {
    Object.assign(db, createFixtures());
  },
};

if (typeof window !== 'undefined') {
  (window as unknown as { __mockControls: typeof controls }).__mockControls = controls;
}

// ---------- 내부 유틸 ----------

const clone = <T>(value: T): T => structuredClone(value);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function respond<T>(fn: () => T): Promise<T> {
  await sleep(controls.latencyMs);
  return clone(fn());
}

const fail = (code: string, status: number, message: string): never => {
  throw new ApiError(code, status, message);
};

function findSemester(id: string): Semester {
  return db.semesters.find((s) => s.id === id) ?? fail('NOT_FOUND', 404, '학기를 찾을 수 없어요.');
}
function findCourse(id: string): Course {
  return db.courses.find((c) => c.id === id) ?? fail('NOT_FOUND', 404, '과목을 찾을 수 없어요.');
}
function findPhoto(id: string): MockPhoto {
  return db.photos.find((p) => p.id === id) ?? fail('NOT_FOUND', 404, '사진을 찾을 수 없어요.');
}
function weekKey(courseId: string, weekNumber: number) {
  return `${courseId}:${weekNumber}`;
}
function getWeekRecord(courseId: string, weekNumber: number): MockWeekRecord {
  const key = weekKey(courseId, weekNumber);
  let record = db.weekRecords.get(key);
  if (!record) {
    record = emptyWeekRecord();
    db.weekRecords.set(key, record);
  }
  return record;
}
function bumpVersion(courseId: string, weekNumber: number) {
  getWeekRecord(courseId, weekNumber).contentVersion += 1;
}

function summaryStatusOf(record: MockWeekRecord): SummaryStatus {
  if (record.summaryGenerating) return 'generating';
  if (record.summaryFailed && !record.summaryText) return 'failed';
  if (!record.summaryText) return 'not_generated';
  if (record.summaryBasedOnVersion !== record.contentVersion) return 'stale';
  return 'completed';
}

function countAnalysis(photos: MockPhoto[]): AnalysisCounts {
  const counts: AnalysisCounts = { pending: 0, processing: 0, completed: 0, failed: 0 };
  for (const p of photos) counts[p.analysisStatus] += 1;
  return counts;
}

function byCapturedAt(a: MockPhoto, b: MockPhoto) {
  const ta = a.capturedAt ? Date.parse(a.capturedAt) : Number.POSITIVE_INFINITY;
  const tb = b.capturedAt ? Date.parse(b.capturedAt) : Number.POSITIVE_INFINITY;
  return ta - tb || Date.parse(a.uploadedAt) - Date.parse(b.uploadedAt);
}

function toWeekPhoto(p: MockPhoto): WeekPhoto {
  return {
    id: p.id,
    capturedAt: p.capturedAt,
    uploadedAt: p.uploadedAt,
    thumbnailUrl: p.thumbnailUrl,
    imageUrl: p.imageUrl,
    analysisStatus: p.analysisStatus,
    rawText: p.analysisStatus === 'completed' ? p.rawText : null,
    imageDescription: p.analysisStatus === 'completed' ? p.imageDescription : null,
    unreadableNotes: p.unreadableNotes ?? null,
  };
}

function toPhotoDetail(p: MockPhoto): PhotoDetail {
  return {
    ...toWeekPhoto(p),
    courseId: p.courseId,
    courseName: findCourse(p.courseId).name,
    weekNumber: p.weekNumber,
    source: p.source,
  };
}

/** 같은 과목·같은 날짜(학기 시간대)의 카메라 사진 수 = 이번 수업 기록 장수 */
function countSessionPhotos(semester: Semester, courseId: string, at: Date): number {
  const date = toLocalDateString(at, semester.timezone);
  return db.photos.filter(
    (p) =>
      p.courseId === courseId &&
      p.source === 'camera' &&
      p.capturedAt !== null &&
      toLocalDateString(new Date(p.capturedAt), semester.timezone) === date,
  ).length;
}

function semesterCourses(semesterId: string) {
  return db.courses.filter((c) => c.semesterId === semesterId);
}

function scheduleAnalysis(photo: MockPhoto) {
  setTimeout(() => {
    if (photo.analysisStatus === 'pending') photo.analysisStatus = 'processing';
  }, controls.analysisDelayMs / 2);
  setTimeout(() => {
    if (!db.photos.includes(photo) || photo.analysisStatus !== 'processing') return;
    if (photo.failAnalysis) {
      photo.analysisStatus = 'failed';
      photo.failAnalysis = false;
      return;
    }
    photo.analysisStatus = 'completed';
    photo.rawText = `[mock OCR] ${findCourse(photo.courseId).name} 판서 내용\n핵심 개념 / 예시 / 정리`;
    bumpVersion(photo.courseId, photo.weekNumber); // OCR 결과 변경 → 요약 stale
  }, controls.analysisDelayMs);
}

function buildWeekDetail(courseId: string, weekNumber: number): WeekDetail {
  const course = findCourse(courseId);
  const semester = findSemester(course.semesterId);
  const photos = db.photos
    .filter((p) => p.courseId === courseId && p.weekNumber === weekNumber)
    .sort(byCapturedAt);
  const record = getWeekRecord(courseId, weekNumber);
  const range = getWeekRange(semester, weekNumber);
  return {
    courseId,
    courseName: course.name,
    weekNumber,
    weekStartDate: range.startDate,
    weekEndDate: range.endDate,
    photoCount: photos.length,
    contentVersion: record.contentVersion,
    analysisCounts: countAnalysis(photos),
    photos: photos.map(toWeekPhoto),
    summary: {
      status: summaryStatusOf(record),
      text: record.summaryText,
      basedOnVersion: record.summaryBasedOnVersion,
      generatedAt: record.summaryGeneratedAt,
    },
  };
}

function nowIso() {
  return new Date().toISOString();
}

// ---------- API ----------

export const mockApi: ApiService = {
  getMe: () => respond(() => db.me),
  updateSettings: (body) =>
    respond(() => {
      db.me.defaultExportMethod = body.defaultExportMethod;
      return db.me;
    }),
  completeOnboarding: () =>
    respond(() => {
      const semester = db.semesters[db.semesters.length - 1];
      if (!semester) fail('INVALID_SCHEDULE', 400, '학기 정보를 먼저 등록해 주세요.');
      if (semesterCourses(semester.id).length === 0) fail('INVALID_SCHEDULE', 400, '과목을 하나 이상 등록해 주세요.');
      db.me.onboardingCompleted = true;
      return db.me;
    }),

  listSemesters: () => respond(() => db.semesters),
  createSemester: (body) =>
    respond(() => {
      const semester = { id: createId('sem'), ...body };
      db.semesters.push(semester);
      return semester;
    }),
  updateSemester: (id, body) =>
    respond(() => {
      const semester = findSemester(id);
      Object.assign(semester, body);
      return semester;
    }),

  listCourses: (semesterId) => respond(() => semesterCourses(findSemester(semesterId).id)),
  createCourse: (semesterId, body) =>
    respond(() => {
      findSemester(semesterId);
      const id = createId('course');
      const course: Course = {
        id,
        semesterId,
        name: body.name,
        schedules: (body.schedules ?? []).map((s) => ({ ...s, id: createId('sch'), courseId: id })),
      };
      db.courses.push(course);
      return course;
    }),
  updateCourse: (courseId, body) =>
    respond(() => {
      const course = findCourse(courseId);
      course.name = body.name;
      return course;
    }),
  deleteCourse: (courseId) =>
    respond(() => {
      findCourse(courseId);
      // 기존 자료 보호: 사진이 있는 과목은 삭제하지 않음 (정책은 BE와 확인 필요)
      if (db.photos.some((p) => p.courseId === courseId)) {
        fail('INVALID_SCHEDULE', 409, '사진이 있는 과목은 삭제할 수 없어요.');
      }
      db.courses = db.courses.filter((c) => c.id !== courseId);
    }),

  createSchedule: (courseId, body) =>
    respond(() => {
      const course = findCourse(courseId);
      const schedule = { ...body, id: createId('sch'), courseId };
      course.schedules.push(schedule);
      return schedule;
    }),
  updateSchedule: (scheduleId, body) =>
    respond(() => {
      for (const course of db.courses) {
        const schedule = course.schedules.find((s) => s.id === scheduleId);
        if (schedule) {
          Object.assign(schedule, body);
          return schedule;
        }
      }
      return fail('NOT_FOUND', 404, '수업 일정을 찾을 수 없어요.');
    }),
  deleteSchedule: (scheduleId) =>
    respond(() => {
      for (const course of db.courses) {
        course.schedules = course.schedules.filter((s) => s.id !== scheduleId);
      }
    }),

  getCurrentClass: (semesterId, at) =>
    respond(() => {
      const semester = findSemester(semesterId);
      const date = new Date(at);
      const resolved = resolveCurrentClass(semester, semesterCourses(semesterId), date);
      if (resolved.status !== 'matched') return resolved;
      return { ...resolved, sessionPhotoCount: countSessionPhotos(semester, resolved.course.id, date) };
    }),

  uploadPhoto: async (body) => {
    await sleep(controls.latencyMs * 2);
    // 재시도 중복 방지
    const existing = db.photos.find((p) => p.clientRequestId === body.clientRequestId);
    if (existing) {
      return clone({ ...toUploadResponse(existing), sessionPhotoCount: sessionCountFor(existing, body.captureSessionId) });
    }
    if (controls.failNextUploads > 0) {
      controls.failNextUploads -= 1;
      fail('UPLOAD_FAILED', 500, '저장하지 못했어요. 다시 시도해 주세요.');
    }
    if (body.file.type && !body.file.type.startsWith('image/')) {
      fail('UNSUPPORTED_IMAGE', 400, '지원하지 않는 이미지예요.');
    }

    const semester = findSemester(body.semesterId);
    let courseId: string;
    let weekNumber: number;
    if (body.classification === 'automatic') {
      if (!body.capturedAt) fail('NEEDS_MANUAL_SELECTION', 400, '저장할 과목과 주차를 선택해 주세요.');
      const resolved = resolveCurrentClass(semester, semesterCourses(semester.id), new Date(body.capturedAt!));
      if (resolved.status !== 'matched') {
        return fail('NEEDS_MANUAL_SELECTION', 409, '저장할 과목과 주차를 선택해 주세요.');
      }
      if (
        (body.courseId && body.courseId !== resolved.course.id) ||
        (body.weekNumber !== undefined && body.weekNumber !== resolved.weekNumber)
      ) {
        fail('CLASSIFICATION_CONFLICT', 409, '수업 시간이 바뀌었어요. 과목과 주차를 확인해 주세요.');
      }
      courseId = resolved.course.id;
      weekNumber = resolved.weekNumber;
    } else {
      if (!body.courseId || body.weekNumber === undefined) {
        return fail('NEEDS_MANUAL_SELECTION', 400, '저장할 과목과 주차를 선택해 주세요.');
      }
      const course = findCourse(body.courseId);
      if (course.semesterId !== semester.id) fail('NOT_FOUND', 404, '과목을 찾을 수 없어요.');
      if (!isValidWeekNumber(semester, body.weekNumber)) fail('INVALID_WEEK', 400, '주차를 다시 선택해 주세요.');
      courseId = body.courseId;
      weekNumber = body.weekNumber;
    }

    const url = URL.createObjectURL(body.file);
    const photo: MockPhoto = {
      id: createId('photo'),
      semesterId: semester.id,
      courseId,
      weekNumber,
      capturedAt: body.capturedAt ?? null,
      uploadedAt: nowIso(),
      source: body.source,
      classification: body.classification,
      clientRequestId: body.clientRequestId,
      captureSessionId: body.captureSessionId,
      thumbnailUrl: url,
      imageUrl: url,
      analysisStatus: 'pending',
      rawText: null,
      imageDescription: null,
      unreadableNotes: null,
    };
    if (controls.failNextAnalyses > 0) {
      controls.failNextAnalyses -= 1;
      photo.failAnalysis = true;
    }
    db.photos.push(photo);
    bumpVersion(courseId, weekNumber);
    scheduleAnalysis(photo);

    return clone({ ...toUploadResponse(photo), sessionPhotoCount: sessionCountFor(photo, body.captureSessionId) });
  },

  getPhoto: (photoId) => respond(() => toPhotoDetail(findPhoto(photoId))),
  updatePhoto: (photoId, body) =>
    respond(() => {
      const photo = findPhoto(photoId);
      const course = findCourse(body.courseId ?? photo.courseId);
      const semester = findSemester(course.semesterId);
      const weekNumber = body.weekNumber ?? photo.weekNumber;
      if (!isValidWeekNumber(semester, weekNumber)) fail('INVALID_WEEK', 400, '주차를 다시 선택해 주세요.');
      bumpVersion(photo.courseId, photo.weekNumber);
      photo.courseId = course.id;
      photo.weekNumber = weekNumber;
      photo.classification = 'manual';
      bumpVersion(photo.courseId, photo.weekNumber);
      return toPhotoDetail(photo);
    }),
  deletePhoto: (photoId) =>
    respond(() => {
      const photo = findPhoto(photoId);
      db.photos = db.photos.filter((p) => p.id !== photoId);
      bumpVersion(photo.courseId, photo.weekNumber);
    }),
  updatePhotoAnalysis: (photoId, body) =>
    respond(() => {
      const photo = findPhoto(photoId);
      photo.rawText = body.rawText;
      photo.analysisStatus = 'completed';
      bumpVersion(photo.courseId, photo.weekNumber);
      return toPhotoDetail(photo);
    }),
  retryAnalysis: (photoId) =>
    respond(() => {
      const photo = findPhoto(photoId);
      if (photo.analysisStatus !== 'failed') return toPhotoDetail(photo);
      photo.analysisStatus = 'pending';
      scheduleAnalysis(photo);
      return toPhotoDetail(photo);
    }),

  getArchive: (semesterId) =>
    respond(() => ({
      semesterId,
      courses: semesterCourses(findSemester(semesterId).id).map((course) => {
        const photos = db.photos.filter((p) => p.courseId === course.id);
        return {
          courseId: course.id,
          courseName: course.name,
          photoCount: photos.length,
          recordedWeekCount: new Set(photos.map((p) => p.weekNumber)).size,
          analysisCounts: countAnalysis(photos),
        };
      }),
    })),
  getCourseWeeks: (courseId) =>
    respond(() => {
      const course = findCourse(courseId);
      const semester = findSemester(course.semesterId);
      const weekNumbers = new Set(db.photos.filter((p) => p.courseId === courseId).map((p) => p.weekNumber));
      return {
        courseId,
        courseName: course.name,
        weeks: [...weekNumbers]
          .sort((a, b) => a - b)
          .map((weekNumber) => {
            const detail = buildWeekDetail(courseId, weekNumber);
            const range = getWeekRange(semester, weekNumber);
            return {
              weekNumber,
              weekStartDate: range.startDate,
              weekEndDate: range.endDate,
              photoCount: detail.photoCount,
              summaryStatus: detail.summary.status,
              analysisCounts: detail.analysisCounts,
            };
          }),
      };
    }),
  getWeekDetail: (courseId, weekNumber) =>
    respond(() => {
      const course = findCourse(courseId);
      if (!isValidWeekNumber(findSemester(course.semesterId), weekNumber)) {
        fail('INVALID_WEEK', 400, '주차를 다시 선택해 주세요.');
      }
      return buildWeekDetail(courseId, weekNumber);
    }),
  listGalleryPhotos: (semesterId, courseId) =>
    respond(() => ({
      photos: db.photos
        .filter((p) => p.semesterId === semesterId && (!courseId || p.courseId === courseId))
        .sort((a, b) => -byCapturedAt(a, b))
        .map((p) => ({
          id: p.id,
          courseId: p.courseId,
          courseName: findCourse(p.courseId).name,
          weekNumber: p.weekNumber,
          capturedAt: p.capturedAt,
          uploadedAt: p.uploadedAt,
          thumbnailUrl: p.thumbnailUrl,
          analysisStatus: p.analysisStatus,
        })),
    })),
  generateSummary: (courseId, weekNumber) =>
    respond(() => {
      const record = getWeekRecord(courseId, weekNumber);
      const photos = db.photos.filter((p) => p.courseId === courseId && p.weekNumber === weekNumber);
      if (photos.length === 0 || photos.some((p) => p.analysisStatus !== 'completed')) {
        fail('SUMMARY_NOT_READY', 409, '모든 사진의 분석이 끝난 뒤 요약할 수 있어요.');
      }
      const version = record.contentVersion;
      // 같은 버전 중복 실행 방지 / 최신 요약 재사용
      if (record.summaryGenerating || (record.summaryText && record.summaryBasedOnVersion === version)) {
        return { status: summaryStatusOf(record), basedOnVersion: version };
      }
      record.summaryGenerating = true;
      record.summaryFailed = false;
      const shouldFail = controls.failNextSummary;
      controls.failNextSummary = false;
      setTimeout(() => {
        record.summaryGenerating = false;
        if (shouldFail) {
          record.summaryFailed = true;
          return;
        }
        const texts = photos
          .sort(byCapturedAt)
          .map((p, i) => `${i + 1}. ${(p.rawText ?? '').split('\n')[0]}`);
        record.summaryText = `[mock 요약]\n${texts.join('\n')}`;
        // 생성 중 자료가 바뀌었다면 이전 버전 결과로 남김 → stale
        record.summaryBasedOnVersion = version;
        record.summaryGeneratedAt = nowIso();
      }, controls.summaryDelayMs);
      return { status: 'generating' as const, basedOnVersion: version };
    }),
};

function toUploadResponse(p: MockPhoto) {
  return {
    id: p.id,
    courseId: p.courseId,
    courseName: findCourse(p.courseId).name,
    weekNumber: p.weekNumber,
    capturedAt: p.capturedAt,
    imageUrl: p.imageUrl,
    thumbnailUrl: p.thumbnailUrl,
    analysisStatus: p.analysisStatus,
  };
}

function sessionCountFor(photo: MockPhoto, captureSessionId?: string): number | undefined {
  if (photo.source !== 'camera') return undefined;
  if (photo.classification === 'manual' && captureSessionId) {
    return db.photos.filter((p) => p.captureSessionId === captureSessionId && p.courseId === photo.courseId).length;
  }
  const semester = findSemester(photo.semesterId);
  return photo.capturedAt ? countSessionPhotos(semester, photo.courseId, new Date(photo.capturedAt)) : undefined;
}
