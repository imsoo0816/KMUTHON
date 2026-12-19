/** 클립보드 복사, TXT 다운로드 (§9.5) */

export type CopyResult = { ok: true } | { ok: false; reason: 'unsupported' | 'denied' };

/**
 * 텍스트를 클립보드에 복사합니다.
 * 실패하면 UI는 미리보기 영역에서 사용자가 직접 선택·복사할 수 있게 안내합니다.
 */
export async function copyText(text: string): Promise<CopyResult> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    }
  } catch {
    // 권한 거부 등은 아래 대체 방식 시도
  }
  // 대체: 비보안 컨텍스트·구형 모바일 브라우저
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok ? { ok: true } : { ok: false, reason: 'denied' };
  } catch {
    return { ok: false, reason: 'unsupported' };
  }
}

/** 파일명 금지문자·공백 제거 */
export function sanitizeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .replace(/\s+/g, '')
    .replace(/^\.+/, '')
    .slice(0, 120) || 'export';
}

/** UTF-8 TXT 다운로드. 한글 깨짐 방지를 위해 BOM을 붙입니다. */
export function downloadTextFile(fileName: string, text: string): void {
  const blob = new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.txt') ? fileName : `${fileName}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
