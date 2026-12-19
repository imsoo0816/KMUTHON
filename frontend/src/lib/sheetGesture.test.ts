import { describe, expect, it } from 'vitest';
import { clampSheetHeight, sheetShouldExpand } from './sheetGesture';

describe('export sheet drag', () => {
  it('follows movement while remaining within the safe measured bounds', () => {
    expect(clampSheetHeight(730, 600, 750)).toBe(730);
    expect(clampSheetHeight(900, 600, 750)).toBe(750);
    expect(clampSheetHeight(200, 600, 750)).toBe(600);
  });
  it('snaps by position or the direction of a fast flick', () => {
    expect(sheetShouldExpand(700, 600, 750, 0)).toBe(true);
    expect(sheetShouldExpand(620, 600, 750, 0)).toBe(false);
    expect(sheetShouldExpand(620, 600, 750, .5)).toBe(true);
    expect(sheetShouldExpand(700, 600, 750, -.5)).toBe(false);
  });
});
