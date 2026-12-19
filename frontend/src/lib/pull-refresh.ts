export const PULL_REFRESH_THRESHOLD = 72;

export function isAtScrollEnd(scrollTop: number, scrollHeight: number, clientHeight: number) {
  return scrollTop + clientHeight >= scrollHeight - 2;
}

/** Upward, predominantly vertical movement. Positive values mean pulling up. */
export function upwardPullDistance(startX: number, startY: number, x: number, y: number) {
  const upward = startY - y;
  return upward > 0 && upward > Math.abs(x - startX) * 1.5 ? upward : 0;
}
