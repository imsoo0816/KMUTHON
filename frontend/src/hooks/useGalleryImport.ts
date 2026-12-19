import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { invalidatePhotoData } from '../api/invalidate';
import { readCapturedAt } from '../lib/exif';
import { toLocalDateString, toZonedISOString } from '../lib/datetime';
import { createId } from '../lib/id';
import { getErrorMessage } from '../lib/messages';
import { getWeekNumberAt, isValidWeekNumber } from '../lib/week';
import type { Semester } from '../types/api';

export type ImportItemStatus = 'reading' | 'ready' | 'uploading' | 'saved' | 'failed';

export interface ImportItem {
  localId: string;
  file: File;
  previewUrl: string;
  /** EXIF 촬영 일시. 확인할 수 없으면 null (업로드 일시로 대신하지 않음) */
  capturedAt: Date | null;
  capturedDate: string | null;
  /** 촬영 날짜로 계산한 추천 주차. 학기 밖·메타데이터 없음이면 null */
  suggestedWeekNumber: number | null;
  /** 저장할 주차 (사용자가 바꿀 수 있음) */
  weekNumber: number | null;
  status: ImportItemStatus;
  error: string | null;
  clientRequestId: string;
}

/**
 * 과목 상세 → 기존 사진 추가 (§3.3, §6.4).
 * - 과목은 진입한 과목으로 고정하고, 주차만 촬영 날짜로 추천합니다.
 * - 메타데이터가 없거나 학기 밖이면 주차를 직접 지정해야 저장할 수 있습니다.
 * - 일부 실패 시 성공한 사진은 다시 올리지 않고, 실패한 사진만 재시도합니다.
 */
export function useGalleryImport(semester: Semester | null | undefined, courseId: string | undefined) {
  const qc = useQueryClient();
  const [items, setItems] = useState<ImportItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const update = (localId: string, patch: Partial<ImportItem>) =>
    setItems((list) => list.map((it) => (it.localId === localId ? { ...it, ...patch } : it)));

  // 미리보기 URL 정리
  useEffect(() => () => itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl)), []);

  /** 기기 갤러리에서 고른 파일 추가 (<input type="file" accept="image/*" multiple>) */
  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      if (!semester) return;
      const added: ImportItem[] = Array.from(files)
        .filter((f) => f.type.startsWith('image/') || f.type === '')
        .map((file) => ({
          localId: createId('import'),
          file,
          previewUrl: URL.createObjectURL(file),
          capturedAt: null,
          capturedDate: null,
          suggestedWeekNumber: null,
          weekNumber: null,
          status: 'reading',
          error: null,
          clientRequestId: createId('gal'),
        }));
      setItems((list) => [...list, ...added]);

      await Promise.all(
        added.map(async (item) => {
          const capturedAt = await readCapturedAt(item.file, semester.timezone);
          const suggested = capturedAt ? getWeekNumberAt(semester, capturedAt) : null;
          update(item.localId, {
            capturedAt,
            capturedDate: capturedAt ? toLocalDateString(capturedAt, semester.timezone) : null,
            suggestedWeekNumber: suggested,
            weekNumber: suggested,
            status: 'ready',
          });
        }),
      );
    },
    [semester],
  );

  const setWeekNumber = useCallback((localId: string, weekNumber: number) => {
    update(localId, { weekNumber, error: null });
  }, []);

  const removeItem = useCallback((localId: string) => {
    setItems((list) => {
      const target = list.find((it) => it.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return list.filter((it) => it.localId !== localId);
    });
  }, []);

  const reset = useCallback(() => {
    itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    setItems([]);
  }, []);

  /** 저장되지 않은 사진만 업로드. 결과 요약을 반환합니다. */
  const saveAll = useCallback(async () => {
    if (!semester || !courseId) return { saved: 0, failed: 0, skipped: 0 };
    const targets = itemsRef.current.filter((it) => it.status === 'ready' || it.status === 'failed');
    let saved = 0;
    let failed = 0;
    let skipped = 0;
    const touchedWeeks = new Set<number>();
    setIsSaving(true);
    try {
      for (const item of targets) {
        if (item.weekNumber === null || !isValidWeekNumber(semester, item.weekNumber)) {
          update(item.localId, { status: 'failed', error: '주차를 선택해 주세요.' });
          skipped++;
          continue;
        }
        update(item.localId, { status: 'uploading', error: null });
        try {
          await api.uploadPhoto({
            file: item.file,
            fileName: item.file.name,
            semesterId: semester.id,
            source: 'gallery',
            capturedAt: item.capturedAt ? toZonedISOString(item.capturedAt, semester.timezone) : undefined,
            classification: item.weekNumber === item.suggestedWeekNumber ? 'automatic' : 'manual',
            courseId,
            weekNumber: item.weekNumber,
            clientRequestId: item.clientRequestId,
          });
          update(item.localId, { status: 'saved' });
          touchedWeeks.add(item.weekNumber);
          saved++;
        } catch (error) {
          update(item.localId, { status: 'failed', error: getErrorMessage(error) });
          failed++;
        }
      }
    } finally {
      setIsSaving(false);
      await Promise.all(
        [...touchedWeeks].map((weekNumber) => invalidatePhotoData(qc, { semesterId: semester.id, courseId, weekNumber })),
      );
    }
    return { saved, failed, skipped };
  }, [semester, courseId, qc]);

  const pending = items.filter((it) => it.status !== 'saved');
  return {
    items,
    addFiles,
    setWeekNumber,
    removeItem,
    reset,
    saveAll,
    isSaving,
    isReading: items.some((it) => it.status === 'reading'),
    /** 주차를 직접 지정해야 하는 사진 수 */
    needsWeekCount: pending.filter((it) => it.status !== 'reading' && it.weekNumber === null).length,
    canSave:
      !isSaving && pending.length > 0 && pending.every((it) => it.status !== 'reading' && it.weekNumber !== null),
    allSaved: items.length > 0 && pending.length === 0,
  };
}
