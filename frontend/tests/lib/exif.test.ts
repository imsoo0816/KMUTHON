import { describe, expect, it } from 'vitest';
import { extractCapturedAtFromJpeg, parseExifDateTime } from '../../src/lib/exif';

/** DateTimeOriginal(+선택적 OffsetTimeOriginal)만 담은 최소 JPEG(APP1) 생성 */
function buildJpeg(dateTime: string, offset?: string, little = true): ArrayBuffer {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0)).concat(0);
  const dt = ascii(dateTime); // 20 bytes
  const off = offset ? ascii(offset) : null; // 7 bytes
  const exifEntries = off ? 2 : 1;
  // TIFF 레이아웃: header(8) | IFD0(2+12+4=18) | ExifIFD(2+12n+4) | data
  const ifd0At = 8;
  const exifAt = ifd0At + 18;
  const dataAt = exifAt + 2 + 12 * exifEntries + 4;
  const tiff = new DataView(new ArrayBuffer(dataAt + dt.length + (off?.length ?? 0)));
  tiff.setUint16(0, little ? 0x4949 : 0x4d4d);
  tiff.setUint16(2, 42, little);
  tiff.setUint32(4, ifd0At, little);
  tiff.setUint16(ifd0At, 1, little);
  tiff.setUint16(ifd0At + 2, 0x8769, little);
  tiff.setUint16(ifd0At + 4, 4, little);
  tiff.setUint32(ifd0At + 6, 1, little);
  tiff.setUint32(ifd0At + 10, exifAt, little);
  tiff.setUint16(exifAt, exifEntries, little);
  const entry = (i: number, tag: number, bytes: number[], at: number) => {
    const e = exifAt + 2 + 12 * i;
    tiff.setUint16(e, tag, little);
    tiff.setUint16(e + 2, 2, little);
    tiff.setUint32(e + 4, bytes.length, little);
    tiff.setUint32(e + 8, at, little);
    bytes.forEach((b, k) => tiff.setUint8(at + k, b));
  };
  entry(0, 0x9003, dt, dataAt);
  if (off) entry(1, 0x9011, off, dataAt + dt.length);

  const tiffBytes = new Uint8Array(tiff.buffer);
  const app1Len = 2 + 6 + tiffBytes.length;
  const out = new Uint8Array(2 + 2 + app1Len + 2);
  out.set([0xff, 0xd8, 0xff, 0xe1, app1Len >> 8, app1Len & 0xff, 0x45, 0x78, 0x69, 0x66, 0, 0]);
  out.set(tiffBytes, 12);
  out.set([0xff, 0xd9], out.length - 2);
  return out.buffer;
}

describe('EXIF 촬영 일시 (§6.4)', () => {
  it('시간대 없으면 학기 시간대로 해석', () => {
    const d = extractCapturedAtFromJpeg(buildJpeg('2026:09:14 10:12:00'), 'Asia/Seoul');
    expect(d?.toISOString()).toBe('2026-09-14T01:12:00.000Z');
  });

  it('OffsetTimeOriginal 사용, 빅엔디언 지원', () => {
    const d = extractCapturedAtFromJpeg(buildJpeg('2026:09:14 10:12:00', '+00:00', false));
    expect(d?.toISOString()).toBe('2026-09-14T10:12:00.000Z');
  });

  it('JPEG가 아니거나 형식이 틀리면 null', () => {
    expect(extractCapturedAtFromJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeNull();
    expect(parseExifDateTime('0000:00:00 00:00:00', null)).toBeNull();
  });
});
