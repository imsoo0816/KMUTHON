import { env } from '../config/env';
import { httpApi } from './http';
import { mockApi } from '../mocks/mockApi';
import type { ApiService } from './types';

/** VITE_USE_MOCK=true이면 백엔드 없이 메모리 mock을 사용합니다. */
export const api: ApiService = env.useMock ? mockApi : httpApi;

export { ApiError, isApiError } from './client';
export type { ApiService } from './types';
