import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ACTION_LABELS,
  STALE_SUMMARY_MESSAGE,
  UNAVAILABLE_MESSAGES,
  buildExportFileName,
  buildExportText,
  getMaterialAvailability,
  partialNotice,
  type MaterialAvailability,
} from '../lib/export';
import { copyText, downloadTextFile } from '../lib/files';
import { COPY_FAILED_MESSAGE, COPY_SUCCESS_MESSAGE, DOWNLOAD_SUCCESS_MESSAGE } from '../lib/messages';
import type { ExportMethod, LearningPurpose, MaterialType, WeekDetail } from '../types/api';

export interface UseExportSheetParams {
  week: WeekDetail | undefined;
  /** 시트가 열려 있는지. 열릴 때마다 초기값으로 되돌립니다. */
  open: boolean;
  /** 계정 기본 내보내기 방식 (useMe().data.defaultExportMethod) */
  defaultMethod: ExportMethod | undefined;
  /** 현재 보고 있는 탭 → 자료 유형 초기값 */
  initialMaterialType: MaterialType;
}

export type ExportResult =
  | { ok: true; message: string }
  /** 복사 실패: 미리보기에서 직접 선택·복사하도록 안내 */
  | { ok: false; message: string; fallbackText: string | null };

/**
 * 통합 내보내기 바텀시트 상태 (§4.6, §9).
 * - 이 시트에서 바꾼 방식은 계정 기본값을 바꾸지 않습니다.
 * - 별도 단계 없이 옵션·미리보기·실행을 한 화면에서 처리합니다.
 */
export function useExportSheet({ week, open, defaultMethod, initialMaterialType }: UseExportSheetParams) {
  const [materialType, setMaterialType] = useState<MaterialType>(initialMaterialType);
  const [method, setMethod] = useState<ExportMethod>(defaultMethod ?? 'copy');
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [purpose, setPurpose] = useState<LearningPurpose>('exam');
  const [customInstruction, setCustomInstruction] = useState('');
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);

  // 시트를 열 때마다 초기화
  useEffect(() => {
    if (!open) return;
    setMaterialType(initialMaterialType);
    setMethod(defaultMethod ?? 'copy');
    setIncludeMetadata(true);
    setPurpose('exam');
    setCustomInstruction('');
    setPreviewExpanded(false);
  }, [open, initialMaterialType, defaultMethod]);

  const availability = useMemo(() => {
    if (!week) return null;
    return {
      full_text: getMaterialAvailability(week, 'full_text'),
      summary: getMaterialAvailability(week, 'summary'),
    } satisfies Record<MaterialType, MaterialAvailability>;
  }, [week]);

  const current = availability?.[materialType] ?? null;

  const previewText = useMemo(() => {
    if (!week) return null;
    return buildExportText(week, {
      materialType,
      method,
      includeMetadata: method === 'ai_prompt' ? true : includeMetadata,
      purpose: method === 'ai_prompt' ? purpose : undefined,
      customInstruction,
    });
  }, [week, materialType, method, includeMetadata, purpose, customInstruction]);

  /** 자료 상태 안내 문구 (분석 중·요약 필요·오래된 요약·부분 결과) */
  const notice = useMemo(() => {
    if (!current) return null;
    if (!current.available) return UNAVAILABLE_MESSAGES[current.reason];
    if (current.stale) return STALE_SUMMARY_MESSAGE;
    if (current.missingCount > 0) return partialNotice(current.missingCount);
    return null;
  }, [current]);

  const execute = useCallback(async (): Promise<ExportResult> => {
    if (!week || !previewText) {
      return { ok: false, message: notice ?? '내보낼 자료가 없어요.', fallbackText: null };
    }
    setIsExecuting(true);
    try {
      if (method === 'txt') {
        downloadTextFile(buildExportFileName(week, materialType), previewText);
        return { ok: true, message: DOWNLOAD_SUCCESS_MESSAGE };
      }
      const result = await copyText(previewText);
      if (result.ok) return { ok: true, message: COPY_SUCCESS_MESSAGE };
      setPreviewExpanded(true);
      return { ok: false, message: COPY_FAILED_MESSAGE, fallbackText: previewText };
    } finally {
      setIsExecuting(false);
    }
  }, [week, previewText, method, materialType, notice]);

  return {
    // 선택 상태
    materialType,
    setMaterialType,
    method,
    setMethod,
    /** copy/txt에서만 의미. ai_prompt는 항상 포함 */
    includeMetadata: method === 'ai_prompt' ? true : includeMetadata,
    setIncludeMetadata,
    /** ai_prompt 전용 */
    purpose,
    setPurpose,
    customInstruction,
    setCustomInstruction,
    isCustomEmpty: method === 'ai_prompt' && purpose === 'custom' && !customInstruction.trim(),
    // 표시
    availability,
    notice,
    previewText,
    previewExpanded,
    setPreviewExpanded,
    actionLabel: ACTION_LABELS[method],
    canExecute: !!previewText && !isExecuting,
    isExecuting,
    fileName: week ? buildExportFileName(week, materialType) : null,
    execute,
  };
}
