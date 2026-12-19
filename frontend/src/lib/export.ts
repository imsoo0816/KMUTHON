/**
 * 학습 자료 내보내기 문자열 생성 (§9). 추가 AI 호출 없이 템플릿으로만 만듭니다.
 * 미리보기·클립보드·TXT 파일에 같은 문자열을 사용합니다.
 */
import type {
  ExportMethod,
  LearningPurpose,
  MaterialType,
  WeekDetail,
  WeekPhoto,
} from '../types/api';
import { DEFAULT_TIMEZONE, formatDotDate, toLocalDateString, toLocalTimeString } from './datetime';
import { sanitizeFileName } from './files';

export interface ExportOptions {
  materialType: MaterialType;
  method: ExportMethod;
  /** ai_prompt에서는 항상 true로 처리 */
  includeMetadata: boolean;
  purpose?: LearningPurpose;
  customInstruction?: string;
}

export const MATERIAL_LABELS: Record<MaterialType, string> = {
  full_text: '주차별 전체 추출 텍스트',
  summary: '주차별 통합 요약',
};

export const METHOD_LABELS: Record<ExportMethod, string> = {
  copy: '텍스트 복사',
  txt: 'TXT 파일',
  ai_prompt: 'AI 프롬프트',
};

export const ACTION_LABELS: Record<ExportMethod, string> = {
  copy: '텍스트 복사',
  txt: 'TXT 파일 다운로드',
  ai_prompt: 'AI 프롬프트 복사',
};

export const PURPOSE_LABELS: Record<LearningPurpose, string> = {
  review: '수업 복습',
  exam: '시험 대비',
  quiz: '예상 문제',
  custom: '직접 입력',
};

export const PURPOSE_TEMPLATES: Record<Exclude<LearningPurpose, 'custom'>, string> = {
  review: '제공된 수업 내용을 이해하기 쉽게 설명하고 주요 개념 간의 관계를 정리해 줘.',
  exam: '시험 대비 핵심 개념과 중요 내용을 체계적으로 정리해 줘.',
  quiz: '제공된 자료를 바탕으로 객관식·주관식 예상 문제를 만들고 정답 및 해설을 제공해 줘.',
};

const AI_GUARD_LINES = [
  '제공된 수업 자료를 우선적으로 참고하고, 추가 설명은 수업 자료의 내용과 구분해 줘.',
  '판독이 어렵거나 자료가 부족한 부분은 임의로 사실처럼 만들지 말고 알려 줘.',
];

export const UNKNOWN_CAPTURED_AT = '촬영 일시 미확인';

/** 촬영 순(일시 미확인은 뒤, 등록 순 유지)으로 정렬 */
export function sortPhotosForText(photos: WeekPhoto[]): WeekPhoto[] {
  return photos
    .map((p, index) => ({ p, index }))
    .sort((a, b) => {
      const ta = a.p.capturedAt ? Date.parse(a.p.capturedAt) : null;
      const tb = b.p.capturedAt ? Date.parse(b.p.capturedAt) : null;
      if (ta !== null && tb !== null && ta !== tb) return ta - tb;
      if (ta === null && tb !== null) return 1;
      if (ta !== null && tb === null) return -1;
      const ua = a.p.uploadedAt ? Date.parse(a.p.uploadedAt) : 0;
      const ub = b.p.uploadedAt ? Date.parse(b.p.uploadedAt) : 0;
      return ua - ub || a.index - b.index;
    })
    .map(({ p }) => p);
}

/** '2026.09.14 10:12, 10:35, 11:20' — 같은 날짜는 시각만 표시 */
export function formatCaptureTimes(photos: WeekPhoto[], timeZone = DEFAULT_TIMEZONE): string {
  let lastDate: string | null = null;
  const parts: string[] = [];
  let unknown = 0;
  for (const p of sortPhotosForText(photos)) {
    if (!p.capturedAt) {
      unknown++;
      continue;
    }
    const d = new Date(p.capturedAt);
    const date = toLocalDateString(d, timeZone);
    const time = toLocalTimeString(d, timeZone);
    parts.push(date === lastDate ? time : `${formatDotDate(date)} ${time}`);
    lastDate = date;
  }
  if (unknown > 0) parts.push(parts.length ? `${UNKNOWN_CAPTURED_AT} ${unknown}장` : UNKNOWN_CAPTURED_AT);
  return parts.join(', ');
}

function formatPhotoStamp(photo: WeekPhoto, timeZone: string): string {
  if (!photo.capturedAt) return UNKNOWN_CAPTURED_AT;
  const d = new Date(photo.capturedAt);
  return `${formatDotDate(toLocalDateString(d, timeZone))} ${toLocalTimeString(d, timeZone)}`;
}

export function buildMetadataBlock(
  week: WeekDetail,
  timeZone = DEFAULT_TIMEZONE,
  materialType?: MaterialType,
): string {
  const lines = [
    '[수업 정보]',
    `과목명: ${week.courseName}`,
    `주차: ${week.weekNumber}주차`,
    `수업 기간: ${formatDotDate(week.weekStartDate)} ~ ${formatDotDate(week.weekEndDate)}`,
    `촬영 일시: ${formatCaptureTimes(week.photos, timeZone) || '-'}`,
    `사진 수: ${week.photoCount}장`,
  ];
  if (materialType) lines.push(`자료 유형: ${MATERIAL_LABELS[materialType]}`);
  return lines.join('\n');
}

export interface FullTextBlock {
  /** 1부터 시작하는 판서 번호(정렬 후 순서) */
  index: number;
  label: string; // '판서 01'
  stamp: string; // '2026.09.14 10:12' | '촬영 일시 미확인'
  photo: WeekPhoto;
}

/** 전체 텍스트 탭과 내보내기가 공유하는 사진별 블록 (원본 확인 링크용 photo 포함) */
export function buildFullTextBlocks(week: WeekDetail, timeZone = DEFAULT_TIMEZONE): FullTextBlock[] {
  return sortPhotosForText(week.photos).map((photo, i) => ({
    index: i + 1,
    label: `판서 ${String(i + 1).padStart(2, '0')}`,
    stamp: formatPhotoStamp(photo, timeZone),
    photo,
  }));
}

/** 분석 완료 사진만 본문에 포함합니다. 누락 수는 별도 안내합니다. */
export function buildFullTextBody(week: WeekDetail, timeZone = DEFAULT_TIMEZONE): string {
  const blocks = buildFullTextBlocks(week, timeZone).filter(
    (b) => b.photo.analysisStatus === 'completed',
  );
  return blocks
    .map((b) => {
      const lines = [`[${b.label} | ${b.stamp}]`, b.photo.rawText?.trim() || '(인식된 텍스트 없음)'];
      if (b.photo.imageDescription?.trim()) {
        lines.push(`[이미지 내용 설명]\n${b.photo.imageDescription.trim()}`);
      }
      return lines.join('\n');
    })
    .join('\n\n');
}

export function countMissingAnalysis(week: WeekDetail): number {
  return week.photos.filter((p) => p.analysisStatus !== 'completed').length;
}

// ---------- 내보내기 가능 여부 (§4.6) ----------

export type MaterialUnavailableReason =
  | 'no_photos'
  | 'analyzing' // 완료된 사진이 하나도 없고 분석 중
  | 'analysis_failed' // 완료된 사진이 없고 실패만 있음
  | 'summary_required'
  | 'summary_generating'
  | 'summary_failed';

export type MaterialAvailability =
  | {
      available: true;
      /** 분석 미완료로 본문에서 빠진 사진 수 (부분 결과) */
      missingCount: number;
      /** 요약이 최신 자료를 반영하지 않음 → 갱신 유도 */
      stale: boolean;
    }
  | { available: false; reason: MaterialUnavailableReason };

export function getMaterialAvailability(week: WeekDetail, materialType: MaterialType): MaterialAvailability {
  if (week.photos.length === 0) return { available: false, reason: 'no_photos' };

  if (materialType === 'full_text') {
    const completed = week.photos.filter((p) => p.analysisStatus === 'completed').length;
    if (completed === 0) {
      const inProgress = week.photos.some(
        (p) => p.analysisStatus === 'pending' || p.analysisStatus === 'processing',
      );
      return { available: false, reason: inProgress ? 'analyzing' : 'analysis_failed' };
    }
    return { available: true, missingCount: week.photos.length - completed, stale: false };
  }

  const { status, text } = week.summary;
  if (status === 'generating') return { available: false, reason: 'summary_generating' };
  if (status === 'failed' && !text) return { available: false, reason: 'summary_failed' };
  if (!text || status === 'not_generated') return { available: false, reason: 'summary_required' };
  const stale = status === 'stale' || (week.summary.basedOnVersion ?? -1) !== week.contentVersion;
  return { available: true, missingCount: 0, stale };
}

export const UNAVAILABLE_MESSAGES: Record<MaterialUnavailableReason, string> = {
  no_photos: '이 주차에는 아직 사진이 없어요.',
  analyzing: '분석 중이에요. 잠시 후 다시 시도해 주세요.',
  analysis_failed: '텍스트 분석에 실패한 사진이 있어요. 사진에서 다시 시도해 주세요.',
  summary_required: '요약 생성이 필요해요.',
  summary_generating: '요약을 만들고 있어요.',
  summary_failed: '요약을 만들지 못했어요. 다시 시도해 주세요.',
};

export const STALE_SUMMARY_MESSAGE = '새 자료가 추가됐어요. 요약을 갱신해 주세요.';

export function partialNotice(missingCount: number): string {
  return `※ 분석이 끝나지 않은 사진 ${missingCount}장은 포함되지 않았어요.`;
}

// ---------- 최종 문자열 ----------

function resolveInstruction(purpose: LearningPurpose, customInstruction?: string): string {
  if (purpose === 'custom') {
    const custom = customInstruction?.trim();
    return custom || PURPOSE_TEMPLATES.review;
  }
  return PURPOSE_TEMPLATES[purpose];
}

/**
 * 내보낼 문자열. 자료를 쓸 수 없으면 null.
 * - copy/txt: 자료만 (AI 지시문 없음), 수업 정보는 옵션
 * - ai_prompt: 수업 정보 필수 + 자료 + 학습 요청
 */
export function buildExportText(week: WeekDetail, options: ExportOptions, timeZone = DEFAULT_TIMEZONE): string | null {
  const availability = getMaterialAvailability(week, options.materialType);
  if (!availability.available) return null;

  const material =
    options.materialType === 'full_text'
      ? buildFullTextBody(week, timeZone)
      : (week.summary.text ?? '').trim();
  const notice = availability.missingCount > 0 ? `\n\n${partialNotice(availability.missingCount)}` : '';

  if (options.method === 'ai_prompt') {
    const purpose = options.purpose ?? 'review';
    return [
      buildMetadataBlock(week, timeZone, options.materialType),
      `[수업 자료]\n${material}${notice}`,
      ['[학습 요청]', resolveInstruction(purpose, options.customInstruction), ...AI_GUARD_LINES].join('\n'),
    ].join('\n\n');
  }

  const header = options.materialType === 'full_text' ? '[주차별 전체 추출 텍스트]' : '[주차별 통합 요약]';
  const body = `${header}\n${material}${notice}`;
  return options.includeMetadata ? `${buildMetadataBlock(week, timeZone)}\n\n${body}` : body;
}

/** 예: 디자인연구_03주차_통합요약.txt */
export function buildExportFileName(week: WeekDetail, materialType: MaterialType): string {
  const kind = materialType === 'summary' ? '통합요약' : '전체텍스트';
  const weekPart = `${String(week.weekNumber).padStart(2, '0')}주차`;
  return `${sanitizeFileName(`${week.courseName}_${weekPart}_${kind}`)}.txt`;
}
