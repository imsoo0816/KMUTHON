import { useState, type FormEvent } from 'react';
import { Button, Empty, ErrorNotice, Field, Heading, Notice, PhotoTile, Row, Segments, Sheet } from '../components/ui';
import { get, imageUrl, patch, post, remove } from '../lib/api';
import { useApp } from '../lib/app-context';
import { dateInZone, galleryDateLabel, photoTime, shortDate } from '../lib/dates';
import { STALE_SUMMARY, copyText, downloadText, exportFileName, exportReadiness, formatExport, missingNotice, type ExportOptions } from '../lib/export';
import { hasRunningAnalysis, summaryAvailability } from '../lib/summary';
import { useAction, useResource } from '../lib/hooks';
import { CourseFolderCard } from '../components/CourseFolderCard';
import semesterIcon from '../assets/archive/semester-triangle.svg';
import filterIcon from '../assets/archive/filter-triangle.svg';
import { weekdays, type ArchiveCourse, type CourseDetail, type ExportMethod, type MaterialType, type Photo, type Purpose, type Week, type WeekDetail } from '../lib/types';

const photoLabel = (i: number) => `판서 ${String(i + 1).padStart(2, '0')}`;
export function ArchivePage() {
  const { semester, go } = useApp();
  const [view, setView] = useState<'weeks' | 'gallery'>('weeks');
  const [filter, setFilter] = useState('');
  const courses = useResource(() => semester ? get<ArchiveCourse[]>('/semesters/' + semester.id + '/archive') : Promise.resolve([]), [semester?.id]);
  const photos = useResource(() => semester && view === 'gallery' ? get<Photo[]>('/semesters/' + semester.id + '/photos' + (filter ? '?courseId=' + filter : '')) : Promise.resolve([]), [semester?.id, view, filter]);
  const groups = new Map<string, Photo[]>();
  for (const p of photos.data || []) {
    const key = p.capturedAt ? dateInZone(new Date(p.capturedAt), semester?.timezone) : '날짜 미확인';
    groups.set(key, [...(groups.get(key) || []), p]);
  }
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
      <label className="gallery-filter">
        {/* The native select sits invisibly on top, so the label hugs the chosen name as in Figma. */}
        <span className="gallery-filter-value" aria-hidden="true">{courses.data?.find(c => c.id === filter)?.name || '전체 과목'}<img src={filterIcon} alt="" width={7.9297} height={7} /></span>
        <select aria-label="과목 필터" value={filter} onChange={e => setFilter(e.target.value)}><option value="">전체 과목</option>{courses.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </label>
      {photos.loading && <p className="muted">불러오는 중이에요.</p>}
      {photos.data?.length === 0 && <Empty>아직 저장된 사진이 없어요.</Empty>}
      {[...groups.entries()].map(([date, list]) => <section className="gallery-day" key={date} aria-label={galleryDateLabel(date)}>
        <h3>{galleryDateLabel(date)}</h3>
        <div className="gallery-row">{list.map((p, i) => <button type="button" key={p.id} className="gallery-photo" onClick={() => go({ page: 'photo', photoId: p.id, courseId: p.courseId, week: p.weekNumber })}>
          <img src={imageUrl(p.thumbnailUrl || p.imageUrl)} alt={`${galleryDateLabel(date)} ${photoLabel(i)}`} loading="lazy" />
        </button>)}</div>
      </section>)}
    </div>}
  </div>;
}
/** "과목별 보기 / 갤러리 보기" pill switch — Figma "아카이브 - 주차별 보기". */
function ArchiveViewSwitch({ value, onChange }: { value: 'weeks' | 'gallery'; onChange: (v: 'weeks' | 'gallery') => void }) {
  const options = [{ value: 'weeks', label: '과목별 보기' }, { value: 'gallery', label: '갤러리 보기' }] as const;
  return <div className="archive-switch" role="group" aria-label="보기 방식">
    {options.map(o => <button key={o.value} type="button" className={value === o.value ? 'selected' : ''} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
  </div>;
}
export function CoursePage({ courseId }: { courseId: string }) {
  const { go, back } = useApp();
  const data = useResource(async () => {
    const [course, weeks] = await Promise.all([get<CourseDetail>('/courses/' + courseId), get<Week[]>('/courses/' + courseId + '/weeks')]);
    return { course, weeks };
  }, [courseId]);
  return <div className="page-stack">
    <Heading title={data.data?.course.name || '과목 상세'} back={back} subtitle={data.data?.course.schedules.map(s => `${weekdays[s.weekday - 1]} ${s.startTime}–${s.endTime}`).join(' / ')} />
    <ErrorNotice message={data.error} />
    <Button variant="secondary" onClick={() => go({ page: 'import', courseId })}>+ 기존 사진 추가</Button>
    <h3 className="section-label">주차별 기록 · 최신순</h3>
    {data.loading && <p className="muted">불러오는 중이에요.</p>}
    {[...(data.data?.weeks || [])].sort((a, b) => Number(b.photoCount > 0) - Number(a.photoCount > 0) || (a.photoCount && b.photoCount ? b.weekNumber - a.weekNumber : a.weekNumber - b.weekNumber)).map(w => <Row key={w.weekNumber} title={`📁  ${w.weekNumber}주차`} subtitle={`${shortDate(w.weekStartDate)}–${shortDate(w.weekEndDate)} · ${w.photoCount ? `사진 ${w.photoCount}장` : '기록 없음'}${w.summaryStatus === 'completed' ? ' · 요약 완료' : ''}`} onClick={() => go({ page: 'week', courseId, week: w.weekNumber })} />)}
  </div>;
}
function PhotoStrip({ detail, onPhoto, all }: { detail: WeekDetail; onPhoto: (p: Photo) => void; all: () => void }) {
  return <section className="page-stack compact">
    <div className="split"><strong>원본 사진 {detail.photoCount}장</strong><button className="text-link" onClick={all}>전체 보기 ›</button></div>
    {detail.photos.length ? <div className="photo-strip">{detail.photos.map((p, i) => <div key={p.id}><PhotoTile src={imageUrl(p.imageUrl)} label={photoLabel(i)} onClick={() => onPhoto(p)} /><small>{photoTime(p.capturedAt)}</small></div>)}</div> : <Empty>이 주차에는 사진이 없어요.</Empty>}
  </section>;
}
export function WeekPage({ courseId, week }: { courseId: string; week: number }) {
  const { go, back } = useApp();
  // Poll while OCR runs so results appear without leaving the page (spec §7.4).
  const detail = useResource(() => get<WeekDetail>(`/courses/${courseId}/weeks/${week}`), [courseId, week], { pollWhile: hasRunningAnalysis });
  const [tab, setTab] = useState<MaterialType>('full_text');
  const [exportOpen, setExportOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const action = useAction();
  const d = detail.data;
  const openPhoto = (p: Photo) => go({ page: 'photo', photoId: p.id, courseId, week });
  return <div className="page-stack">
    <Heading title={`${week}주차 수업 기록`} back={back} subtitle={d && `${d.courseName} · ${shortDate(d.weekStartDate)}–${shortDate(d.weekEndDate)} · 사진 ${d.photoCount}장`} />
    <ErrorNotice message={detail.error || action.error} />
    {detail.loading && <p className="muted">불러오는 중이에요.</p>}
    {d && <>
      <PhotoStrip detail={d} onPhoto={openPhoto} all={() => go({ page: 'photos', courseId, week })} />
      <Segments value={tab} onChange={setTab} options={[{ value: 'full_text', label: '전체 텍스트' }, { value: 'summary', label: '통합 요약' }]} />
      {tab === 'full_text' ? <>
        {!d.photos.length && <Empty>사진을 추가하면 추출 텍스트를 볼 수 있어요.</Empty>}
        {d.photos.map((p, i) => <article className="text-block" key={p.id}>
          <button className="text-link strong" onClick={() => openPhoto(p)}>{photoLabel(i)} · {photoTime(p.capturedAt)} · 원본 확인 ›</button>
          <p className="prewrap">{p.rawText || (p.analysisStatus === 'processing' ? '분석 중이에요.' : p.analysisStatus === 'failed' ? '분석에 실패했어요.' : '아직 분석된 텍스트가 없어요.')}</p>
          {p.analysisStatus !== 'completed' && p.analysisStatus !== 'processing' && <Button variant="ghost" disabled={action.busy} onClick={() => void action.run(async () => { await post('/photos/' + p.id + '/analysis/retry'); detail.refresh(); })}>분석 재시도</Button>}
        </article>)}
        {!!d.photos.length && <><Notice>OCR 결과는 원본과 다를 수 있어요.</Notice><Button variant="secondary" onClick={() => setEditing(true)}>텍스트 수정</Button></>}
      </> : <>
        {d.summary.status === 'stale' && <Notice>새 자료가 추가됐어요. 요약을 갱신해 주세요.</Notice>}
        {d.summary.text ? <article className="text-block prewrap">{d.summary.text}</article> : <Empty>아직 생성된 통합 요약이 없어요.</Empty>}
        {summaryAvailability(d).reason && <Notice>{summaryAvailability(d).reason}</Notice>}
        <Button variant="secondary" disabled={action.busy || !summaryAvailability(d).canGenerate || (d.summary.status === 'completed' && !!d.summary.text)} onClick={() => void action.run(async () => {
          try { await post(`/courses/${courseId}/weeks/${week}/summary`); }
          finally { detail.refresh(); } // SUMMARY_STALE/NOT_READY also mean the page data is out of date
        })}>{action.busy ? '요약 생성 중…' : d.summary.status === 'completed' && d.summary.text ? '최신 요약이에요' : d.summary.text ? '통합 요약 갱신' : '통합 요약 생성'}</Button>
      </>}
      <div className="sticky-action"><Button disabled={!d.photos.length} onClick={() => setExportOpen(true)}>학습 자료 내보내기</Button></div>
      {exportOpen && <ExportSheet detail={d} initial={tab} close={() => setExportOpen(false)} />}
      {editing && <Sheet title="텍스트 수정" close={() => setEditing(false)}>
        {d.photos.map((p, i) => <Row key={p.id} title={photoLabel(i)} subtitle={p.rawText || '텍스트 입력'} onClick={() => { setEditing(false); openPhoto(p); }} />)}
      </Sheet>}
    </>}
  </div>;
}
export function PhotosPage({ courseId, week }: { courseId: string; week: number }) {
  const { back, go } = useApp();
  const d = useResource(() => get<WeekDetail>(`/courses/${courseId}/weeks/${week}`), [courseId, week]);
  return <div className="page-stack"><Heading title={`${week}주차 원본 사진`} back={back} subtitle={d.data && `${d.data.courseName} · 사진 ${d.data.photoCount}장`} />
    <ErrorNotice message={d.error} />
    {d.data?.photos.length === 0 && <Empty>저장된 사진이 없어요.</Empty>}
    <div className="photo-grid">{d.data?.photos.map((p, i) => <div key={p.id}><PhotoTile src={imageUrl(p.imageUrl)} label={photoLabel(i)} onClick={() => go({ page: 'photo', photoId: p.id, courseId, week })} /><small>{photoTime(p.capturedAt)} · {{ completed: '분석 완료', processing: '분석 중', failed: '분석 실패', pending: '분석 대기' }[p.analysisStatus]}</small></div>)}</div>
    <Button variant="secondary" onClick={back}>학습 자료로 돌아가기</Button>
  </div>;
}
export function PhotoPage({ photoId, courseId, week }: { photoId: string; courseId?: string; week?: number }) {
  const { back, go, notify } = useApp(); const action = useAction();
  const p = useResource(() => get<Photo>('/photos/' + photoId), [photoId], { pollWhile: photo => photo.analysisStatus === 'processing' });
  const d = useResource(() => courseId && week ? get<WeekDetail>(`/courses/${courseId}/weeks/${week}`) : Promise.resolve(null), [courseId, week]);
  const [text, setText] = useState(''); const [mode, setMode] = useState<'edit' | 'move' | null>(null);
  const [target, setTarget] = useState(''); const [targetWeek, setTargetWeek] = useState(1);
  const { semester } = useApp();
  const courses = useResource(() => semester ? get<CourseDetail[]>('/semesters/' + semester.id + '/courses') : Promise.resolve([]), [semester?.id]);
  const weeks = useResource(() => target ? get<Week[]>('/courses/' + target + '/weeks') : Promise.resolve([]), [target]);
  const index = d.data?.photos.findIndex(x => x.id === photoId) ?? -1;
  function navigate(offset: number) {
    const next = d.data?.photos[index + offset]; if (next) go({ page: 'photo', photoId: next.id, courseId, week });
  }
  function saveText(e: FormEvent) {
    e.preventDefault(); void action.run(async () => { await patch('/photos/' + photoId + '/analysis', { rawText: text }); setMode(null); p.refresh(); notify('텍스트를 저장했어요.'); });
  }
  return <div className="page-stack">
    <Heading title="사진 상세" back={back} subtitle={p.data && `${p.data.weekNumber}주차 · ${photoTime(p.data.capturedAt)}`} />
    <ErrorNotice message={p.error || action.error} />
    {p.data && <>
      <img className="detail-image" src={imageUrl(p.data.imageUrl)} alt="원본 판서 사진" />
      {index >= 0 && <div className="split"><Button variant="secondary" disabled={index === 0} onClick={() => navigate(-1)}>‹ 이전</Button><small>{index + 1} / {d.data?.photos.length}</small><Button variant="secondary" disabled={index === (d.data?.photos.length || 0) - 1} onClick={() => navigate(1)}>다음 ›</Button></div>}
      <h3>추출 텍스트</h3><p className="prewrap">{p.data.rawText || (p.data.analysisStatus === 'processing' ? '분석 중이에요.' : p.data.analysisStatus === 'failed' ? '분석에 실패했어요.' : '아직 분석된 텍스트가 없어요.')}</p>
      {(p.data.analysisStatus === 'failed' || p.data.analysisStatus === 'pending') && <Button variant="ghost" disabled={action.busy} onClick={() => void action.run(async () => { await post('/photos/' + photoId + '/analysis/retry'); p.refresh(); })}>분석 재시도</Button>}
      <Button variant="secondary" onClick={() => { setText(p.data?.rawText || ''); setMode('edit'); }}>텍스트 수정</Button>
      <Button variant="secondary" onClick={() => go({ page: 'week', courseId: p.data?.courseId, week: p.data?.weekNumber })}>해당 주차 기록 보기</Button>
      <Button variant="secondary" onClick={() => { setTarget(p.data!.courseId); setTargetWeek(p.data!.weekNumber); setMode('move'); }}>과목·주차 변경</Button>
      <Button variant="danger" disabled={action.busy} onClick={() => { if (confirm('이 사진을 삭제할까요?')) void action.run(async () => { await remove('/photos/' + photoId); notify('사진을 삭제했어요.'); back(); }); }}>사진 삭제</Button>
      {mode === 'edit' && <Sheet title="텍스트 수정" close={() => setMode(null)}><form className="page-stack" onSubmit={saveText}><Field label="추출 텍스트"><textarea rows={8} value={text} onChange={e => setText(e.target.value)} /></Field><Button type="submit" disabled={action.busy}>저장</Button></form></Sheet>}
      {mode === 'move' && <Sheet title="과목·주차 변경" close={() => setMode(null)}>
        <Field label="과목"><select value={target} onChange={e => { setTarget(e.target.value); setTargetWeek(1); }}>{courses.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="주차"><select value={targetWeek} onChange={e => setTargetWeek(Number(e.target.value))}>{weeks.data?.map(w => <option key={w.weekNumber} value={w.weekNumber}>{w.weekNumber}주차</option>)}</select></Field>
        <Button disabled={action.busy || !weeks.data?.length} onClick={() => void action.run(async () => { await patch('/photos/' + photoId, { courseId: target, weekNumber: targetWeek }); setMode(null); p.refresh(); d.refresh(); notify('사진 위치를 변경했어요.'); })}>변경 저장</Button>
      </Sheet>}
    </>}
  </div>;
}
function ExportSheet({ detail, initial, close }: { detail: WeekDetail; initial: MaterialType; close: () => void }) {
  const { settings, notify } = useApp();
  const [options, setOptions] = useState<ExportOptions>({ material: initial, method: settings.defaultExportMethod, metadata: true, purpose: 'exam', custom: '' });
  const [expanded, setExpanded] = useState(false); const action = useAction();
  const content = formatExport(detail, options);
  const readiness = exportReadiness(detail, options.material);
  const ready = readiness.ready;
  const filename = exportFileName(detail, options.material);
  const notice = !readiness.ready ? readiness.reason : readiness.stale ? STALE_SUMMARY : readiness.missing ? missingNotice(readiness.missing) : '';
  const methodOptions: { value: ExportMethod; label: string }[] = [{ value: 'copy', label: '텍스트 복사' }, { value: 'txt', label: 'TXT 파일' }, { value: 'ai_prompt', label: 'AI 프롬프트' }];
  const purposeOptions: { value: Purpose; label: string }[] = [{ value: 'review', label: '복습' }, { value: 'exam', label: '시험 대비' }, { value: 'quiz', label: '예상 문제' }, { value: 'custom', label: '직접 입력' }];
  return <Sheet title="학습 자료 내보내기" close={close}>
    <p className="muted">{detail.courseName} · {detail.weekNumber}주차 · 사진 {detail.photoCount}장</p>
    <h3>내보낼 자료</h3>
    <Segments value={options.material} onChange={material => setOptions({ ...options, material })} options={[{ value: 'full_text', label: '전체 텍스트' }, { value: 'summary', label: '통합 요약본' }]} />
    <h3>내보내기 방식</h3>
    <Segments value={options.method} onChange={method => setOptions({ ...options, method })} options={methodOptions} />
    <small className="muted">기본 설정: {methodOptions.find(m => m.value === settings.defaultExportMethod)?.label} · 다른 방식 선택 가능</small>
    {options.method === 'ai_prompt' ? <>
      <h3>학습 목적</h3>
      <Segments value={options.purpose} onChange={purpose => setOptions({ ...options, purpose })} options={purposeOptions} />
      {options.purpose === 'custom' && <Field label="학습 요청"><textarea value={options.custom} onChange={e => setOptions({ ...options, custom: e.target.value })} placeholder="원하는 요청을 입력해 주세요." /></Field>}
    </> : <label className="check"><input type="checkbox" checked={options.metadata} onChange={e => setOptions({ ...options, metadata: e.target.checked })} /> 과목명 · 주차 · 촬영 일시 포함</label>}
    <button className="text-link strong" onClick={() => setExpanded(!expanded)}>미리보기　{expanded ? '⌃ 접기' : '⌄ 펼쳐보기'}</button>
    {expanded ? <textarea className="preview" readOnly rows={9} value={content} aria-label="내보내기 미리보기" /> : <div className="preview preview-clamp">{content}</div>}
    {notice && <Notice>{notice}</Notice>}
    <ErrorNotice message={action.error} />
    <Button disabled={!ready || action.busy} onClick={() => void action.run(async () => {
      if (options.method === 'txt') downloadText(content, filename);
      else {
        // On failure keep the sheet open with the preview expanded so the text can be selected by hand.
        try { await copyText(content); } catch (e) { setExpanded(true); throw e; }
      }
      notify(options.method === 'txt' ? 'TXT 파일을 저장했어요.' : '클립보드에 복사했어요.'); close();
    })}>{options.method === 'txt' ? 'TXT 파일 다운로드' : options.method === 'ai_prompt' ? 'AI 프롬프트 복사' : '텍스트 복사'}</Button>
    {options.method === 'ai_prompt' && <small className="muted">ChatGPT · Gemini · Claude에 직접 붙여넣어 주세요.</small>}
  </Sheet>;
}
