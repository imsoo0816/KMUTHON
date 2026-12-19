import { isApiError } from './api';
import type { CurrentClass } from './types';

// Capture flow rules (spec §4.3, §6.3) kept out of the screen so they can be unit tested.

export type UploadFailure =
  /** The class at the capture time is unknown or ambiguous: ask for course/week, then retry the same shot. */
  | 'select'
  /** The class changed (schedule boundary) since the screen loaded: let the server classify the shot. */
  | 'reclassify'
  /** The file itself was rejected: retrying the same file cannot succeed. */
  | 'discard'
  /** Network or server error: retry the same shot with the same clientRequestId. */
  | 'retry';

export function uploadFailure(error: unknown): UploadFailure {
  if (isApiError(error, 'NEEDS_MANUAL_SELECTION', 'INVALID_WEEK')) return 'select';
  if (isApiError(error, 'CLASSIFICATION_CONFLICT')) return 'reclassify';
  if (isApiError(error, 'UNSUPPORTED_IMAGE', 'UPLOAD_TOO_LARGE', 'INVALID_REQUEST')) return 'discard';
  return 'retry';
}

function zonedMinutes(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at);
  const p = Object.fromEntries(parts.map(x => [x.type, Number(x.value)]));
  return { minutes: p.hour * 60 + p.minute, seconds: p.second };
}

/**
 * Milliseconds until the matched class ends, so the header and the save target are refreshed at the boundary
 * instead of up to one polling interval later. Null when no class is matched.
 */
export function msUntilClassEnd(current: CurrentClass | undefined, timeZone: string, at = new Date()): number | null {
  if (current?.status !== 'matched') return null;
  const [h, m] = current.schedule.endTime.split(':').map(Number);
  const now = zonedMinutes(at, timeZone);
  const diff = (h * 60 + m - now.minutes) * 60000 - now.seconds * 1000 - at.getMilliseconds();
  return diff > 0 ? diff : null;
}

/** Local calendar date in the semester time zone, used to end a manual selection when the day changes. */
export function localDate(at: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

export const NEEDS_SELECTION_MESSAGE = '지금은 시간표의 수업이 아니에요. 저장할 과목과 주차를 선택하면 방금 사진을 저장할게요.';
export const DISCARD_MESSAGE = '이 사진은 저장할 수 없어요. 다시 촬영해 주세요.';
