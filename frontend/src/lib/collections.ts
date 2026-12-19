/** 화면 표시용 데이터 가공 */
import type { GalleryPhoto, WeekDetail } from '../types/api';
import { DEFAULT_TIMEZONE, toLocalDateString } from './datetime';
import { sortPhotosForText } from './export';

export interface PhotoDateGroup<T> {
  /** 'YYYY-MM-DD' 또는 촬영 일시 미확인 그룹은 null */
  date: string | null;
  photos: T[];
}

/** 갤러리 보기: 촬영 날짜별 그룹 (최신 날짜 먼저, 미확인은 마지막) */
export function groupPhotosByDate<T extends Pick<GalleryPhoto, 'capturedAt'>>(
  photos: T[],
  timeZone = DEFAULT_TIMEZONE,
): PhotoDateGroup<T>[] {
  const groups = new Map<string | null, T[]>();
  for (const p of photos) {
    const key = p.capturedAt ? toLocalDateString(new Date(p.capturedAt), timeZone) : null;
    const list = groups.get(key) ?? [];
    list.push(p);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : b.localeCompare(a)))
    .map(([date, list]) => ({
      date,
      photos: [...list].sort((x, y) => Date.parse(y.capturedAt ?? '') - Date.parse(x.capturedAt ?? '') || 0),
    }));
}

/** 사진 상세의 이전/다음 (주차 내 촬영 순) */
export function getAdjacentPhotoIds(week: WeekDetail, photoId: string) {
  const ordered = sortPhotosForText(week.photos);
  const index = ordered.findIndex((p) => p.id === photoId);
  return {
    index,
    total: ordered.length,
    prevId: index > 0 ? ordered[index - 1].id : null,
    nextId: index >= 0 && index < ordered.length - 1 ? ordered[index + 1].id : null,
  };
}
