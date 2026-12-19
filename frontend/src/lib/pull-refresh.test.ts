import { describe, expect, it } from 'vitest';
import { isAtScrollEnd, PULL_REFRESH_THRESHOLD, upwardPullDistance } from './pull-refresh';

describe('아카이브 위로 밀어 새로고침', () => {
  it('목록 끝과 짧은 목록에서만 시작할 수 있다', () => {
    expect(isAtScrollEnd(400, 800, 400)).toBe(true);
    expect(isAtScrollEnd(398.5, 800, 400)).toBe(true);
    expect(isAtScrollEnd(100, 800, 400)).toBe(false);
    expect(isAtScrollEnd(0, 300, 400)).toBe(true);
  });
  it('충분히 위로 민 세로 제스처만 임계값을 넘는다', () => {
    expect(upwardPullDistance(50, 200, 55, 120)).toBeGreaterThanOrEqual(PULL_REFRESH_THRESHOLD);
    expect(upwardPullDistance(50, 200, 150, 160)).toBe(0);
    expect(upwardPullDistance(50, 200, 50, 300)).toBe(0);
    expect(upwardPullDistance(50, 200, 50, 160)).toBeLessThan(PULL_REFRESH_THRESHOLD);
  });
});
