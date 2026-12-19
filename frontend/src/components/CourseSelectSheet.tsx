import { useEffect, useRef } from 'react';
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
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, [onClose]);
  return <div className="course-sheet-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={sheet} className="course-sheet" role="dialog" aria-modal="true" aria-label="저장할 과목 선택" tabIndex={-1}>
      <button type="button" className="course-sheet-handle" aria-label="닫기" onClick={onClose} />
      <div className="course-sheet-body">
        {message && <p className="course-sheet-message">{message}</p>}
        {error && <div className="error" role="alert">{error}</div>}
        {loading && !courses && <p className="course-sheet-message">과목을 불러오는 중이에요.</p>}
        {courses?.length === 0 && <p className="course-sheet-message">등록된 과목이 없어요. 설정에서 시간표를 추가해 주세요.</p>}
        {courses?.map((c, i) => <CourseFolderCard key={c.id} index={i} name={c.name} detail={scheduleSummary(c.schedules)} current={c.id === selectedId} onClick={() => onSelect(c.id)} />)}
      </div>
    </div>
  </div>;
}
