// Read the original capture time (DateTimeOriginal) from JPEG EXIF (spec §6.4).
// - Only JPEG is supported. Other formats and missing/invalid metadata return null,
//   and the user picks the week manually.
// - The file's modification time (EXIF DateTime, File.lastModified) is never used as the capture time.
// - Without OffsetTimeOriginal the value is interpreted in the semester time zone.

const TAG_EXIF_IFD = 0x8769;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_OFFSET_TIME_ORIGINAL = 0x9011;
const TYPE_ASCII = 2;
const TYPE_LONG = 4;
const SCAN_BYTES = 256 * 1024;

/** Offset of a time zone at a given instant, in minutes (e.g. Asia/Seoul → 540). */
function offsetMinutes(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(instant));
  const p = Object.fromEntries(parts.map(x => [x.type, Number(x.value)]));
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(instant / 1000) * 1000) / 60000);
}

/** Wall-clock time in a time zone → ISO string (UTC). */
export function zonedToIso(y: number, mo: number, d: number, h: number, mi: number, s: number, timeZone: string): string {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let result = guess - offsetMinutes(guess, timeZone) * 60000;
  const corrected = guess - offsetMinutes(result, timeZone) * 60000; // DST boundary correction
  if (corrected !== result) result = corrected;
  return new Date(result).toISOString();
}

/** 'YYYY:MM:DD HH:mm:ss' (+ optional '+09:00') → ISO string, or null when invalid. */
export function parseExifDateTime(value: string, offset: string | null, timeZone = 'Asia/Seoul'): string | null {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  if (y < 1990 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  // Reject impossible dates such as 02-31.
  if (new Date(Date.UTC(y, mo - 1, d)).getUTCDate() !== d) return null;
  if (offset && /^[+-]\d{2}:\d{2}$/.test(offset)) {
    const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${offset}`);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return zonedToIso(y, mo, d, h, mi, s, timeZone);
}

interface Entry { tag: number; type: number; count: number; at: number }

export function captureDateFromJpeg(buffer: ArrayBuffer, timeZone = 'Asia/Seoul'): string | null {
  const view = new DataView(buffer);
  const inRange = (pos: number, len: number) => pos >= 0 && pos + len <= view.byteLength;
  if (!inRange(0, 2) || view.getUint16(0) !== 0xffd8) return null;
  let pos = 2;
  while (inRange(pos, 4)) {
    if (view.getUint8(pos) !== 0xff) return null;
    const marker = view.getUint8(pos + 1);
    const size = view.getUint16(pos + 2);
    if (marker === 0xda || marker === 0xd9 || size < 2) return null;
    if (marker === 0xe1 && inRange(pos + 4, 6) && view.getUint32(pos + 4) === 0x45786966 && view.getUint16(pos + 8) === 0) {
      const base = pos + 10;
      if (!inRange(base, 8)) return null;
      const order = view.getUint16(base);
      if (order !== 0x4949 && order !== 0x4d4d) return null;
      const little = order === 0x4949;
      if (view.getUint16(base + 2, little) !== 42) return null;
      const ifd = (offset: number): Entry[] => {
        const start = base + offset;
        if (!inRange(start, 2)) return [];
        const count = view.getUint16(start, little);
        if (count > 1000) return [];
        const list: Entry[] = [];
        for (let i = 0; i < count; i++) {
          const at = start + 2 + i * 12;
          if (!inRange(at, 12)) break;
          list.push({ tag: view.getUint16(at, little), type: view.getUint16(at + 2, little), count: view.getUint32(at + 4, little), at: at + 8 });
        }
        return list;
      };
      const ascii = (e: Entry | undefined): string | null => {
        if (!e || e.type !== TYPE_ASCII) return null;
        const start = e.count <= 4 ? e.at : base + view.getUint32(e.at, little);
        if (!inRange(start, e.count)) return null;
        let out = '';
        for (let i = 0; i < e.count; i++) {
          const c = view.getUint8(start + i);
          if (c === 0) break;
          out += String.fromCharCode(c);
        }
        return out.trim() || null;
      };
      const pointer = ifd(view.getUint32(base + 4, little)).find(e => e.tag === TAG_EXIF_IFD && e.type === TYPE_LONG);
      if (!pointer) return null;
      const exif = ifd(view.getUint32(pointer.at, little));
      const value = ascii(exif.find(e => e.tag === TAG_DATETIME_ORIGINAL));
      return value ? parseExifDateTime(value, ascii(exif.find(e => e.tag === TAG_OFFSET_TIME_ORIGINAL)), timeZone) : null;
    }
    pos += 2 + size;
  }
  return null;
}

/** Capture time of an image file as an ISO string, or null when it cannot be determined. */
export async function captureDate(file: Blob, timeZone = 'Asia/Seoul'): Promise<string | null> {
  if (file.type !== 'image/jpeg') return null;
  try {
    return captureDateFromJpeg(await file.slice(0, SCAN_BYTES).arrayBuffer(), timeZone);
  } catch {
    return null; // malformed or truncated EXIF
  }
}
