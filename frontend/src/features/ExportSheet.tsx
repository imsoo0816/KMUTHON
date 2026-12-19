import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '../lib/app-context';
import { SheetPortal } from '../components/SheetPortal';
import { useSheetScroll } from '../lib/sheetScroll';
import { clampSheetHeight, sheetShouldExpand } from '../lib/sheetGesture';
import { useAction } from '../lib/hooks';
import { STALE_SUMMARY, copyText, downloadText, exportFileName, exportReadiness, formatExport, missingNotice, type ExportOptions } from '../lib/export';
import type { ExportMethod, MaterialType, Purpose, WeekDetail } from '../lib/types';

const materialOptions: { value: MaterialType; label: string }[] = [{ value: 'summary', label: '주차 요약본' }, { value: 'full_text', label: '원본 텍스트' }];
const methodOptions: { value: ExportMethod; label: string }[] = [{ value: 'copy', label: '텍스트 복사' }, { value: 'txt', label: 'TXT 파일' }, { value: 'ai_prompt', label: 'AI 프롬프트' }];
const purposeOptions: { value: Purpose; label: string }[] = [{ value: 'review', label: '복습' }, { value: 'exam', label: '시험 대비' }, { value: 'quiz', label: '예상 문제' }, { value: 'custom', label: '직접 입력' }];
const actionLabel: Record<ExportMethod, string> = { copy: '텍스트 복사', txt: 'TXT 파일 다운로드', ai_prompt: 'AI 프롬프트 복사' };

function ExportSwitch<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return <div className={`export-switch export-switch--${options.length}`} role="group" aria-label={label}>
    {options.map(o => <button key={o.value} type="button" className={value === o.value ? 'selected' : ''} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
  </div>;
}

/**
 * "학습 자료 내보내기" sheet — Figma "내보내기 화면" (텍스트 복사 / TXT 파일 / AI 프롬프트).
 * Sits inside the app frame like the camera course sheet, so the phone frame clips it as in the design.
 */
export function ExportSheet({ detail, initial, close }: { detail: WeekDetail; initial: MaterialType; close: () => void }) {
  const { settings, notify, semester } = useApp();
  // Opening from the summary tab without a summary yet starts on the original text, if that can be exported.
  const startMaterial: MaterialType = initial === 'summary' && !exportReadiness(detail, 'summary').ready && exportReadiness(detail, 'full_text').ready ? 'full_text' : initial;
  const [options, setOptions] = useState<ExportOptions>({ material: startMaterial, method: settings.defaultExportMethod, metadata: true, purpose: 'exam', custom: '' });
  const action = useAction();
  const preview = useRef<HTMLTextAreaElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  const [dragging, setDragging] = useState(false);
  const expanded = useRef(false);
  const suppressClick = useRef(false);
  const drag = useRef<{ pointer: number; startY: number; startHeight: number; lastY: number; lastTime: number; velocity: number; moved: boolean } | null>(null);
  function bounds() {
    const parent = sheet.current?.parentElement;
    if (!parent) return { min: 0, max: 0 };
    const style = getComputedStyle(parent);
    const max = Math.max(0, parent.clientHeight - parseFloat(style.paddingTop || '0') - parseFloat(style.paddingBottom || '0'));
    const shortDevice = parent.closest('[data-display="device"]') && window.innerHeight <= 520;
    return { min: Math.max(0, max - (shortDevice ? 16 : 158)), max };
  }
  function snap(open: boolean) { expanded.current = open; const b = bounds(); setHeight(open ? b.max : b.min); }
  function pointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    suppressClick.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, startY: e.clientY, startHeight: sheet.current?.getBoundingClientRect().height || bounds().min, lastY: e.clientY, lastTime: e.timeStamp, velocity: 0, moved: false };
    setDragging(true);
  }
  function pointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current; if (!d || d.pointer !== e.pointerId) return;
    const delta = d.startY - e.clientY; const b = bounds();
    d.moved ||= Math.abs(delta) > 5;
    const dt = e.timeStamp - d.lastTime;
    if (dt > 0) d.velocity = (d.lastY - e.clientY) / dt;
    d.lastY = e.clientY; d.lastTime = e.timeStamp;
    setHeight(clampSheetHeight(d.startHeight + delta, b.min, b.max));
  }
  function pointerEnd(e: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const d = drag.current; if (!d || d.pointer !== e.pointerId) return;
    drag.current = null; setDragging(false);
    if (cancelled) { suppressClick.current = false; snap(expanded.current); return; }
    if (!d.moved) { setHeight(expanded.current ? bounds().max : undefined); return; }
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 0);
    const b = bounds(); const current = clampSheetHeight(d.startHeight + d.startY - e.clientY, b.min, b.max);
    const velocity = e.timeStamp - d.lastTime < 100 ? d.velocity : 0;
    snap(sheetShouldExpand(current, b.min, b.max, velocity));
  }
  useEffect(() => {
    const resize = () => { if (!drag.current) { if (expanded.current) snap(true); else setHeight(undefined); } };
    window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => {
    const frame = sheet.current?.closest('.app-frame');
    const elements = [document.documentElement, document.body, ...Array.from(frame?.querySelectorAll<HTMLElement>('.screen, .detail-scroll') || [])];
    const previous = elements.map(el => ({ el: el as HTMLElement, overflow: (el as HTMLElement).style.overflow }));
    previous.forEach(({ el }) => { el.style.overflow = 'hidden'; });
    return () => previous.forEach(({ el, overflow }) => { el.style.overflow = overflow; });
  }, []);
  const content = formatExport(detail, options, semester?.timezone);
  const readiness = exportReadiness(detail, options.material);
  const notice = !readiness.ready ? '' : readiness.stale ? STALE_SUMMARY : readiness.missing ? missingNotice(readiness.missing) : '';
  const set = (patch: Partial<ExportOptions>) => setOptions(o => ({ ...o, ...patch }));

  // The preview always shows all of its text; when it does not fit, the sheet body scrolls.
  const body = useSheetScroll<HTMLDivElement>([content, options.method, options.purpose, readiness.ready, notice]);

  useLayoutEffect(() => {
    const el = preview.current; if (!el) return;
    el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px';
  }, [content]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, [close]);

  async function run() {
    if (options.method === 'txt') downloadText(content, exportFileName(detail, options.material));
    else {
      // On failure select the preview so the text can be copied by hand.
      try { await copyText(content); } catch (e) { preview.current?.focus(); preview.current?.select(); throw e; }
    }
    notify(options.method === 'txt' ? 'TXT 파일을 저장했어요.' : '클립보드에 복사했어요.');
    close();
  }

  return <SheetPortal><div className="course-sheet-backdrop" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div ref={sheet} className={`course-sheet export-sheet export-sheet--draggable${dragging ? ' is-dragging' : ''}`} style={{ height }} role="dialog" aria-modal="true" aria-labelledby="export-sheet-title" tabIndex={-1}>
      <button type="button" className="course-sheet-handle export-sheet-handle" aria-label="닫기 (위아래로 끌어 크기 조절)"
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={e => pointerEnd(e)} onPointerCancel={e => pointerEnd(e, true)}
        onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } close(); }}
        onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); snap(e.key === 'ArrowUp'); } }} />
      <div ref={body.ref} className={`export-sheet-body ${body.className}`} onScroll={body.onScroll}>
        <h2 id="export-sheet-title">학습 자료 내보내기</h2>
        <p className="export-sheet-sub">{detail.courseName} {detail.weekNumber}주차</p>
        <h3>내보낼 자료</h3>
        <ExportSwitch label="내보낼 자료" value={options.material} options={materialOptions} onChange={material => set({ material })} />
        <h3>내보내기 방식</h3>
        <ExportSwitch label="내보내기 방식" value={options.method} options={methodOptions} onChange={method => set({ method })} />
        {options.method === 'ai_prompt' && <>
          <h3>학습 목적</h3>
          <ExportSwitch label="학습 목적" value={options.purpose} options={purposeOptions} onChange={purpose => set({ purpose })} />
          {options.purpose === 'custom' && <textarea className="export-box export-custom" aria-label="학습 요청" value={options.custom} onChange={e => set({ custom: e.target.value })} placeholder="원하는 요청을 입력해 주세요." />}
        </>}
        <h3>미리보기</h3>
        <textarea ref={preview} className="export-box export-preview" readOnly value={content} aria-label="내보내기 미리보기" />
        {options.method !== 'ai_prompt' && <label className="export-check"><input type="checkbox" checked={options.metadata} onChange={e => set({ metadata: e.target.checked })} /> 과목명 · 주차 · 촬영 일시 포함</label>}
        {options.method === 'ai_prompt' && <p className="export-hint">ChatGPT · Gemini · Claude에 직접 붙여넣어 주세요.</p>}
        {notice && <p className="export-hint export-hint--notice">{notice}</p>}
        {action.error && <div className="error" role="alert">{action.error}</div>}
      </div>
      <div className="export-sheet-footer">
        {!readiness.ready && <p className="export-blocked" role="status">{readiness.reason}</p>}
        <button type="button" className="export-button" disabled={!readiness.ready || action.busy} onClick={() => void action.run(run)}>{actionLabel[options.method]}</button>
      </div>
    </div>
  </div></SheetPortal>;
}
