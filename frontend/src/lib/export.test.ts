import { describe, expect, it } from 'vitest';
import { captureTimes, exportFileName, exportReadiness, formatExport, type ExportOptions } from './export';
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

describe('스펙 §9 형식', () => {
  const photo = (id: string, capturedAt: string | null, rawText: string, analysisStatus: WeekDetail['photos'][number]['analysisStatus'] = 'completed') => ({
    id, semesterId: 's', courseId: 'course', weekNumber: 3, capturedAt, uploadedAt: '2026-09-14T03:00:00Z', source: 'camera' as const,
    analysisStatus, rawText: analysisStatus === 'completed' ? rawText : null, imageDescription: null, unreadableNotes: null, imageUrl: '',
  });
  const full: WeekDetail = {
    ...week, photoCount: 3,
    photos: [
      photo('b', '2026-09-14T10:35:00+09:00', 'Grid System — 그리드 시스템\n정렬 / 구조 / 일관성'),
      photo('a', '2026-09-14T10:12:00+09:00', 'Visual Hierarchy — 시각적 위계\n크기 / 대비 / 위치 / 여백'),
      photo('c', '2026-09-14T11:20:00+09:00', '정보의 중요도 → 시각적 강조 → 읽는 순서'),
    ],
    analysisCounts: { completed: 3, pending: 0, processing: 0, failed: 0 },
  };

  it('전체 텍스트가 §9.2 예시와 같다', () => {
    expect(formatExport(full, { ...options, metadata: true })).toBe([
      '[수업 정보]', '과목명: 디자인 연구', '주차: 3주차', '수업 기간: 2026.09.14 ~ 2026.09.20',
      '촬영 일시: 2026.09.14 10:12, 10:35, 11:20', '사진 수: 3장', '',
      '[주차별 전체 추출 텍스트]',
      '[판서 01 | 2026.09.14 10:12]', 'Visual Hierarchy — 시각적 위계', '크기 / 대비 / 위치 / 여백', '',
      '[판서 02 | 2026.09.14 10:35]', 'Grid System — 그리드 시스템', '정렬 / 구조 / 일관성', '',
      '[판서 03 | 2026.09.14 11:20]', '정보의 중요도 → 시각적 강조 → 읽는 순서',
    ].join('\n'));
  });

  it('AI 프롬프트는 자료 유형과 안전 문구를 포함한다', () => {
    const text = formatExport(full, { ...options, method: 'ai_prompt', material: 'summary' });
    expect(text).toContain('사진 수: 3장\n자료 유형: 주차별 통합 요약\n\n[수업 자료]\n핵심 개념 정리');
    expect(text).toContain('임의로 사실처럼 만들지 말고 알려 줘.');
  });

  it('분석 안 된 사진은 빼고 누락 수를 알린다', () => {
    const partial = { ...full, photos: [full.photos[0], photo('d', null, '', 'pending')] };
    expect(exportReadiness(partial, 'full_text')).toEqual({ ready: true, missing: 1, stale: false });
    const text = formatExport(partial, options);
    expect(text).toContain('1장은 포함되지 않았어요');
    expect(captureTimes(partial.photos)).toBe('2026.09.14 10:35, 촬영 일시 미확인 1장');
  });

  it('내보내기 가능 여부: 사진 없음, 분석 전, 요약 없음, 오래된 요약', () => {
    expect(exportReadiness({ ...full, photos: [] }, 'full_text').ready).toBe(false);
    expect(exportReadiness({ ...full, photos: [photo('x', null, '', 'processing')] }, 'full_text')).toMatchObject({ ready: false, reason: expect.stringContaining('분석 중') });
    expect(exportReadiness({ ...full, summary: { status: 'not_generated', text: null } }, 'summary').ready).toBe(false);
    expect(exportReadiness({ ...full, summary: { status: 'stale', text: '옛 요약' } }, 'summary')).toEqual({ ready: true, missing: 0, stale: true });
  });

  it('TXT 파일명에서 공백과 금지 문자를 뺀다', () => {
    expect(exportFileName(full, 'summary')).toBe('디자인연구_03주차_통합요약.txt');
    expect(exportFileName({ courseName: 'A/B: 설계?', weekNumber: 12 }, 'full_text')).toBe('AB설계_12주차_전체텍스트.txt');
  });
});
