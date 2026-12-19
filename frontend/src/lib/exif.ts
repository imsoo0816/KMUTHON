/**
 * JPEG EXIF에서 실제 촬영 일시(DateTimeOriginal)를 읽습니다 (§6.4).
 * - 외부 라이브러리 없이 JPEG만 지원합니다. HEIC/PNG 등은 null을 반환하고 사용자가 주차를 직접 지정합니다.
 * - OffsetTimeOriginal이 없으면 학기 시간대 기준으로 해석합니다(스펙 제안).
 * - 파일 수정 시각(lastModified)은 촬영 일시로 사용하지 않습니다.
 */
import { DEFAULT_TIMEZONE, zonedTimeToDate } from './datetime';

const TAG_EXIF_IFD = 0x8769;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_OFFSET_TIME_ORIGINAL = 0x9011;
const TYPE_LONG = 4;
const TYPE_ASCII = 2;
const MAX_SCAN_BYTES = 256 * 1024;

interface IfdEntry {
  tag: number;
  type: number;
  count: number;
  valueOffset: number; // 엔트리의 값 필드 위치(TIFF 시작 기준 아님, view 기준)
}

function readIfd(view: DataView, tiffStart: number, ifdOffset: number, little: boolean): IfdEntry[] {
  const base = tiffStart + ifdOffset;
  if (base + 2 > view.byteLength) return [];
  const count = view.getUint16(base, little);
  const entries: IfdEntry[] = [];
  for (let i = 0; i < count; i++) {
    const at = base + 2 + i * 12;
    if (at + 12 > view.byteLength) break;
    entries.push({
      tag: view.getUint16(at, little),
      type: view.getUint16(at + 2, little),
      count: view.getUint32(at + 4, little),
      valueOffset: at + 8,
    });
  }
  return entries;
}

function readAscii(view: DataView, tiffStart: number, entry: IfdEntry, little: boolean): string | null {
  if (entry.type !== TYPE_ASCII) return null;
  const start = entry.count <= 4 ? entry.valueOffset : tiffStart + view.getUint32(entry.valueOffset, little);
  if (start + entry.count > view.byteLength) return null;
  let out = '';
  for (let i = 0; i < entry.count; i++) {
    const c = view.getUint8(start + i);
    if (c === 0) break;
    out += String.fromCharCode(c);
  }
  return out.trim() || null;
}

/** 'YYYY:MM:DD HH:mm:ss' (+ '+09:00') → Date */
export function parseExifDateTime(
  value: string,
  offset: string | null,
  fallbackTimeZone: string = DEFAULT_TIMEZONE,
): Date | null {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  if (y < 1990 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  if (offset && /^[+-]\d{2}:\d{2}$/.test(offset)) {
    const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${offset}`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return zonedTimeToDate(y, mo, d, h, mi, s, fallbackTimeZone);
}

/** ArrayBuffer(JPEG)에서 촬영 일시 추출. 없거나 해석 불가하면 null */
export function extractCapturedAtFromJpeg(buffer: ArrayBuffer, fallbackTimeZone?: string): Date | null {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null; // JPEG SOI
  let pos = 2;
  while (pos + 4 <= view.byteLength) {
    if (view.getUint8(pos) !== 0xff) return null;
    const marker = view.getUint8(pos + 1);
    if (marker === 0xda || marker === 0xd9) return null; // 이미지 데이터 시작/끝
    const size = view.getUint16(pos + 2);
    if (marker === 0xe1 && pos + 10 <= view.byteLength) {
      // 'Exif\0\0'
      const isExif =
        view.getUint32(pos + 4) === 0x45786966 && view.getUint16(pos + 8) === 0x0000;
      if (isExif) {
        const tiffStart = pos + 10;
        if (tiffStart + 8 > view.byteLength) return null;
        const byteOrder = view.getUint16(tiffStart);
        if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) return null;
        const little = byteOrder === 0x4949;
        const ifd0 = readIfd(view, tiffStart, view.getUint32(tiffStart + 4, little), little);
        const exifPtr = ifd0.find((e) => e.tag === TAG_EXIF_IFD && e.type === TYPE_LONG);
        if (!exifPtr) return null;
        const exifIfd = readIfd(view, tiffStart, view.getUint32(exifPtr.valueOffset, little), little);
        const dtEntry = exifIfd.find((e) => e.tag === TAG_DATETIME_ORIGINAL);
        if (!dtEntry) return null;
        const dt = readAscii(view, tiffStart, dtEntry, little);
        const offEntry = exifIfd.find((e) => e.tag === TAG_OFFSET_TIME_ORIGINAL);
        const off = offEntry ? readAscii(view, tiffStart, offEntry, little) : null;
        return dt ? parseExifDateTime(dt, off, fallbackTimeZone) : null;
      }
    }
    pos += 2 + size;
  }
  return null;
}

/** File에서 촬영 일시 추출. JPEG가 아니거나 메타데이터가 없으면 null */
export async function readCapturedAt(file: Blob, fallbackTimeZone?: string): Promise<Date | null> {
  if (file.type && file.type !== 'image/jpeg' && file.type !== 'image/jpg') return null;
  try {
    const buffer = await file.slice(0, MAX_SCAN_BYTES).arrayBuffer();
    return extractCapturedAtFromJpeg(buffer, fallbackTimeZone);
  } catch {
    return null;
  }
}
