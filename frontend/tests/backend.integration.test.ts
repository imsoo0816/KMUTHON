// Runs the frontend API client and capture/import/export rules against the real backend (backend/server.mjs).
// Skipped automatically when the backend folder is not next to the frontend.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const backendDir = fileURLToPath(new URL('../../backend/', import.meta.url));
const available = existsSync(join(backendDir, 'server.mjs'));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);

let child: ChildProcess; let dataDir: string;
let api: typeof import('../src/lib/api');
let capture: typeof import('../src/lib/capture');
let importer: typeof import('../src/lib/importer');
let exporter: typeof import('../src/lib/export');
let summary: typeof import('../src/lib/summary');

beforeAll(async () => {
  if (!available) return;
  dataDir = await mkdtemp(join(tmpdir(), 'kmuthon-fe-'));
  const port = 33000 + Math.floor(Math.random() * 20000);
  child = spawn(process.execPath, ['server.mjs'], {
    cwd: backendDir, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, DATA_DIR: dataDir, PORT: String(port), OPENAI_API_KEY: '', OPENAI_MODEL: '' },
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('backend start timeout')), 10000);
    child.stdout!.on('data', d => { if (String(d).includes('listening')) { clearTimeout(timer); resolve(); } });
    child.on('exit', code => reject(new Error(`backend exited ${code}`)));
  });
  vi.stubEnv('VITE_API_BASE_URL', `http://127.0.0.1:${port}`);
  api = await import('../src/lib/api');
  capture = await import('../src/lib/capture');
  importer = await import('../src/lib/importer');
  exporter = await import('../src/lib/export');
  summary = await import('../src/lib/summary');
}, 20000);

afterAll(async () => {
  child?.kill();
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
});

describe.skipIf(!available)('실제 백엔드 연동', () => {
  let semesterId = ''; let courseId = ''; let otherCourseId = '';
  const at = '2026-09-14T10:12:00+09:00';

  function photoForm(fields: Record<string, string>, file: Blob = new Blob([JPEG], { type: 'image/jpeg' })) {
    const form = new FormData();
    form.append('file', file, 'capture.jpg');
    for (const [k, v] of Object.entries({ semesterId, source: 'camera', ...fields })) form.append(k, v);
    return form;
  }

  it('온보딩: 학기·과목·시간표 등록 후 현재 수업 판정', async () => {
    const semester = await api.post<{ id: string }>('/semesters', { name: '2026년 2학기', startDate: '2026-09-01', endDate: '2026-12-18', timezone: 'Asia/Seoul' });
    semesterId = semester.id;
    courseId = (await api.post<{ id: string }>(`/semesters/${semesterId}/courses`, { name: '디자인 연구' })).id;
    otherCourseId = (await api.post<{ id: string }>(`/semesters/${semesterId}/courses`, { name: '자료구조' })).id;
    await api.post(`/courses/${courseId}/schedules`, { weekday: 1, startTime: '10:00', endTime: '12:00' });
    await api.post(`/courses/${otherCourseId}/schedules`, { weekday: 1, startTime: '12:00', endTime: '13:00' });
    await api.patch('/me/settings', { defaultExportMethod: 'ai_prompt' });
    await api.post('/onboarding/complete');
    expect(await api.get('/me')).toMatchObject({ onboardingCompleted: true, defaultExportMethod: 'ai_prompt' });

    const current = await api.get<{ status: string; course: { id: string }; weekNumber: number; sessionPhotoCount: number }>(`/semesters/${semesterId}/current-class?at=${encodeURIComponent(at)}`);
    expect(current).toMatchObject({ status: 'matched', course: { id: courseId }, weekNumber: 3, sessionPhotoCount: 0 });
    // Ends at 12:00 → the camera refreshes exactly then.
    expect(capture.msUntilClassEnd(current as never, 'Asia/Seoul', new Date(at))).toBe(108 * 60_000);
  });

  it('잘못된 입력은 서버 메시지로 안내된다', async () => {
    await expect(api.post(`/courses/${courseId}/schedules`, { weekday: 1, startTime: '12:00', endTime: '10:00' }))
      .rejects.toMatchObject({ code: 'INVALID_SCHEDULE', message: '요일과 수업 시간을 확인해 주세요.' });
  });

  it('촬영: 자동 저장, 같은 요청 재시도는 중복 저장하지 않음, 장수 갱신', async () => {
    const first = await api.upload<{ id: string; courseId: string; weekNumber: number; analysisStatus: string }>(
      photoForm({ classification: 'automatic', capturedAt: at, clientRequestId: 'shot-1', courseId, weekNumber: '3' }));
    expect(first).toMatchObject({ courseId, weekNumber: 3, analysisStatus: 'pending' });
    const again = await api.upload<{ id: string }>(photoForm({ classification: 'automatic', capturedAt: at, clientRequestId: 'shot-1', courseId, weekNumber: '3' }));
    expect(again.id).toBe(first.id);
    const current = await api.get<{ sessionPhotoCount: number }>(`/semesters/${semesterId}/current-class?at=${encodeURIComponent(at)}`);
    expect(current.sessionPhotoCount).toBe(1);
  });

  it('촬영: 수업이 바뀐 뒤의 사진은 충돌 → 서버 판정으로 다시 저장', async () => {
    // The screen still shows 디자인 연구 but the shutter was pressed at 12:01 (자료구조).
    const shot = { classification: 'automatic', capturedAt: '2026-09-14T12:01:00+09:00', clientRequestId: 'shot-2' };
    const error = await api.upload(photoForm({ ...shot, courseId, weekNumber: '3' })).catch(e => e);
    expect(capture.uploadFailure(error)).toBe('reclassify');
    const saved = await api.upload<{ courseId: string }>(photoForm(shot));
    expect(saved.courseId).toBe(otherCourseId);
  });

  it('촬영: 수업 시간이 아니면 선택 요청 → 수동 지정으로 같은 사진 저장', async () => {
    const shot = { capturedAt: '2026-09-14T09:00:00+09:00', clientRequestId: 'shot-3' };
    const error = await api.upload(photoForm({ ...shot, classification: 'automatic' })).catch(e => e);
    expect(capture.uploadFailure(error)).toBe('select');
    expect(error.message).toBe('저장할 과목과 주차를 선택해 주세요.');
    const saved = await api.upload<{ courseId: string; weekNumber: number; classification: string }>(
      photoForm({ ...shot, classification: 'manual', courseId, weekNumber: '3' }));
    expect(saved).toMatchObject({ courseId, weekNumber: 3, classification: 'manual' });
  });

  it('촬영: 이미지가 아닌 파일은 재시도 대상이 아니다', async () => {
    const error = await api.upload(photoForm({ classification: 'manual', capturedAt: at, clientRequestId: 'shot-4', courseId, weekNumber: '3' }, new Blob(['not an image'], { type: 'image/jpeg' }))).catch(e => e);
    expect(error.code).toBe('UNSUPPORTED_IMAGE');
    expect(capture.uploadFailure(error)).toBe('discard');
  });

  it('기존 사진 추가: 한 장이 실패해도 나머지는 저장된다', async () => {
    const items = [
      { id: 'gal-1', file: new Blob([JPEG], { type: 'image/jpeg' }), week: 2 },
      { id: 'gal-2', file: new Blob(['broken'], { type: 'image/jpeg' }), week: 2 },
      { id: 'gal-3', file: new Blob([JPEG], { type: 'image/jpeg' }), week: 4 },
    ];
    const results = await importer.uploadEach(items, item => {
      const form = new FormData();
      form.append('file', item.file, `${item.id}.jpg`);
      for (const [k, v] of Object.entries({ semesterId, courseId, weekNumber: String(item.week), source: 'gallery', classification: 'manual', clientRequestId: item.id })) form.append(k, v);
      return api.upload(form);
    });
    expect(results.map(r => r.ok)).toEqual([true, false, true]);
    expect(importer.resultMessage(results)).toContain('2장 저장, 1장 실패');
    const weeks = await api.get<{ weekNumber: number; photoCount: number }[]>(`/courses/${courseId}/weeks`);
    expect(weeks.find(w => w.weekNumber === 2)?.photoCount).toBe(1);
    expect(weeks.find(w => w.weekNumber === 4)?.photoCount).toBe(1);
  });

  it('주차 상세 → 텍스트 입력 → 내보내기, AI 미설정 시 요약 안내', async () => {
    type Week = Parameters<typeof exporter.formatExport>[0];
    let week = await api.get<Week>(`/courses/${courseId}/weeks/3`);
    expect(week.photoCount).toBe(2);
    // No AI configured: photos stay pending, so full text is not exportable yet and summary is blocked.
    expect(exporter.exportReadiness(week, 'full_text').ready).toBe(false);
    expect(summary.summaryAvailability(week).canGenerate).toBe(false);
    await expect(api.post(`/photos/${week.photos[0].id}/analysis/retry`)).rejects.toMatchObject({ code: 'ANALYSIS_UNAVAILABLE' });

    await api.patch(`/photos/${week.photos[0].id}/analysis`, { rawText: 'Visual Hierarchy — 시각적 위계' });
    week = await api.get<Week>(`/courses/${courseId}/weeks/3`);
    expect(exporter.exportReadiness(week, 'full_text')).toEqual({ ready: true, missing: 1, stale: false });
    const text = exporter.formatExport(week, { material: 'full_text', method: 'copy', metadata: true, purpose: 'exam', custom: '' });
    expect(text).toContain('과목명: 디자인 연구\n주차: 3주차\n수업 기간: 2026.09.14 ~ 2026.09.20');
    expect(text).toContain('[판서 01 | 2026.09.14 09:00]\nVisual Hierarchy — 시각적 위계');
    expect(text).toContain('1장은 포함되지 않았어요');

    await api.patch(`/photos/${week.photos[1].id}/analysis`, { rawText: '크기 / 대비 / 위치 / 여백' });
    week = await api.get<Week>(`/courses/${courseId}/weeks/3`);
    expect(summary.summaryAvailability(week).canGenerate).toBe(true);
    await expect(api.post(`/courses/${courseId}/weeks/3/summary`)).rejects.toMatchObject({ code: 'SUMMARY_UNAVAILABLE', message: 'AI 요약 서비스가 아직 설정되지 않았습니다.' });
  });

  it('사진 이동·삭제 후 주차 집계가 바뀐다', async () => {
    const photos = await api.get<{ id: string; weekNumber: number; courseId: string }[]>(`/semesters/${semesterId}/photos?courseId=${courseId}`);
    const target = photos.find(p => p.weekNumber === 4)!;
    await api.patch(`/photos/${target.id}`, { courseId, weekNumber: 5 });
    await api.remove(`/photos/${target.id}`);
    await expect(api.get(`/photos/${target.id}`)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const archive = await api.get<{ id: string; photoCount: number }[]>(`/semesters/${semesterId}/archive`);
    expect(archive.find(c => c.id === courseId)?.photoCount).toBe(3);
    await expect(api.remove(`/courses/${courseId}`)).rejects.toMatchObject({ code: 'COURSE_HAS_PHOTOS' });
  });

  it('연속 촬영 업로드는 각각 저장되고 같은 요청의 재시도는 중복되지 않는다', async () => {
    const fields = { classification: 'automatic', capturedAt: at, courseId, weekNumber: '3' };
    const [first, second] = await Promise.all([
      api.upload<{ id: string }>(photoForm({ ...fields, clientRequestId: 'burst-1' })),
      api.upload<{ id: string }>(photoForm({ ...fields, clientRequestId: 'burst-2' })),
    ]);
    expect(first.id).not.toBe(second.id);
    const retry = await api.upload<{ id: string }>(photoForm({ ...fields, clientRequestId: 'burst-1' }));
    expect(retry.id).toBe(first.id);
    const photos = await api.get<{ id: string }[]>(`/semesters/${semesterId}/photos?courseId=${courseId}`);
    expect(photos.filter(p => p.id === first.id || p.id === second.id)).toHaveLength(2);
  });

});
