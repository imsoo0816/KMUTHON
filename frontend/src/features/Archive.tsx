import { useCallback, useEffect, useState } from 'react';
import { Button, Empty, ErrorNotice, Notice } from '../components/ui';
import { get, imageUrl, post } from '../lib/api';
import { useApp } from '../lib/app-context';
import { dateInZone, galleryDateLabel, shortDate } from '../lib/dates';
import { ExportSheet } from './ExportSheet';
import { displaySummary, displayText, hasRunningAnalysis, summaryAvailability } from '../lib/summary';
import { useAction, useResource } from '../lib/hooks';
import { CourseFolderCard, courseFolderIcon } from '../components/CourseFolderCard';
import { DateChips, DetailTopBar, PillSwitch, WeekCard } from '../components/ArchiveDetail';
import { parseSummary } from '../lib/summaryFormat';
import { classDatesInWeek, scheduleSummary } from '../lib/schedule';
import { Dropdown } from '../components/Dropdown';
import { PhotoViewer } from '../components/PhotoViewer';
import addPhotoIcon from '../assets/archive/add-photo.svg';
import viewAllIcon from '../assets/archive/view-all-chevron.svg';
import exportIcon from '../assets/archive/export.svg';
import semesterIcon from '../assets/archive/semester-triangle.svg';
import filterChevron from '../assets/archive/gallery-filter-chevron.svg';
import { type ArchiveCourse, type CourseDetail, type MaterialType, type Photo, type Week, type WeekDetail } from '../lib/types';

const photoLabel = (i: number) => `판서 ${String(i + 1).padStart(2, '0')}`;
export function ArchivePage({ initialView = 'weeks', photoId }: { initialView?: 'weeks' | 'gallery'; photoId?: string }) {
  const { semester, go } = useApp();
  const [view, setView] = useState<'weeks' | 'gallery'>(initialView);
  const [viewing, setViewing] = useState<number | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState(photoId);
  const [filter, setFilter] = useState('');
  const courses = useResource(() => semester ? get<ArchiveCourse[]>('/semesters/' + semester.id + '/archive') : Promise.resolve([]), [semester?.id]);
  const photos = useResource(() => semester && view === 'gallery' ? get<Photo[]>('/semesters/' + semester.id + '/photos' + (filter ? '?courseId=' + filter : '')) : Promise.resolve([]), [semester?.id, view, filter]);
  const groups = new Map<string, Photo[]>();
  for (const p of photos.data || []) {
    const key = p.capturedAt ? dateInZone(new Date(p.capturedAt), semester?.timezone) : '날짜 미확인';
    groups.set(key, [...(groups.get(key) || []), p]);
  }
  // The viewer moves through photos in the order the gallery shows them.
  const ordered = [...groups.values()].flat();
  // Opened from the camera's last-shot thumbnail: show that photo as soon as the gallery has loaded.
  useEffect(() => {
    if (!pendingPhoto || !photos.data?.length) return;
    const i = ordered.findIndex(p => p.id === pendingPhoto);
    if (i >= 0) setViewing(i);
    setPendingPhoto(undefined);
  }, [pendingPhoto, photos.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const courseName = (id: string) => courses.data?.find(c => c.id === id)?.name || '';
  return <div className="page-stack archive-page">
    <header className="archive-heading">
      <h1>나의 아카이브</h1>
      {semester && <p><img src={semesterIcon} alt="" width={7.9297} height={7} />{semester.name}</p>}
    </header>
    <ArchiveViewSwitch value={view} onChange={setView} />
    <ErrorNotice message={courses.error || photos.error} />
    {view === 'weeks' ? <>
      {courses.loading && <p className="muted">불러오는 중이에요.</p>}
      {courses.data?.length === 0 && <Empty>등록된 과목이 없어요.</Empty>}
      {!!courses.data?.length && <div className="course-list">
        {courses.data.map((c, i) => <CourseFolderCard key={c.id} index={i} name={c.name} detail={`${c.recordedWeekCount}개 주차 | 사진 ${c.photoCount}장`} onClick={() => go({ page: 'course', courseId: c.id })} />)}
      </div>}
    </> : <div className="gallery">
      <div className="gallery-filter">
        <Dropdown label="과목 필터" className="gallery-filter-dropdown" value={filter} onChange={setFilter} icon={{ src: filterChevron, width: 9.2, height: 5.2 }}
          options={[{ value: '', label: '전체 과목' }, ...(courses.data || []).map(c => ({ value: c.id, label: c.name }))]} />
      </div>
      {photos.loading && <p className="muted">불러오는 중이에요.</p>}
      {photos.data?.length === 0 && <Empty>아직 저장된 사진이 없어요.</Empty>}
      {[...groups.entries()].map(([date, list]) => <section className="gallery-day" key={date} aria-label={galleryDateLabel(date)}>
        <h3>{galleryDateLabel(date)}</h3>
        <div className="gallery-row">{list.map((p, i) => <button type="button" key={p.id} className="gallery-photo" aria-label={`${galleryDateLabel(date)} ${photoLabel(i)} 크게 보기`} onClick={() => setViewing(ordered.indexOf(p))}>
          <img src={imageUrl(p.thumbnailUrl || p.imageUrl)} alt={`${galleryDateLabel(date)} ${photoLabel(i)}`} loading="lazy" />
        </button>)}</div>
      </section>)}
    </div>}
    {view === 'gallery' && viewing !== null && <PhotoViewer photos={ordered} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)}
      caption={p => [courseName(p.courseId), `${p.weekNumber}주차`].filter(Boolean).join(' ')} />}
  </div>;
}
/** "과목별 보기 / 갤러리 보기" pill switch — Figma "아카이브 - 주차별 보기". */
function ArchiveViewSwitch({ value, onChange }: { value: 'weeks' | 'gallery'; onChange: (v: 'weeks' | 'gallery') => void }) {
  return <PillSwitch label="보기 방식" value={value} onChange={onChange} options={[{ value: 'weeks', label: '과목별 보기' }, { value: 'gallery', label: '갤러리 보기' }]} />;
}
/** Course detail — Figma "과목별 화면 / 과목 - 상세 페이지". */
export function CoursePage({ courseId }: { courseId: string }) {
  const { go, back, semester } = useApp();
  const [order, setOrder] = useState<'desc' | 'asc'>('desc');
  const data = useResource(async () => {
    const [course, weeks] = await Promise.all([get<CourseDetail>('/courses/' + courseId), get<Week[]>('/courses/' + courseId + '/weeks')]);
    return { course, weeks };
  }, [courseId]);
  const archive = useResource(() => semester ? get<ArchiveCourse[]>('/semesters/' + semester.id + '/archive') : Promise.resolve([]), [semester?.id]);
  const folderIcon = courseFolderIcon(archive.data?.findIndex(item => item.id === courseId) ?? -1);
  const course = data.data?.course;
  // Weeks that have not started yet stay hidden until they get photos.
  const today = dateInZone(new Date(), semester?.timezone);
  const weeks = (data.data?.weeks || [])
    .filter(w => w.photoCount > 0 || w.weekStartDate <= today)
    .sort((a, b) => order === 'desc' ? b.weekNumber - a.weekNumber : a.weekNumber - b.weekNumber);
  return <div className="detail-page">
    <div className="detail-scroll">
      <DetailTopBar title="과목 상세 보기" onBack={back} />
      <header className="course-detail-heading">
        <span className="course-detail-folder">{folderIcon && <img src={folderIcon} alt="" width={50} height={50} />}</span>
        <div><h1>{course?.name || '과목 상세'}</h1>{course && <p>{scheduleSummary(course.schedules)}</p>}</div>
      </header>
      <hr className="detail-rule" />
      <ErrorNotice message={data.error} />
      <div className="detail-section-head">
        <h2>주차별 기록</h2>
        <Dropdown label="주차 정렬" className="detail-sort" align="end" value={order} onChange={setOrder} options={[{ value: 'desc', label: '최신순' }, { value: 'asc', label: '오래된순' }]} />
      </div>
      {data.loading && <p className="muted">불러오는 중이에요.</p>}
      {data.data && !weeks.length && <Empty>아직 기록된 주차가 없어요.</Empty>}
      {course && <div className="week-list">
        {weeks.map(w => <WeekCard key={w.weekNumber} week={w.weekNumber} detail={w.photoCount ? `사진 ${w.photoCount}장` : '기록 없음'} dates={classDatesInWeek(course.schedules, w.weekStartDate, w.weekEndDate)} onClick={() => go({ page: 'week', courseId, week: w.weekNumber })} />)}
      </div>}
    </div>
    <div className="detail-footer detail-footer--end">
      <button type="button" className="add-photo-button" onClick={() => go({ page: 'import', courseId })}><img src={addPhotoIcon} alt="" width={15.3} height={15.3} />사진 추가</button>
    </div>
  </div>;
}
function PhotoStrip({ detail, timezone, onPhoto, all }: { detail: WeekDetail; timezone?: string; onPhoto: (p: Photo) => void; all: () => void }) {
  return <section className="week-photos" aria-label="원본 사진">
    <div className="week-photos-head">
      <h2>원본 사진 {detail.photoCount}장</h2>
      <button type="button" className="view-all" onClick={all}>전체 보기<img src={viewAllIcon} alt="" width={8.00001} height={5.00001} /></button>
    </div>
    {detail.photos.length ? <div className="week-photo-strip">{detail.photos.map((p, i) => <figure key={p.id}>
      <button type="button" onClick={() => onPhoto(p)}><img src={imageUrl(p.thumbnailUrl || p.imageUrl)} alt={`${photoLabel(i)} 원본`} loading="lazy" /></button>
      <figcaption>{shortDate(p.capturedAt ? dateInZone(new Date(p.capturedAt), timezone) : null)}</figcaption>
    </figure>)}</div> : <Empty>이 주차에는 사진이 없어요.</Empty>}
  </section>;
}
/** Week detail — Figma "과목별 화면 / 과목 - 상세 페이지" (주차). */
export function WeekPage({ courseId, week }: { courseId: string; week: number }) {
  const { go, back, semester } = useApp();
  // Poll while OCR runs so results appear without leaving the page (spec §7.4).
  const detail = useResource(() => get<WeekDetail>(`/courses/${courseId}/weeks/${week}`), [courseId, week], { pollWhile: hasRunningAnalysis });
  const course = useResource(() => get<CourseDetail>('/courses/' + courseId), [courseId]);
  const [tab, setTab] = useState<MaterialType>('summary');
  const [exportOpen, setExportOpen] = useState(false);
  const closeExport = useCallback(() => setExportOpen(false), []);
  const action = useAction();
  const d = detail.data && { ...detail.data, photos: detail.data.photos.map(p => ({ ...p, rawText: displayText(p.rawText) })), summary: { ...detail.data.summary, text: displaySummary(detail.data.summary.text) } };
  // Text is grouped by the day each photo was taken, numbered across the whole week.
  const days = new Map<string, { photo: Photo; index: number }[]>();
  d?.photos.forEach((photo, index) => {
    const key = photo.capturedAt ? dateInZone(new Date(photo.capturedAt), semester?.timezone) : '날짜 미확인';
    days.set(key, [...(days.get(key) || []), { photo, index }]);
  });
  return <div className="detail-page">
    <div className="detail-scroll detail-scroll--fade">
      <DetailTopBar title="주차별 기록" onBack={back} />
      <header className="week-detail-heading">
        <p>{d?.courseName || course.data?.name || ''}</p>
        <div><h1>{week}주차</h1>{d && course.data && <DateChips className="date-chips--dark" dates={classDatesInWeek(course.data.schedules, d.weekStartDate, d.weekEndDate)} />}</div>
      </header>
      <hr className="detail-rule detail-rule--week" />
      <ErrorNotice message={detail.error || action.error} />
      {detail.loading && <p className="muted">불러오는 중이에요.</p>}
      {d && <>
        <PhotoStrip detail={d} timezone={semester?.timezone} onPhoto={() => go({ page: 'photos', courseId, week })} all={() => go({ page: 'photos', courseId, week })} />
        <PillSwitch className="week-text-switch" label="자료 종류" value={tab} onChange={setTab} options={[{ value: 'summary', label: '주차 요약본' }, { value: 'full_text', label: '원본 텍스트' }]} />
        {tab === 'full_text' ? <>
          {!d.photos.length && <Empty>사진을 추가하면 추출 텍스트를 볼 수 있어요.</Empty>}
          {[...days.entries()].map(([day, list]) => <section className="week-text-day" key={day} aria-label={galleryDateLabel(day)}>
            <h3>{galleryDateLabel(day)}</h3>
            <div className="week-text-card">
              {list.map(({ photo: p, index }) => <article className="week-text-entry" key={p.id}>
                <span className="week-text-label">{photoLabel(index)}</span>
                <p>{p.rawText || (p.analysisStatus === 'processing' ? '분석 중이에요.' : p.analysisStatus === 'failed' ? '분석에 실패했어요.' : '아직 분석된 텍스트가 없어요.')}</p>
                {p.analysisStatus !== 'completed' && p.analysisStatus !== 'processing' && <button type="button" className="week-text-retry" disabled={action.busy} onClick={() => void action.run(async () => { await post('/photos/' + p.id + '/analysis/retry'); detail.refresh(); })}>분석 재시도</button>}
              </article>)}
            </div>
          </section>)}
          {!!d.photos.length && <p className="week-text-note">OCR 결과는 원본과 다를 수 있어요.</p>}
        </> : <>
          {d.summary.status === 'stale' && <Notice>새 자료가 추가됐어요. 요약을 갱신해 주세요.</Notice>}
          {d.summary.text ? <WeekSummaryCard week={week} text={d.summary.text} /> : <Empty>아직 주차 요약본이 없어요.</Empty>}
          {summaryAvailability(d).reason && <Notice>{summaryAvailability(d).reason}</Notice>}
          <Button variant="secondary" disabled={action.busy || !summaryAvailability(d).canGenerate || (d.summary.status === 'completed' && !!d.summary.text)} onClick={() => void action.run(async () => {
            try { await post(`/courses/${courseId}/weeks/${week}/summary`); }
            finally { detail.refresh(); } // SUMMARY_STALE/NOT_READY also mean the page data is out of date
          })}>{action.busy ? '요약본 만드는 중…' : d.summary.status === 'completed' && d.summary.text ? '최신 요약본이에요' : d.summary.text ? '요약본 다시 만들기' : '요약본 만들기'}</Button>
        </>}
      </>}
    </div>
    <div className="detail-footer detail-footer--fade">
      <button type="button" className="export-button" disabled={!d?.photos.length} onClick={() => setExportOpen(true)}><img src={exportIcon} alt="" width={20} height={20} />학습 자료 내보내기</button>
    </div>
    {exportOpen && d && <ExportSheet detail={d} initial={tab} close={closeExport} />}
  </div>;
}
/** Weekly summary card — Figma "과목 - 요약본": title, then sections split by headings with dividers. */
function WeekSummaryCard({ week, text }: { week: number; text: string }) {
  const sections = parseSummary(text);
  const intro = sections[0]?.heading === null ? sections[0] : null;
  const rest = intro ? sections.slice(1) : sections;
  const blocks = (list: ReturnType<typeof parseSummary>[number]['blocks']) => list.map((b, i) => b.type === 'list'
    ? <ul key={i}>{b.items.map((item, j) => <li key={j}>{item}</li>)}</ul>
    : <p key={i}>{b.text}</p>);
  return <article className="week-summary-card">
    <section><h3>{week}주차 학습 요약</h3>{intro && blocks(intro.blocks)}</section>
    {rest.map((s, i) => <section key={i}><h3>{s.heading}</h3>{blocks(s.blocks)}</section>)}
  </article>;
}
/** All photos of a week — Figma "과목 - 원본 사진 전체 보기": newest day first, two per row. */
export function PhotosPage({ courseId, week }: { courseId: string; week: number }) {
  const { back, go, semester } = useApp();
  const d = useResource(() => get<WeekDetail>(`/courses/${courseId}/weeks/${week}`), [courseId, week]);
  const days = new Map<string, { photo: Photo; index: number }[]>();
  d.data?.photos.forEach((photo, index) => {
    const key = photo.capturedAt ? dateInZone(new Date(photo.capturedAt), semester?.timezone) : '날짜 미확인';
    days.set(key, [...(days.get(key) || []), { photo, index }]);
  });
  const ordered = [...days.entries()].sort(([a], [b]) => (b === '날짜 미확인' ? -1 : a === '날짜 미확인' ? 1 : b.localeCompare(a)));
  return <div className="detail-page">
    <div className="detail-scroll">
      <DetailTopBar title="원본 사진" onBack={back} />
      <header className="week-detail-heading">
        <p>{d.data ? `${d.data.courseName} ${week}주차` : ''}</p>
        <div><h1>원본 사진 {d.data?.photoCount ?? 0}장</h1></div>
      </header>
      <hr className="detail-rule detail-rule--photos" />
      <ErrorNotice message={d.error} />
      {d.loading && <p className="muted">불러오는 중이에요.</p>}
      {d.data?.photos.length === 0 && <Empty>저장된 사진이 없어요.</Empty>}
      {!!ordered.length && <div className="photos-days">
        {ordered.map(([day, list]) => <section className="photos-day" key={day} aria-label={galleryDateLabel(day)}>
          <h3>{galleryDateLabel(day)}</h3>
          <div className="photos-grid">{list.map(({ photo: p, index }) => <figure key={p.id}>
            <img src={imageUrl(p.thumbnailUrl || p.imageUrl)} alt={`${photoLabel(index)} 원본 사진`} loading="lazy" />
          </figure>)}</div>
        </section>)}
      </div>}
    </div>
  </div>;
}
