import type { WeekDetail } from './types';

/** Whether the weekly summary can be (re)generated now, and why not (spec §7.3: all photos analyzed). */
export function summaryAvailability(week: WeekDetail): { canGenerate: boolean; reason: string | null } {
  if (!week.photos.length) return { canGenerate: false, reason: '사진을 추가하면 요약할 수 있어요.' };
  const { pending, processing, failed } = week.analysisCounts;
  if (processing) return { canGenerate: false, reason: '분석이 끝나면 요약할 수 있어요.' };
  if (failed || pending) {
    return { canGenerate: false, reason: `분석되지 않은 사진 ${failed + pending}장이 있어요. 분석을 다시 시도하거나 텍스트를 입력해 주세요.` };
  }
  return { canGenerate: true, reason: null };
}

export const hasRunningAnalysis = (week: Pick<WeekDetail, 'photos'>) => week.photos.some(p => p.analysisStatus === 'processing');

/** Older demo records stored a banner as the first line of the summary itself. */
/** Older demo data starts each photo's text with a demo label line; hide it the same way. */
export function displayText(text: string | null): string | null {
  if (!text) return text;
  return text.replace(/^\[시연용 예시 텍스트: 사진과 내용이 다를 수 있습니다\]\r?\n/, '')
    .replace(/^\[시연용 가상 분석\] 실제 사진을 인식한 결과가 아닙니다\.\r?\n/, '');
}
export function displaySummary(text: string | null): string | null {
  if (!text) return text;
  return text.replace(/^\[시연용 예시 요약: 사진과 내용이 다를 수 있습니다\]\r?\n/, '')
    .replace(/^\[시연용 가상 요약\] 실제 AI가 생성한 요약이 아닙니다\.\r?\n(?:\r?\n)?/, '');
}
