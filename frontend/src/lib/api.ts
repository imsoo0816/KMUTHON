const base = __API_SAME_ORIGIN__ ? '' : (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message: string, public code: string, public status: number) { super(message); }
}

/** Fallback messages when the server sends no message (backend error codes, spec §8.5). */
const fallbackMessages: Record<string, string> = {
  NETWORK: '서버에 연결할 수 없어요. 연결 상태를 확인해 주세요.',
  NEEDS_MANUAL_SELECTION: '저장할 과목과 주차를 선택해 주세요.',
  CLASSIFICATION_CONFLICT: '수업 시간이 바뀌었어요. 저장할 수업을 확인해 주세요.',
  INVALID_WEEK: '주차를 다시 선택해 주세요.',
  INVALID_SCHEDULE: '요일과 수업 시간을 확인해 주세요.',
  UNSUPPORTED_IMAGE: '10MB 이하의 JPEG, PNG, WebP 이미지를 선택해 주세요.',
  UPLOAD_TOO_LARGE: '사진 용량이 너무 커요.',
  ANALYSIS_UNAVAILABLE: '텍스트 분석 서비스가 아직 설정되지 않았어요. 텍스트를 직접 입력할 수 있어요.',
  ANALYSIS_IN_PROGRESS: '이미 분석 중이에요.',
  SUMMARY_UNAVAILABLE: 'AI 요약 서비스가 아직 설정되지 않았어요.',
  SUMMARY_NOT_READY: '모든 사진의 분석이 끝난 뒤 요약할 수 있어요.',
  SUMMARY_FAILED: '요약을 만들지 못했어요. 다시 시도해 주세요.',
  SUMMARY_STALE: '요약하는 동안 자료가 바뀌었어요. 다시 요약해 주세요.',
  COURSE_HAS_PHOTOS: '사진이 있는 과목은 삭제할 수 없어요.',
  SEMESTER_HAS_PHOTOS: '사진이 있는 학기의 날짜와 시간대는 바꿀 수 없어요.',
  NOT_FOUND: '자료를 찾을 수 없어요.',
};

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  let response: Response;
  try { response = await fetch(base + '/api' + path, { ...options, headers }); }
  catch { throw new ApiError(fallbackMessages.NETWORK, 'NETWORK', 0); }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const code = data?.error?.code || (response.status === 404 ? 'NOT_FOUND' : 'UNKNOWN');
    throw new ApiError(data?.error?.message || fallbackMessages[code] || '요청을 처리하지 못했어요.', code, response.status);
  }
  return data as T;
}
export const get = <T>(path: string) => request<T>(path);
export const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const patch = <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
export const remove = (path: string) => request<void>(path, { method: 'DELETE' });
export const upload = <T>(form: FormData) => request<T>('/photos', { method: 'POST', body: form });
export const imageUrl = (path: string) => base + path;
export const errorMessage = (e: unknown) => e instanceof Error ? e.message : '문제가 발생했어요. 다시 시도해 주세요.';
export const isApiError = (e: unknown, ...codes: string[]): e is ApiError =>
  e instanceof ApiError && (codes.length === 0 || codes.includes(e.code));
