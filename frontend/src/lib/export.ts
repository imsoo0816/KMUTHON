import type { ExportMethod, MaterialType, Purpose, WeekDetail } from './types';
import { photoTime } from './dates';
export interface ExportOptions { material: MaterialType; method: ExportMethod; metadata: boolean; purpose: Purpose; custom: string }
const requests: Record<Exclude<Purpose, 'custom'>, string> = {
  review: '제공된 수업 내용을 이해하기 쉽게 설명하고 주요 개념 간의 관계를 정리해 줘.',
  exam: '시험 대비 핵심 개념과 중요 내용을 체계적으로 정리해 줘.',
  quiz: '제공된 자료를 바탕으로 객관식·주관식 예상 문제를 만들고 정답 및 해설을 제공해 줘.',
};
export function formatExport(week: WeekDetail, options: ExportOptions): string {
  const meta = options.metadata || options.method === 'ai_prompt';
  const info = `[수업 정보]\n과목명: ${week.courseName}\n주차: ${week.weekNumber}주차\n수업 기간: ${week.weekStartDate} ~ ${week.weekEndDate}\n촬영 일시: ${week.photos.map(p => photoTime(p.capturedAt)).join(', ') || '미확인'}\n사진 수: ${week.photoCount}장`;
  const material = options.material === 'summary'
    ? `[주차별 통합 요약]\n${week.summary.text || ''}`
    : `[주차별 전체 추출 텍스트]\n${week.photos.map((p, i) => `[판서 ${String(i + 1).padStart(2, '0')} | ${photoTime(p.capturedAt)}]\n${p.rawText || '[분석 미완료]'}`).join('\n\n')}`;
  if (options.method === 'ai_prompt') {
    const instruction = options.purpose === 'custom' ? options.custom.trim() || requests.review : requests[options.purpose];
    return `${info}\n자료 유형: ${options.material === 'summary' ? '주차별 통합 요약' : '전체 추출 텍스트'}\n\n[수업 자료]\n${material}\n\n[학습 요청]\n${instruction}\n제공된 수업 자료를 우선적으로 참고하고, 추가 설명은 수업 자료의 내용과 구분해 줘.\n판독이 어렵거나 자료가 부족한 부분은 임의로 사실처럼 만들지 말고 알려 줘.`;
  }
  return [meta ? info : '', material].filter(Boolean).join('\n\n');
}
export async function copyText(text: string) {
  if (!navigator.clipboard) throw new Error('이 브라우저에서는 복사를 지원하지 않아요. 미리보기에서 내용을 선택해 주세요.');
  await navigator.clipboard.writeText(text);
}
export function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
