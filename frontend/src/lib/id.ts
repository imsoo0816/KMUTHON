/** 재시도 중복 저장 방지용 클라이언트 ID (§5 clientRequestId) */
export function createId(prefix = 'req'): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return `${prefix}_${c.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
