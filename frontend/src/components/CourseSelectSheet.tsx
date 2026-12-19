import { useEffect, useRef, useState } from 'react';
import { CourseFolderCard } from './CourseFolderCard';
import { scheduleSummary } from '../lib/schedule';
import type { CourseDetail } from '../lib/types';

/**
 * Course picker opened by "변경" on the camera — Figma "카메라 - 과목 변경 클릭".
 * Sits inside the app frame (not the browser top layer) so it is clipped by the phone frame like the design.
 */
export function CourseSelectSheet({ courses, loading, error, selectedId, message, onSelect, onClose }: {
  courses?: CourseDetail[]; loading: boolean; error: string; selectedId?: string; message?: string;
  onSelect: (courseId: string) => void; onClose: () => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<{ id: string; name: string } | null>(null);
  const pendingRef = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  function cancelConfirmation() {
    pendingRef.current = false;
    setPending(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  function confirmSelection(id: string) {
    pendingRef.current = false;
    setPending(null);
    onSelect(id);
  }
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !pendingRef.current) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, [onClose]);
  return <div className="course-sheet-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={sheet} className="course-sheet" inert={!!pending} role="dialog" aria-modal="true" aria-label="저장할 과목 선택" tabIndex={-1}>
      <button type="button" className="course-sheet-handle" aria-label="닫기" onClick={onClose} />
      <div className="course-sheet-body">
        {message && <p className="course-sheet-message">{message}</p>}
        {error && <div className="error" role="alert">{error}</div>}
        {loading && !courses && <p className="course-sheet-message">과목을 불러오는 중이에요.</p>}
        {courses?.length === 0 && <p className="course-sheet-message">등록된 과목이 없어요. 설정에서 시간표를 추가해 주세요.</p>}
        {courses?.map((c, i) => <CourseFolderCard key={c.id} index={i} name={c.name} detail={scheduleSummary(c.schedules)} current={c.id === selectedId} onClick={() => {
          trigger.current = document.activeElement as HTMLElement;
          pendingRef.current = true;
          setPending({ id: c.id, name: c.name });
        }} />)}
      </div>
    </div>
    {pending && <CourseChangeConfirmation name={pending.name} onCancel={cancelConfirmation} onConfirm={() => confirmSelection(pending.id)} />}
  </div>;
}


/** Figma "카메라 - 과목 변경 클릭" confirmation (5:5098). */
function CourseChangeConfirmation({ name, onCancel, onConfirm }: {
  name: string; onCancel: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialog.current?.querySelector<HTMLButtonElement>('[data-cancel]')?.focus();
  }, []);
  return <div className="course-confirm-backdrop" onClick={e => { if (e.target === e.currentTarget) onCancel(); }}>
    <div ref={dialog} className="course-confirm" role="alertdialog" aria-modal="true"
      aria-labelledby="course-confirm-title"
      onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); }
        if (e.key === 'Tab') {
          const buttons = Array.from(dialog.current?.querySelectorAll('button') || []);
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          if (e.shiftKey && index <= 0) { e.preventDefault(); buttons[buttons.length - 1]?.focus(); }
          else if (!e.shiftKey && index === buttons.length - 1) { e.preventDefault(); buttons[0]?.focus(); }
        }
      }}>
      <button type="button" className="course-confirm-close" aria-label="닫기" onClick={onCancel}>×</button>
      <p id="course-confirm-title">{name}{courseDirection(name)} 변경하시겠습니까?</p>
      <div className="course-confirm-actions">
        <button type="button" data-cancel onClick={onCancel}>아니요</button>
        <button type="button" onClick={onConfirm}>네</button>
      </div>
    </div>
  </div>;
}

function courseDirection(name: string) {
  const last = name.charCodeAt(name.length - 1);
  if (last < 0xac00 || last > 0xd7a3 || (last - 0xac00) % 28 === 0 || (last - 0xac00) % 28 === 8) return '로';
  return '으로';
}
