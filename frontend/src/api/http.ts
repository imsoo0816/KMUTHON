/** 실제 백엔드 REST 구현 (§8 경로) */
import type { ApiService } from './types';
import { request } from './client';

const enc = encodeURIComponent;

export const httpApi: ApiService = {
  getMe: () => request('/api/me'),
  updateSettings: (body) => request('/api/me/settings', { method: 'PATCH', body }),
  completeOnboarding: () => request('/api/onboarding/complete', { method: 'POST' }),

  listSemesters: () => request('/api/semesters'),
  createSemester: (body) => request('/api/semesters', { method: 'POST', body }),
  updateSemester: (id, body) => request(`/api/semesters/${enc(id)}`, { method: 'PATCH', body }),

  listCourses: (semesterId) => request(`/api/semesters/${enc(semesterId)}/courses`),
  createCourse: (semesterId, body) =>
    request(`/api/semesters/${enc(semesterId)}/courses`, { method: 'POST', body }),
  updateCourse: (courseId, body) => request(`/api/courses/${enc(courseId)}`, { method: 'PATCH', body }),
  deleteCourse: (courseId) => request(`/api/courses/${enc(courseId)}`, { method: 'DELETE' }),

  createSchedule: (courseId, body) =>
    request(`/api/courses/${enc(courseId)}/schedules`, { method: 'POST', body }),
  updateSchedule: (scheduleId, body) =>
    request(`/api/schedules/${enc(scheduleId)}`, { method: 'PATCH', body }),
  deleteSchedule: (scheduleId) => request(`/api/schedules/${enc(scheduleId)}`, { method: 'DELETE' }),

  getCurrentClass: (semesterId, at) =>
    request(`/api/semesters/${enc(semesterId)}/current-class`, { query: { at } }),

  uploadPhoto: (body) => {
    const form = new FormData();
    form.append('file', body.file, body.fileName ?? 'photo.jpg');
    form.append('semesterId', body.semesterId);
    form.append('source', body.source);
    form.append('classification', body.classification);
    form.append('clientRequestId', body.clientRequestId);
    if (body.capturedAt) form.append('capturedAt', body.capturedAt);
    if (body.courseId) form.append('courseId', body.courseId);
    if (body.weekNumber !== undefined) form.append('weekNumber', String(body.weekNumber));
    if (body.captureSessionId) form.append('captureSessionId', body.captureSessionId);
    return request('/api/photos', { method: 'POST', body: form });
  },
  getPhoto: (photoId) => request(`/api/photos/${enc(photoId)}`),
  updatePhoto: (photoId, body) => request(`/api/photos/${enc(photoId)}`, { method: 'PATCH', body }),
  deletePhoto: (photoId) => request(`/api/photos/${enc(photoId)}`, { method: 'DELETE' }),
  updatePhotoAnalysis: (photoId, body) =>
    request(`/api/photos/${enc(photoId)}/analysis`, { method: 'PATCH', body }),
  retryAnalysis: (photoId) => request(`/api/photos/${enc(photoId)}/analysis/retry`, { method: 'POST' }),

  getArchive: (semesterId) => request(`/api/semesters/${enc(semesterId)}/archive`),
  getCourseWeeks: (courseId) => request(`/api/courses/${enc(courseId)}/weeks`),
  getWeekDetail: (courseId, weekNumber) => request(`/api/courses/${enc(courseId)}/weeks/${weekNumber}`),
  listGalleryPhotos: (semesterId, courseId) =>
    request(`/api/semesters/${enc(semesterId)}/photos`, { query: { courseId } }),
  generateSummary: (courseId, weekNumber) =>
    request(`/api/courses/${enc(courseId)}/weeks/${weekNumber}/summary`, { method: 'POST' }),
};
