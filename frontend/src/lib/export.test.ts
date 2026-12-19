import { describe, expect, it } from 'vitest';
import { formatExport, type ExportOptions } from './export';
import type { WeekDetail } from './types';

const week: WeekDetail = {
  courseId: 'course', courseName: '디자인 연구', weekNumber: 3,
  weekStartDate: '2026-09-14', weekEndDate: '2026-09-20',
  photoCount: 1, contentVersion: 1,
  photos: [{ id: 'photo', semesterId: 'semester', courseId: 'course', weekNumber: 3,
    capturedAt: null, uploadedAt: '2026-09-14T00:00:00Z', source: 'gallery',
    analysisStatus: 'completed', rawText: '시각적 위계', imageDescription: null,
    unreadableNotes: null, imageUrl: '/api/photos/photo/image' }],
  summary: { status: 'completed', text: '핵심 개념 정리' },
  analysisCounts: { completed: 1, pending: 0, processing: 0, failed: 0 },
};
const options: ExportOptions = { material: 'full_text', method: 'copy', metadata: false, purpose: 'exam', custom: '' };
describe('학습 자료 내보내기', () => {
  it('일반 복사에서는 학습 요청과 선택 해제된 수업 정보를 제외한다', () => {
    const text = formatExport(week, options);
    expect(text).toContain('시각적 위계');
    expect(text).toContain('판서 01');
    expect(text).not.toContain('[학습 요청]');
    expect(text).not.toContain('[수업 정보]');
  });
  it('AI 프롬프트에는 수업 정보와 선택한 요청을 포함한다', () => {
    const text = formatExport(week, { ...options, method: 'ai_prompt', material: 'summary' });
    expect(text).toContain('[수업 정보]');
    expect(text).toContain('디자인 연구');
    expect(text).toContain('핵심 개념 정리');
    expect(text).toContain('시험 대비');
  });
  it('직접 입력한 요청을 사용한다', () => {
    expect(formatExport(week, { ...options, method: 'ai_prompt', purpose: 'custom', custom: '핵심만 정리해 줘' })).toContain('핵심만 정리해 줘');
  });
});
