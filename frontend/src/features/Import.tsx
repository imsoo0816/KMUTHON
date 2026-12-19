import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ErrorNotice } from '../components/ui';
import { DateChips, DetailTopBar } from '../components/ArchiveDetail';
import { SheetPortal } from '../components/SheetPortal';
import { useSheetScroll } from '../lib/sheetScroll';
import { get, upload } from '../lib/api';
import { useApp } from '../lib/app-context';
import { dateInZone, weekForDate } from '../lib/dates';
import { captureDate } from '../lib/exif';
import { useAction, useResource } from '../lib/hooks';
import { createId } from '../lib/id';
import { resultMessage, uploadEach, type UploadResult } from '../lib/importer';
import { classDatesInWeek } from '../lib/schedule';
import { demoGallery } from '../lib/demo-gallery-data';
import { loadDemoGalleryFile } from '../lib/demo-gallery';
import type { CourseDetail, Photo, Week } from '../lib/types';
import albumChevron from '../assets/import/album-chevron.svg';
import radioOn from '../assets/import/radio-ring-on.svg';
import radioOff from '../assets/import/radio-ring-off.svg';
import radioDot from '../assets/import/radio-dot.svg';

const accepted = ['image/jpeg', 'image/png', 'image/webp'];
interface Item { id: string; file?: File; url: string; capturedAt: string | null; week: number; saved: boolean; error?: string }

/** Add photos from the device — Figma "사진 추가": pick photos, then choose one week for all of them. */
export function ImportPage({ courseId }: { courseId: string; confirm?: boolean }) {
  const { semester, back, notify, reset, go } = useApp();
  const [items, setItems] = useState<Item[]>([]);
  const [demoBatch] = useState(() => createId());
  const [savedDemo, setSavedDemo] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]); // selection order drives the numbered badges
  const [reading, setReading] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const closeSheet = useCallback(() => setSheetOpen(false), []);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const course = useResource(() => get<CourseDetail>('/courses/' + courseId), [courseId]);
  // Synthetic V2 assets are explicitly labeled and never read from the device gallery.
  const demoItems = useMemo<Item[]>(() => demoGallery.filter(p => p.courseId === courseId).map(p => ({
    id: `${demoBatch}-${p.id}`, url: `${import.meta.env.BASE_URL}demo-gallery/${p.asset}`,
    capturedAt: p.capturedAt, week: semester ? weekForDate(semester, dateInZone(new Date(p.capturedAt), semester.timezone)) || 0 : 0,
    saved: false,
  })), [courseId, demoBatch, semester?.startDate, semester?.endDate, semester?.timezone]);
  useEffect(() => () => urls.current.forEach(url => URL.revokeObjectURL(url)), []);

  // Takes a copy: clearing the input afterwards empties the live FileList.
  async function add(files: File[]) {
    if (!files.length || !semester) return;
    setReading(true);
    try {
      const usable = files.filter(f => accepted.includes(f.type) && f.size <= 10 * 1024 * 1024);
      const next = await Promise.all(usable.map(async file => {
        const capturedAt = await captureDate(file, semester.timezone);
        const week = capturedAt ? weekForDate(semester, dateInZone(new Date(capturedAt), semester.timezone)) || 0 : 0;
        const url = URL.createObjectURL(file); urls.current.push(url);
        return { id: createId(), file, url, capturedAt, week, saved: false };
      }));
      setItems(old => [...next, ...old]);
      setPicked(old => [...old, ...next.map(i => i.id)]);
      if (usable.length !== files.length) notify('JPEG·PNG·WebP 10MB 이하 사진만 선택돼요.');
    } finally { setReading(false); }
  }
  const toggle = (id: string) => setPicked(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);
  const allItems = [...items, ...demoItems];
  const selected = picked.map(id => allItems.find(i => i.id === id)).filter((i): i is Item => !!i && !i.saved && !savedDemo.includes(i.id));
  const name = course.data?.name || '과목';
  function photoTile(i: Item) {
    const order = picked.indexOf(i.id);
    return <button type="button" key={i.id} className={`import-tile ${order >= 0 ? 'import-tile--on' : ''}`} aria-pressed={order >= 0} onClick={() => toggle(i.id)}
      aria-label={order >= 0 ? `${order + 1}번째로 선택한 사진, 선택 해제` : '사진 선택'}>
      <img src={i.url} alt="" />
      <span className="import-check" aria-hidden="true">{order >= 0 ? order + 1 : ''}</span>
    </button>;
  }

  return <div className="detail-page">
    <div className="detail-scroll detail-scroll--fade">
      <DetailTopBar title="사진 추가" onBack={back} />
      <header className="import-heading">
        <h1>사진 추가</h1>
        <p>{name}에 추가할 사진을 선택해 주세요.</p>
      </header>
      <hr className="detail-rule detail-rule--import" />
      <ErrorNotice message={course.error} />
      <div className="import-toolbar">
        <button type="button" className="import-album" disabled={reading} onClick={() => input.current?.click()}>
          최근 항목<img src={albumChevron} alt="" width={9.91668} height={6.1389} />
        </button>
        <span className="import-count" aria-live="polite">{selected.length}장 선택</span>
      </div>
      <input ref={input} className="visually-hidden" type="file" accept={accepted.join(',')} multiple tabIndex={-1} aria-hidden="true"
        onChange={e => { void add(Array.from(e.target.files || [])); e.target.value = ''; }} />
      <div className="import-grid">
        <button type="button" className="import-pick" disabled={reading} onClick={() => input.current?.click()}>
          <span aria-hidden="true">+</span>{reading ? '불러오는 중…' : '사진 고르기'}
        </button>
        {items.filter(i => !i.saved).map(photoTile)}
      </div>
      {demoItems.some(i => !savedDemo.includes(i.id)) && <section aria-label="시연용 가상 사진">
        <p className="muted">시연용 가상 판서 사진</p>
        <div className="import-grid">{demoItems.filter(i => !savedDemo.includes(i.id)).map(photoTile)}</div>
      </section>}
    </div>
    <div className="detail-footer detail-footer--fade">
      <button type="button" className="export-button" disabled={!selected.length || reading} onClick={() => setSheetOpen(true)}>선택한 사진 추가</button>
    </div>
    {sheetOpen && course.data && <WeekSheet course={course.data} items={selected} close={closeSheet}
      onSaved={(results, week) => {
        setItems(old => old.map(i => { const r = results.find(x => x.id === i.id); return r ? { ...i, saved: r.ok, error: r.error } : i; }));
        setSavedDemo(old => [...old, ...results.filter(r => r.ok && demoItems.some(i => i.id === r.id)).map(r => r.id)]);
        notify(resultMessage(results));
        if (results.some(r => !r.ok)) return;
        reset({ page: 'archive' }); go({ page: 'course', courseId }); go({ page: 'week', courseId, week });
      }} />}
  </div>;
}

/** "등록할 주차 선택" sheet: one week for every selected photo. */
function WeekSheet({ course, items, close, onSaved }: { course: CourseDetail; items: Item[]; close: () => void; onSaved: (results: UploadResult[], week: number) => void }) {
  const { semester } = useApp();
  const action = useAction();
  const sheet = useRef<HTMLDivElement>(null);
  const weeks = useResource(() => get<Week[]>('/courses/' + course.id + '/weeks'), [course.id]);
  const body = useSheetScroll<HTMLDivElement>([weeks.data, items.length]);
  const today = dateInZone(new Date(), semester?.timezone);
  const list = (weeks.data || []).filter(w => w.photoCount > 0 || w.weekStartDate <= today).sort((a, b) => b.weekNumber - a.weekNumber);
  // Suggest the week the photos were taken in; without capture dates, this week.
  const counts = new Map<number, number>();
  for (const i of items) if (i.week) counts.set(i.week, (counts.get(i.week) || 0) + 1);
  const suggested = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (semester ? weekForDate(semester, today) : null);
  const [chosen, setChosen] = useState<number | null>(null);
  const week = chosen ?? (list.some(w => w.weekNumber === suggested) ? suggested : list[0]?.weekNumber ?? null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !action.busy) close(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, [close, action.busy]);

  async function save() {
    if (!semester || !week) return;
    // Every photo is tried; one failure does not stop the rest, and saved photos are not sent again.
    const results = await uploadEach(items, async item => {
      const form = new FormData();
      const file = item.file || await loadDemoGalleryFile(item.url);
      form.append('file', file);
      for (const [k, v] of Object.entries({ semesterId: semester.id, courseId: course.id, weekNumber: String(week), source: 'gallery', classification: item.week === week ? 'automatic' : 'manual', clientRequestId: item.id })) form.append(k, v);
      if (item.capturedAt) form.append('capturedAt', item.capturedAt);
      return upload<Photo>(form);
    });
    onSaved(results, week);
    if (results.some(r => !r.ok)) close();
  }

  return <SheetPortal><div className="course-sheet-backdrop" onClick={e => { if (e.target === e.currentTarget && !action.busy) close(); }}>
    <div ref={sheet} className="course-sheet export-sheet import-sheet" role="dialog" aria-modal="true" aria-labelledby="import-sheet-title" tabIndex={-1}>
      <button type="button" className="course-sheet-handle export-sheet-handle" aria-label="닫기" disabled={action.busy} onClick={close} />
      <div ref={body.ref} className={`export-sheet-body ${body.className}`} onScroll={body.onScroll}>
        <h2 id="import-sheet-title">등록할 주차 선택</h2>
        <p className="export-sheet-sub">{course.name}에 추가할 사진 {items.length}장</p>
        <div className="import-strip">{items.map(i => <img key={i.id} src={i.url} alt="" />)}</div>
        <hr className="import-sheet-rule" />
        <h3>등록할 주차</h3>
        <ErrorNotice message={weeks.error || action.error} />
        {weeks.loading && <p className="muted">불러오는 중이에요.</p>}
        <div className="import-weeks" role="radiogroup" aria-label="등록할 주차">
          {list.map(w => {
            const on = w.weekNumber === week;
            return <button type="button" role="radio" aria-checked={on} key={w.weekNumber} className={`import-week ${on ? 'import-week--on' : ''}`} onClick={() => setChosen(w.weekNumber)}>
              <span className="import-radio" aria-hidden="true"><img src={on ? radioOn : radioOff} alt="" width={24} height={24} />{on && <img className="import-radio-dot" src={radioDot} alt="" width={14} height={14} />}</span>
              <strong>{w.weekNumber}주차</strong>
              <DateChips dates={classDatesInWeek(course.schedules, w.weekStartDate, w.weekEndDate)} />
            </button>;
          })}
        </div>
      </div>
      <div className="export-sheet-footer">
        <button type="button" className="export-button" disabled={!week || action.busy} onClick={() => void action.run(save)}>
          {action.busy ? '등록하는 중…' : week ? `${week}주차에 사진 ${items.length}장 등록` : '주차를 선택해 주세요'}
        </button>
      </div>
    </div>
  </div></SheetPortal>;
}
