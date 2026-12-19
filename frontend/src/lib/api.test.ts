import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, get, isApiError, remove } from './api';

const reply = (status: number, body?: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })));

afterEach(() => vi.unstubAllGlobals());

describe('API 오류 변환 (§8.5)', () => {
  it('서버 오류 코드와 메시지를 그대로 전달한다', async () => {
    reply(409, { error: { code: 'NEEDS_MANUAL_SELECTION', message: '저장할 과목과 주차를 선택해 주세요.' } });
    const e = await get('/x').catch(x => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ code: 'NEEDS_MANUAL_SELECTION', status: 409, message: '저장할 과목과 주차를 선택해 주세요.' });
    expect(isApiError(e, 'NEEDS_MANUAL_SELECTION')).toBe(true);
    expect(isApiError(e, 'NOT_FOUND')).toBe(false);
  });
  it('메시지가 없으면 코드별 기본 문구를 쓴다', async () => {
    reply(503, { error: { code: 'SUMMARY_UNAVAILABLE' } });
    await expect(get('/x')).rejects.toMatchObject({ message: 'AI 요약 서비스가 아직 설정되지 않았어요.' });
    reply(404);
    await expect(get('/x')).rejects.toMatchObject({ code: 'NOT_FOUND', message: '자료를 찾을 수 없어요.' });
  });
  it('네트워크 실패와 204 응답', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(get('/x')).rejects.toMatchObject({ code: 'NETWORK', status: 0 });
    reply(204);
    await expect(remove('/x')).resolves.toBeUndefined();
  });
});
