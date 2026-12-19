import { errorMessage } from './api';

// Batch upload for "기존 사진 추가" (spec §6.4): every photo is tried, failures do not stop the rest,
// and saved photos are never uploaded again on retry.

export interface UploadResult { id: string; ok: boolean; error?: string }

export async function uploadEach<T extends { id: string }>(
  items: T[],
  send: (item: T) => Promise<unknown>,
  onResult?: (result: UploadResult) => void,
): Promise<UploadResult[]> {
  const results: UploadResult[] = [];
  for (const item of items) {
    let result: UploadResult;
    try { await send(item); result = { id: item.id, ok: true }; }
    catch (e) { result = { id: item.id, ok: false, error: errorMessage(e) }; }
    results.push(result);
    onResult?.(result);
  }
  return results;
}

export function resultMessage(results: UploadResult[]) {
  const saved = results.filter(r => r.ok).length;
  const failed = results.length - saved;
  if (!failed) return `사진 ${saved}장을 저장했어요.`;
  if (!saved) return `사진 ${failed}장을 저장하지 못했어요. 다시 시도해 주세요.`;
  return `${saved}장 저장, ${failed}장 실패했어요. 실패한 사진만 다시 저장할 수 있어요.`;
}
