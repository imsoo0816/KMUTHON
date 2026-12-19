// Read the original capture date from JPEG EXIF when available. Other formats
// and missing/invalid metadata require a manual week selection.
export async function captureDate(file: File): Promise<string | null> {
  if (file.type !== 'image/jpeg') return null;
  try {
    const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (view.getUint16(0) !== 0xffd8) return null;
    let pos = 2;
    while (pos + 4 < view.byteLength) {
      const marker = view.getUint16(pos); const length = view.getUint16(pos + 2);
      if (marker === 0xffda || marker === 0xffd9 || length < 2 || pos + 2 + length > view.byteLength) break;
      if (marker === 0xffe1 && view.getUint32(pos + 4) === 0x45786966) {
        const base = pos + 10;
        const little = view.getUint16(base) === 0x4949;
        const u16 = (i: number) => view.getUint16(i, little);
        const u32 = (i: number) => view.getUint32(i, little);
        if (u16(base + 2) !== 42) return null;
        function entries(offset: number) {
          const start = base + offset; const count = u16(start);
          if (count > 1000) return [];
          return Array.from({ length: count }, (_, i) => start + 2 + 12 * i).filter(i => i + 12 <= view.byteLength);
        }
        const first = entries(u32(base + 4));
        const exif = first.find(i => u16(i) === 0x8769);
        const all = [...first, ...(exif ? entries(u32(exif + 8)) : [])];
        const date = all.find(i => u16(i) === 0x9003) || all.find(i => u16(i) === 0x0132);
        if (!date || u16(date + 2) !== 2 || u32(date + 4) < 19) return null;
        const offset = base + u32(date + 8);
        const value = Array.from({ length: 19 }, (_, i) => String.fromCharCode(view.getUint8(offset + i))).join('');
        const m = value.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
        if (!m) return null;
        // EXIF without an offset is interpreted in the device's local timezone.
        const local = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
        return Number.isNaN(local.getTime()) ? null : local.toISOString();
      }
      pos += 2 + length;
    }
  } catch { /* malformed or truncated EXIF */ }
  return null;
}
