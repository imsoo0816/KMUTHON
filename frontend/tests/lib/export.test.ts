import { describe, expect, it } from 'vitest';
import {
  buildExportFileName,
  buildExportText,
  formatCaptureTimes,
  getMaterialAvailability,
} from '../../src/lib/export';
import type { WeekDetail, WeekPhoto } from '../../src/types/api';

const photo = (id: string, capturedAt: string | null, rawText: string, status: WeekPhoto['analysisStatus'] = 'completed'): WeekPhoto => ({
  id, capturedAt, thumbnailUrl: '', imageUrl: '', analysisStatus: status, rawText: status === 'completed' ? rawText : null, imageDescription: null,
});

const week = (overrides: Partial<WeekDetail> = {}): WeekDetail => ({
  courseId: 'c', courseName: '디자인 연구', weekNumber: 3,
  weekStartDate: '2026-09-14', weekEndDate: '2026-09-20',
  photoCount: 3, contentVersion: 7,
  analysisCounts: { completed: 3, pending: 0, processing: 0, failed: 0 },
  photos: [
    // 순서를 섞어 정렬 확인
    photo('p2', '2026-09-14T10:35:00+09:00', 'Grid System — 그리드 시스템\n정렬 / 구조 / 일관성'),
    photo('p1', '2026-09-14T10:12:00+09:00', 'Visual Hierarchy — 시각적 위계\n크기 / 대비 / 위치 / 여백'),
    photo('p3', '2026-09-14T11:20:00+09:00', '정보의 중요도 → 시각적 강조 → 읽는 순서'),
  ],
  summary: { status: 'completed', text: '1. 시각적 위계\n정보의 중요도에 따라 읽는 순서를 설정한다.', basedOnVersion: 7, generatedAt: null },
  ...overrides,
});

const META = [
  '[수업 정보]',
  '과목명: 디자인 연구',
  '주차: 3주차',
  '수업 기간: 2026.09.14 ~ 2026.09.20',
  '촬영 일시: 2026.09.14 10:12, 10:35, 11:20',
  '사진 수: 3장',
].join('\n');

describe('내보내기 문자열 (§9)', () => {
  it('전체 텍스트 + 수업 정보 (§9.2와 동일)', () => {
    const text = buildExportText(week(), { materialType: 'full_text', method: 'copy', includeMetadata: true });
    expect(text).toBe(
      `${META}\n\n[주차별 전체 추출 텍스트]\n` +
        '[판서 01 | 2026.09.14 10:12]\nVisual Hierarchy — 시각적 위계\n크기 / 대비 / 위치 / 여백\n\n' +
        '[판서 02 | 2026.09.14 10:35]\nGrid System — 그리드 시스템\n정렬 / 구조 / 일관성\n\n' +
        '[판서 03 | 2026.09.14 11:20]\n정보의 중요도 → 시각적 강조 → 읽는 순서',
    );
  });

  it('수업 정보 OFF이면 정보 블록 제외, AI 지시문 없음', () => {
    const text = buildExportText(week(), { materialType: 'summary', method: 'txt', includeMetadata: false })!;
    expect(text.startsWith('[주차별 통합 요약]')).toBe(true);
    expect(text).not.toContain('[수업 정보]');
    expect(text).not.toContain('[학습 요청]');
  });

  it('AI 프롬프트는 수업 정보 필수 + 학습 요청 포함', () => {
    const text = buildExportText(week(), {
      materialType: 'summary', method: 'ai_prompt', includeMetadata: false, purpose: 'exam',
    })!;
    expect(text.startsWith(`${META}\n자료 유형: 주차별 통합 요약\n\n[수업 자료]\n`)).toBe(true);
    expect(text).toContain('[학습 요청]\n시험 대비 핵심 개념과 중요 내용을 체계적으로 정리해 줘.');
    expect(text).toContain('임의로 사실처럼 만들지 말고 알려 줘.');
  });

  it('직접 입력이 비면 기본 요청 사용', () => {
    const text = buildExportText(week(), {
      materialType: 'summary', method: 'ai_prompt', includeMetadata: true, purpose: 'custom', customInstruction: '  ',
    })!;
    expect(text).toContain('주요 개념 간의 관계를 정리해 줘.');
  });

  it('촬영 일시 미확인 표기', () => {
    const w = week({ photos: [photo('a', null, 'x'), photo('b', '2026-09-14T10:12:00+09:00', 'y')], photoCount: 2 });
    expect(formatCaptureTimes(w.photos)).toBe('2026.09.14 10:12, 촬영 일시 미확인 1장');
    expect(buildExportText(w, { materialType: 'full_text', method: 'copy', includeMetadata: false })).toContain(
      '[판서 02 | 촬영 일시 미확인]',
    );
  });

  it('분석 중이면 부분 결과와 누락 수 표시, 전부 미완료면 불가', () => {
    const partial = week({ photos: [photo('a', '2026-09-14T10:00:00+09:00', 'x'), photo('b', '2026-09-14T10:10:00+09:00', '', 'processing')] });
    expect(getMaterialAvailability(partial, 'full_text')).toEqual({ available: true, missingCount: 1, stale: false });
    expect(buildExportText(partial, { materialType: 'full_text', method: 'copy', includeMetadata: false })).toContain('1장은 포함되지 않았어요');

    const none = week({ photos: [photo('b', null, '', 'pending')] });
    expect(getMaterialAvailability(none, 'full_text')).toEqual({ available: false, reason: 'analyzing' });
    expect(buildExportText(none, { materialType: 'full_text', method: 'copy', includeMetadata: true })).toBeNull();
  });

  it('요약 상태: 미생성·생성 중·오래됨', () => {
    expect(getMaterialAvailability(week({ summary: { status: 'not_generated', text: null, basedOnVersion: null, generatedAt: null } }), 'summary'))
      .toEqual({ available: false, reason: 'summary_required' });
    expect(getMaterialAvailability(week({ summary: { status: 'generating', text: 'old', basedOnVersion: 6, generatedAt: null } }), 'summary'))
      .toEqual({ available: false, reason: 'summary_generating' });
    expect(getMaterialAvailability(week({ contentVersion: 8 }), 'summary')).toEqual({ available: true, missingCount: 0, stale: true });
  });

  it('TXT 파일명', () => {
    expect(buildExportFileName(week(), 'summary')).toBe('디자인연구_03주차_통합요약.txt');
    expect(buildExportFileName(week({ courseName: 'A/B: 설계?' }), 'full_text')).toBe('AB설계_03주차_전체텍스트.txt');
  });
});
