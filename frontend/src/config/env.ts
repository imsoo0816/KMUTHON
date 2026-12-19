/** 환경 변수는 이 파일에서만 읽습니다. 비밀키는 프론트엔드 환경 변수에 두지 않습니다. */
const raw = import.meta.env;

function parseFixedNow(value: string | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

export const env = {
  apiBaseUrl: (raw.VITE_API_BASE_URL ?? '').replace(/\/+$/, ''),
  useMock: raw.VITE_USE_MOCK === 'true',
  fixedNowMs: parseFixedNow(raw.VITE_FIXED_NOW),
} as const;
