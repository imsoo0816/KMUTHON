import { useEffect, useRef, useState } from 'react';
import { DetailTopBar } from '../components/ArchiveDetail';
import { ErrorNotice } from '../components/ui';
import { get, post, request } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useAction, useResource } from '../lib/hooks';
import type { Course, CourseDetail } from '../lib/types';

type Slot = { weekday: number; startTime: string; endTime: string };
type DraftCourse = { name: string; schedules: Slot[] };
type Analysis = { courses: DraftCourse[]; unreadableNotes: string[] };

const days = ['월', '화', '수', '목', '금', '토', '일'];
// Pastel fills from the design, handed out by course name so a course keeps its color on every screen.
const palette = ['#e6d7f0', '#d7ece9', '#f7e7bb', '#d8e7d1', '#dbe6f3', '#f4d6cf', '#f2e0cc', '#d9dcf2', '#efd9e4', '#e2e8c8'];
const dotPalette = ['#d9c3ea', '#c3e2dd', '#f3d892', '#c5dcbb', '#c6d7ec', '#efc3b8', '#ebcca9', '#c3c8ea', '#e7c3d5', '#d2dcab'];
function colorIndex(names: string[]) {
  const sorted = [...new Set(names)].sort((a, b) => a.localeCompare(b, 'ko'));
  return (name: string) => Math.max(0, sorted.indexOf(name)) % palette.length;
}
// Break long course names where a reader would: before a common subject suffix (선형/대수학, 암호학/개론).
const suffixes = ['대수학', '개론', '수학', '이해', '공학', '원론', '입문', '실습', '세미나', '설계', '분석', '통계'];
function BlockName({ name }: { name: string }) {
  return <>{name.split(' ').map((word, i) => {
    const suffix = suffixes.find(x => word.endsWith(x) && word.length - x.length >= 2);
    return <span key={i}>{i > 0 && ' '}{suffix ? <>{word.slice(0, -suffix.length)}<wbr />{suffix}</> : word}</span>;
  })}</>;
}
const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

function ImagePlusIcon({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7" /><path d="M16 5h6" /><path d="M19 2v6" />
    <circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </svg>;
}

/** Weekly grid of the registered timetable. Hours cover 9–17 and grow to fit earlier or later classes. */
function WeekGrid({ courses }: { courses: CourseDetail[] }) {
  const slots = courses.flatMap(c => c.schedules.map(s => ({ ...s, name: c.name })));
  const color = colorIndex(courses.map(c => c.name));
  // An all-day slot (the demo's 00:00–23:59) should not stretch the grid to 24 hours; it is clamped instead.
  const regular = slots.filter(s => minutes(s.endTime) - minutes(s.startTime) < 12 * 60);
  const first = Math.min(9, ...regular.map(s => Math.floor(minutes(s.startTime) / 60)));
  const last = Math.max(17, ...regular.map(s => Math.ceil(minutes(s.endTime) / 60)));
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const top = (t: number) => Math.min(Math.max(t - first * 60, 0), (last - first) * 60) / 60;
  return <div className="tt-grid" style={{ ['--tt-hours' as string]: last - first }}>
    <div className="tt-days" aria-hidden="true">{days.map(d => <span key={d}>{d}</span>)}</div>
    <div className="tt-body">
      {hours.map(h => <span key={h} className="tt-hour" style={{ top: `calc(${h - first} * var(--tt-row))` }}>{h}:00</span>)}
      <div className="tt-cells" aria-hidden="true" />
      {slots.map((s, i) => {
        const start = top(minutes(s.startTime)); const end = top(minutes(s.endTime));
        const clamped = minutes(s.endTime) - minutes(s.startTime) >= 12 * 60;
        return <div key={i} className={`tt-block ${clamped ? 'tt-block--long' : ''}`} style={{
          left: `calc(${s.weekday - 1} * var(--tt-col) + 1.5px)`, top: `calc(${start} * var(--tt-row) + 1.5px)`,
          height: `calc(${end - start} * var(--tt-row) - 3px)`, background: palette[color(s.name)],
        }} title={`${s.name} ${days[s.weekday - 1]} ${s.startTime}–${s.endTime}`}>
          <strong><BlockName name={s.name} /></strong>{clamped && <small>{s.startTime}<br />~{s.endTime}</small>}
        </div>;
      })}
    </div>
  </div>;
}

/** 시간표 관리: the registered timetable as a weekly grid, with a button to upload a new one. */
export function TimetableManage() {
  const { semester, back, go } = useApp();
  const courses = useResource(async () => {
    if (!semester) return [];
    const list = await get<Course[]>('/semesters/' + semester.id + '/courses');
    return Promise.all(list.map(c => get<CourseDetail>('/courses/' + c.id)));
  }, [semester?.id]);
  const active = courses.data?.filter(c => c.schedules.length) || [];
  return <div className="detail-page">
    <div className="detail-scroll detail-scroll--fade">
      <DetailTopBar title="" onBack={back} />
      <header className="import-heading tt-heading">
        <h1>시간표 관리</h1>
        <p>등록된 시간표를 기준으로 수업 자료를 자동 분류해요.</p>
      </header>
      <ErrorNotice message={courses.error} />
      <section className="tt-card" aria-label="등록된 시간표">
        <div className="tt-card-head"><h2>{semester?.name || '이번 학기'}</h2><span>{active.length}과목</span></div>
        {courses.loading ? <p className="tt-empty">불러오는 중이에요.</p> : <WeekGrid courses={active} />}
      </section>
    </div>
    <div className="detail-footer detail-footer--fade">
      <button type="button" className="export-button" onClick={() => go({ page: 'timetable-upload' })}><ImagePlusIcon />새 시간표 업로드</button>
    </div>
  </div>;
}

const accepted = ['image/jpeg', 'image/png', 'image/webp'];

/** 시간표 등록 → 시간표 확인: upload a timetable capture, review what was read, then register it. */
export function TimetableUpload() {
  const { semester, back, reload, notify } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState<Analysis | null>(null);
  const action = useAction();
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function pick(files: FileList | null) {
    const next = Array.from(files || [])[0];
    if (!next) return;
    if (!accepted.includes(next.type) || next.size > 10 * 1024 * 1024) { action.setError('10MB 이하의 JPEG, PNG, WebP 이미지를 선택해 주세요.'); return; }
    action.setError(''); setFile(next);
  }
  function analyze() {
    if (!semester || !file) return;
    void action.run(async () => {
      const form = new FormData(); form.append('file', file);
      const analysis = await request<Analysis>('/semesters/' + semester.id + '/timetable/analysis', { method: 'POST', body: form });
      if (!analysis.courses.length) throw new Error('시간표에서 수업을 찾지 못했어요. 다른 이미지를 올려 주세요.');
      setResult(analysis);
    });
  }
  function register() {
    if (!semester || !result) return;
    void action.run(async () => {
      await post('/semesters/' + semester.id + '/timetable/confirm', { courses: result.courses });
      await reload(); notify('시간표를 등록했어요.'); back();
    });
  }
  function reupload() { setResult(null); setFile(null); action.setError(''); input.current?.click(); }
  const color = colorIndex(result?.courses.map(c => c.name) || []);

  if (result) return <div className="detail-page">
    <div className="detail-scroll detail-scroll--fade tt-confirm-scroll">
      <DetailTopBar title="" onBack={() => { setResult(null); action.setError(''); }} />
      <header className="import-heading tt-heading">
        <h1>시간표 확인</h1>
        <p>인식된 수업 정보가 맞는지 확인해 주세요.</p>
      </header>
      <ul className="tt-list">
        {result.courses.map(c => {
          const groups = new Map<string, number[]>();
          for (const s of [...c.schedules].sort((a, b) => a.weekday - b.weekday)) {
            const key = `${s.startTime}–${s.endTime}`; groups.set(key, [...(groups.get(key) || []), s.weekday]);
          }
          return <li key={c.name} className="tt-item">
            <i style={{ background: dotPalette[color(c.name)] }} aria-hidden="true" />
            <span><strong>{c.name}</strong>
              {[...groups].map(([time, wd]) => <small key={time}>{wd.map(d => days[d - 1]).join(', ')} · {time}</small>)}</span>
          </li>;
        })}
      </ul>
      {result.unreadableNotes.length > 0 && <div className="tt-notes"><strong>확인이 필요한 내용</strong>{result.unreadableNotes.map(n => <p key={n}>{n}</p>)}</div>}
      <ErrorNotice message={action.error} />
    </div>
    <div className="detail-footer detail-footer--fade tt-footer">
      <button type="button" className="tt-outline-button" disabled={action.busy} onClick={reupload}>다시 업로드</button>
      <button type="button" className="export-button" disabled={action.busy} onClick={register}>{action.busy ? '등록하는 중' : '시간표 등록하기'}</button>
    </div>
    <input ref={input} className="visually-hidden" type="file" accept={accepted.join(',')} tabIndex={-1} aria-hidden="true" onChange={e => { pick(e.target.files); e.target.value = ''; }} />
  </div>;

  return <div className="detail-page">
    <div className="detail-scroll detail-scroll--fade tt-upload-scroll">
      <DetailTopBar title="" onBack={back} />
      <header className="import-heading tt-heading">
        <h1>시간표 등록</h1>
        <p>에브리타임 시간표를 캡처해서 올려 주세요.</p>
      </header>
      <button type="button" className={`tt-drop ${preview ? 'tt-drop--filled' : ''}`} disabled={action.busy} onClick={() => input.current?.click()} aria-label={preview ? '시간표 이미지 다시 선택' : '시간표 이미지 선택'}>
        {preview ? <img src={preview} alt="선택한 시간표" /> : <><span className="tt-drop-icon"><ImagePlusIcon size={40} /></span><span>시간표 이미지 선택</span></>}
      </button>
      <ErrorNotice message={action.error} />
    </div>
    <div className="detail-footer detail-footer--fade">
      <button type="button" className="export-button" disabled={!file || action.busy} onClick={analyze}>{action.busy ? '분석하는 중' : '시간표 분석하기'}</button>
    </div>
    <input ref={input} className="visually-hidden" type="file" accept={accepted.join(',')} tabIndex={-1} aria-hidden="true" onChange={e => { pick(e.target.files); e.target.value = ''; }} />
  </div>;
}
