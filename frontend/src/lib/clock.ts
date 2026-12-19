import { env } from '../config/env';

const appStartedAt = Date.now();

/**
 * 앱 전체에서 사용하는 현재 시각.
 * VITE_FIXED_NOW가 있으면 그 시각에서 시작해 실제 경과 시간만큼 흐릅니다(시연용).
 */
export function now(): Date {
  if (env.fixedNowMs === null) return new Date();
  return new Date(env.fixedNowMs + (Date.now() - appStartedAt));
}
