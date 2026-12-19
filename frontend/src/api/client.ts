/** fetch 래퍼. 모든 HTTP 오류를 §8.5 형식의 ApiError로 변환합니다. */
import { env } from '../config/env';
import type { ApiErrorBody, ApiErrorCode } from '../types/api';

export class ApiError extends Error {
  readonly code: ApiErrorCode | string;
  readonly status: number;
  /** 서버가 보낸 사용자용 메시지 (없을 수 있음) */
  readonly serverMessage: string | null;

  constructor(code: ApiErrorCode | string, status: number, serverMessage: string | null) {
    super(serverMessage ?? code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

export function isApiError(error: unknown, code?: ApiErrorCode): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

const STATUS_FALLBACK_CODES: Record<number, ApiErrorCode> = {
  401: 'UNAUTHORIZED',
  403: 'UNAUTHORIZED',
  404: 'NOT_FOUND',
};

function isErrorBody(body: unknown): body is ApiErrorBody {
  return (
    typeof body === 'object' && body !== null && 'error' in body &&
    typeof (body as ApiErrorBody).error?.code === 'string'
  );
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  query?: Record<string, string | number | undefined | null>;
  /** 객체는 JSON으로, FormData는 multipart로 전송 */
  body?: unknown;
  signal?: AbortSignal;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = new URL(`${env.apiBaseUrl}${path}`, window.location.origin);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body; // Content-Type은 브라우저가 boundary와 함께 설정
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: options.signal,
      credentials: 'include', // 인증 방식 확정 전: 쿠키 세션 가정
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new ApiError('NETWORK_ERROR', 0, null);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
  }

  if (!response.ok) {
    if (isErrorBody(parsed)) {
      throw new ApiError(parsed.error.code, response.status, parsed.error.message ?? null);
    }
    throw new ApiError(STATUS_FALLBACK_CODES[response.status] ?? 'UNKNOWN_ERROR', response.status, null);
  }

  if (text && parsed === undefined) throw new ApiError('UNKNOWN_ERROR', response.status, null);
  return parsed as T;
}
