import type { ExportMethod, MaterialType, Photo, Purpose, WeekDetail } from './types';

// Learning material export (spec §9). Built only from templates, without extra AI calls.
// The preview, clipboard and TXT file all use the same string.

export interface ExportOptions { material: MaterialType; method: ExportMethod; metadata: boolean; purpose: Purpose; custom: string }

const requests: Record<Exclude<Purpose, 'custom'>, string> = {
  review: '제공된 수업 내용을 이해하기 쉽게 설명하고 주요 개념 간의 관계를 정리해 줘.',
  exam: '시험 대비 핵심 개념과 중요 내용을 체계적으로 정리해 줘.',
  quiz: '제공된 자료를 바탕으로 객관식·주관식 예상 문제를 만들고 정답 및 해설을 제공해 줘.',
};
const guardLines = [
  '제공된 수업 자료를 우선적으로 참고하고, 추가 설명은 수업 자료의 내용과 구분해 줘.',
  '판독이 어렵거나 자료가 부족한 부분은 임의로 사실처럼 만들지 말고 알려 줘.',
];
export const UNKNOWN_TIME = '촬영 일시 미확인';
export const STALE_SUMMARY = '새 자료가 추가됐어요. 요약을 갱신해 주세요.';

function zoned(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(iso));
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return { date: `${p.year}.${p.month}.${p.day}`, time: `${p.hour}:${p.minute}` };
}
const dotDate = (isoDate: string) => isoDate.replaceAll('-', '.');

/** Capture order; photos without a capture time go last in upload order. */
export function sortByCapture(photos: Photo[]): Photo[] {
  return photos.map((p, i) => ({ p, i })).sort((a, b) => {
    const ta = a.p.capturedAt ? Date.parse(a.p.capturedAt) : null;
    const tb = b.p.capturedAt ? Date.parse(b.p.capturedAt) : null;
    if (ta !== null && tb !== null && ta !== tb) return ta - tb;
    if (ta === null && tb !== null) return 1;
    if (ta !== null && tb === null) return -1;
    return Date.parse(a.p.uploadedAt) - Date.parse(b.p.uploadedAt) || a.i - b.i;
  }).map(x => x.p);
}

/** '2026.09.14 10:12' or '촬영 일시 미확인' */
export function photoStamp(photo: Pick<Photo, 'capturedAt'>, timeZone = 'Asia/Seoul') {
  if (!photo.capturedAt || Number.isNaN(Date.parse(photo.capturedAt))) return UNKNOWN_TIME;
  const { date, time } = zoned(photo.capturedAt, timeZone);
  return `${date} ${time}`;
}

/** '2026.09.14 10:12, 10:35, 11:20' — the date is shown once per day. */
export function captureTimes(photos: Photo[], timeZone = 'Asia/Seoul') {
  const parts: string[] = []; let lastDate = ''; let unknown = 0;
  for (const p of sortByCapture(photos)) {
    if (!p.capturedAt) { unknown++; continue; }
    const { date, time } = zoned(p.capturedAt, timeZone);
    parts.push(date === lastDate ? time : `${date} ${time}`); lastDate = date;
  }
  if (unknown) parts.push(parts.length ? `${UNKNOWN_TIME} ${unknown}장` : UNKNOWN_TIME);
  return parts.join(', ') || '-';
}

export type Readiness =
  | { ready: true; missing: number; stale: boolean }
  | { ready: false; reason: string };

/**
 * Whether the material can be exported now (spec §4.6).
 * Full text: at least one analyzed photo; unanalyzed photos are left out and counted.
 * Summary: a saved summary is required; a stale one can be exported but is flagged.
 */
export function exportReadiness(week: WeekDetail, material: MaterialType): Readiness {
  if (!week.photos.length) return { ready: false, reason: '이 주차에는 아직 사진이 없어요.' };
  if (material === 'full_text') {
    const done = week.photos.filter(p => p.analysisStatus === 'completed').length;
    if (!done) {
      const running = week.photos.some(p => p.analysisStatus === 'processing');
      return { ready: false, reason: running ? '분석 중이에요. 잠시 후 다시 시도해 주세요.' : '분석된 텍스트가 없어요. 사진에서 분석을 다시 시도하거나 텍스트를 입력해 주세요.' };
    }
    return { ready: true, missing: week.photos.length - done, stale: false };
  }
  if (!week.summary.text) return { ready: false, reason: '아직 주차 요약본이 없어요. 원본 텍스트를 내보내거나, 주차 화면의 \'주차 요약본\' 탭에서 요약본을 먼저 만들어 주세요.' };
  return { ready: true, missing: 0, stale: week.summary.status !== 'completed' };
}

export function missingNotice(missing: number) {
  return `※ 분석이 끝나지 않은 사진 ${missing}장은 포함되지 않았어요.`;
}

function metadataBlock(week: WeekDetail, timeZone: string) {
  return [
    '[수업 정보]',
    `과목명: ${week.courseName}`,
    `주차: ${week.weekNumber}주차`,
    `수업 기간: ${dotDate(week.weekStartDate)} ~ ${dotDate(week.weekEndDate)}`,
    `촬영 일시: ${captureTimes(week.photos, timeZone)}`,
    `사진 수: ${week.photoCount}장`,
  ].join('\n');
}

function fullTextBody(week: WeekDetail, timeZone: string) {
  return sortByCapture(week.photos)
    .map((p, i) => ({ p, label: `판서 ${String(i + 1).padStart(2, '0')}` }))
    .filter(({ p }) => p.analysisStatus === 'completed')
    .map(({ p, label }) => {
      const lines = [`[${label} | ${photoStamp(p, timeZone)}]`, p.rawText?.trim() || '(인식된 텍스트 없음)'];
      if (p.imageDescription?.trim()) lines.push(`[이미지 내용 설명]\n${p.imageDescription.trim()}`);
      return lines.join('\n');
    })
    .join('\n\n');
}

export function formatExport(week: WeekDetail, options: ExportOptions, timeZone = 'Asia/Seoul'): string {
  const readiness = exportReadiness(week, options.material);
  const missing = readiness.ready && readiness.missing ? `\n\n${missingNotice(readiness.missing)}` : '';
  const material = (options.material === 'summary' ? (week.summary.text || '').trim() : fullTextBody(week, timeZone)) + missing;
  if (options.method === 'ai_prompt') {
    const instruction = options.purpose === 'custom' ? options.custom.trim() || requests.review : requests[options.purpose];
    const kind = options.material === 'summary' ? '주차별 통합 요약' : '주차별 전체 추출 텍스트';
    return [
      `${metadataBlock(week, timeZone)}\n자료 유형: ${kind}`,
      `[수업 자료]\n${material}`,
      ['[학습 요청]', instruction, ...guardLines].join('\n'),
    ].join('\n\n');
  }
  const header = options.material === 'summary' ? '[주차별 통합 요약]' : '[주차별 전체 추출 텍스트]';
  const body = `${header}\n${material}`;
  return options.metadata ? `${metadataBlock(week, timeZone)}\n\n${body}` : body;
}

/** Remove characters that are not allowed in file names, and whitespace. */
export function sanitizeFileName(name: string) {
  // eslint-disable-next-line no-control-regex
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, '').replace(/^\.+/, '').slice(0, 120) || 'export';
}

/** e.g. 디자인연구_03주차_통합요약.txt */
export function exportFileName(week: Pick<WeekDetail, 'courseName' | 'weekNumber'>, material: MaterialType) {
  const kind = material === 'summary' ? '통합요약' : '전체텍스트';
  return `${sanitizeFileName(`${week.courseName}_${String(week.weekNumber).padStart(2, '0')}주차_${kind}`)}.txt`;
}

/**
 * Copy to the clipboard. The Clipboard API needs a secure context, so phones on a LAN address
 * fall back to execCommand. On failure the caller should let the user select the preview text.
 */
export async function copyText(text: string) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return; }
  } catch { /* fall through to the legacy path */ }
  let copied = false;
  try {
    const area = document.createElement('textarea');
    area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.appendChild(area); area.select();
    copied = document.execCommand('copy');
    document.body.removeChild(area);
  } catch { copied = false; }
  if (!copied) throw new Error('복사하지 못했어요. 미리보기에서 내용을 직접 선택해 복사해 주세요.');
}

export function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
