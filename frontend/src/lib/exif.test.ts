import { describe, expect, it } from 'vitest';
import { captureDateFromJpeg, parseExifDateTime } from './exif';

/** Minimal JPEG with an APP1 EXIF segment holding DateTimeOriginal (and optionally OffsetTimeOriginal). */
function jpeg(dateTime: string, offset?: string, little = true): ArrayBuffer {
  const ascii = (s: string) => [...s].map(c => c.charCodeAt(0)).concat(0);
  const dt = ascii(dateTime); const off = offset ? ascii(offset) : null;
  const n = off ? 2 : 1; const ifd0 = 8; const exifAt = ifd0 + 18; const dataAt = exifAt + 2 + 12 * n + 4;
  const tiff = new DataView(new ArrayBuffer(dataAt + dt.length + (off?.length ?? 0)));
  tiff.setUint16(0, little ? 0x4949 : 0x4d4d); tiff.setUint16(2, 42, little); tiff.setUint32(4, ifd0, little);
  tiff.setUint16(ifd0, 1, little); tiff.setUint16(ifd0 + 2, 0x8769, little); tiff.setUint16(ifd0 + 4, 4, little);
  tiff.setUint32(ifd0 + 6, 1, little); tiff.setUint32(ifd0 + 10, exifAt, little); tiff.setUint16(exifAt, n, little);
  const entry = (i: number, tag: number, bytes: number[], at: number) => {
    const e = exifAt + 2 + 12 * i;
    tiff.setUint16(e, tag, little); tiff.setUint16(e + 2, 2, little); tiff.setUint32(e + 4, bytes.length, little); tiff.setUint32(e + 8, at, little);
    bytes.forEach((b, k) => tiff.setUint8(at + k, b));
  };
  entry(0, 0x9003, dt, dataAt);
  if (off) entry(1, 0x9011, off, dataAt + dt.length);
  const body = new Uint8Array(tiff.buffer); const len = 8 + body.length;
  const out = new Uint8Array(4 + len + 2);
  out.set([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 0xff, 0x45, 0x78, 0x69, 0x66, 0, 0]); out.set(body, 12); out.set([0xff, 0xd9], out.length - 2);
  return out.buffer;
}

describe('EXIF 촬영 일시', () => {
  it('시간대가 없으면 학기 시간대로 해석한다', () => {
    expect(captureDateFromJpeg(jpeg('2026:09:14 10:12:00'), 'Asia/Seoul')).toBe('2026-09-14T01:12:00.000Z');
  });
  it('OffsetTimeOriginal을 우선하고 빅엔디언도 읽는다', () => {
    expect(captureDateFromJpeg(jpeg('2026:09:14 10:12:00', '+00:00', false))).toBe('2026-09-14T10:12:00.000Z');
  });
  it('JPEG가 아니거나 날짜가 잘못되면 null', () => {
    expect(captureDateFromJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeNull();
    expect(captureDateFromJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer)).toBeNull();
    expect(parseExifDateTime('0000:00:00 00:00:00', null)).toBeNull();
    expect(parseExifDateTime('2026:02:31 10:00:00', null)).toBeNull();
  });
});
