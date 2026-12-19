const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
export class ApiError extends Error {
  constructor(message: string, public code: string, public status: number) { super(message); }
}
export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  let response: Response;
  try { response = await fetch(base + '/api' + path, { ...options, headers }); }
  catch { throw new ApiError('서버에 연결할 수 없어요. 연결 상태를 확인해 주세요.', 'NETWORK', 0); }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.error?.message || '요청을 처리하지 못했어요.', data?.error?.code || 'UNKNOWN', response.status);
  return data as T;
}
export const get = <T>(path: string) => request<T>(path);
export const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const patch = <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
export const remove = (path: string) => request<void>(path, { method: 'DELETE' });
export const upload = <T>(form: FormData) => request<T>('/photos', { method: 'POST', body: form });
export const imageUrl = (path: string) => base + path;
export const errorMessage = (e: unknown) => e instanceof Error ? e.message : '문제가 발생했어요. 다시 시도해 주세요.';
