/** Keep the sheet within its measured collapsed and safe-area limits. */
export function clampSheetHeight(height: number, min: number, max: number) {
  return Math.max(min, Math.min(max, height));
}

/** A fast flick wins; otherwise snap to the nearest endpoint. */
export function sheetShouldExpand(height: number, min: number, max: number, velocity: number) {
  return Math.abs(velocity) > .4 ? velocity > 0 : height > (min + max) / 2;
}
