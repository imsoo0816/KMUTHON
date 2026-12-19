import { useEffect, useRef, useState } from 'react';
import { Button, ErrorNotice, Field, Heading, Notice } from '../components/ui';
import { Dropdown } from '../components/Dropdown';
import { upload } from '../lib/api';
import { useApp } from '../lib/app-context';
import { dateInZone, photoTime, weekForDate } from '../lib/dates';
import { captureDate } from '../lib/exif';
import { useAction, useResource } from '../lib/hooks';
import { get } from '../lib/api';
import { createId } from '../lib/id';
import { resultMessage, uploadEach } from '../lib/importer';
import type { Course, Photo, Week } from '../lib/types';

interface Item { id: string; file: File; url: string; capturedAt: string | null; week: number; saved: boolean; error?: string }
export function ImportPage({ courseId }: { courseId: string; confirm?: boolean }) {
  const { semester, back, notify, reset, go } = useApp();
  const [items, setItems] = useState<Item[]>([]); const urls = useRef<string[]>([]);
  const [stage, setStage] = useState<'select' | 'confirm'>('select');
  const [reading, setReading] = useState(false); const action = useAction();
  const course = useResource(() => get<Course>('/courses/' + courseId), [courseId]);
  const weeks = useResource(() => get<Week[]>('/courses/' + courseId + '/weeks'), [courseId]);
  useEffect(() => () => urls.current.forEach(url => URL.revokeObjectURL(url)), []);
  async function select(files: FileList | null) {
    if (!files || !semester) return;
    setReading(true);
    try {
      const selected = Array.from(files).filter(f => ['image/jpeg','image/png','image/webp'].includes(f.type) && f.size <= 10 * 1024 * 1024);
      const next = await Promise.all(selected.map(async file => {
        const capturedAt = await captureDate(file, semester.timezone);
        const week = capturedAt ? weekForDate(semester, dateInZone(new Date(capturedAt), semester.timezone)) || 0 : 0;
        const url = URL.createObjectURL(file); urls.current.push(url);
        return { id: createId(), file, url, capturedAt, week, saved: false };
      }));
      setItems(old => [...old, ...next]);
      if (selected.length !== files.length) notify('JPEG·PNG·WebP 10MB 이하 사진만 선택돼요.');
    } finally { setReading(false); }
  }
  async function save() {
    if (!semester) return;
    await action.run(async () => {
      const pending = items.filter(i => !i.saved);
      if (pending.some(i => !i.week)) throw new Error('모든 사진의 주차를 선택해 주세요.');
      // Every photo is tried; a failure does not stop the rest, and saved photos are not sent again.
      const results = await uploadEach(pending, item => {
        const form = new FormData();
        form.append('file', item.file);
        // The week is recommended from the capture date unless the user changed it (spec §5 classification).
        const suggested = item.capturedAt ? weekForDate(semester, dateInZone(new Date(item.capturedAt), semester.timezone)) : null;
        for (const [k, v] of Object.entries({ semesterId: semester.id, courseId, weekNumber: String(item.week), source: 'gallery', classification: suggested === item.week ? 'automatic' : 'manual', clientRequestId: item.id })) form.append(k, v);
        if (item.capturedAt) form.append('capturedAt', item.capturedAt);
        return upload<Photo>(form);
      }, result => setItems(old => old.map(i => i.id === result.id ? { ...i, saved: result.ok, error: result.error } : i)));
      notify(resultMessage(results));
      if (results.some(r => !r.ok)) return;
      // Return to the course detail and reload its aggregates.
      reset({ page: 'archive' }); go({ page: 'course', courseId });
    });
  }
  return <div className="page-stack">
    <Heading title={stage === 'select' ? '사진 선택' : '추가할 사진 확인'} back={stage === 'confirm' ? () => setStage('select') : back} subtitle={`${course.data?.name || '과목'}에 추가 · 여러 장 선택 가능`} />
    <ErrorNotice message={course.error || weeks.error || action.error} />
    {stage === 'select' ? <>
      <Field label="기기 갤러리"><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={reading} onChange={e => { void select(e.target.files); e.target.value = ''; }} /></Field>
      <div className="photo-grid">{items.map((i, n) => <div key={i.id}><img className="import-thumb" src={i.url} alt={i.file.name} /><button className="text-link" onClick={() => setItems(old => old.filter(x => x.id !== i.id))}>사진 {n + 1} 제외</button></div>)}</div>
      <Button disabled={!items.length || reading} onClick={() => setStage('confirm')}>사진 {items.length}장 확인</Button>
    </> : <>
      <Notice>촬영 날짜로 주차를 추천해요. 날짜를 확인할 수 없는 사진은 직접 선택해 주세요.</Notice>
      {items.map((i, n) => <div className="import-row" key={i.id}><img className="import-thumb" src={i.url} alt={i.file.name} />
        <Field label={`사진 ${n + 1} · ${photoTime(i.capturedAt)}`}><Dropdown variant="field" label={`사진 ${n + 1} 주차`} value={i.week} disabled={i.saved} onChange={week => setItems(old => old.map(x => x.id === i.id ? { ...x, week } : x))}
          options={[{ value: 0, label: '주차 선택' }, ...(weeks.data || []).map(w => ({ value: w.weekNumber, label: `${w.weekNumber}주차` }))]} /></Field>{i.saved && <small>저장 완료</small>}{i.error && <small className="error" role="alert">{i.error}</small>}
      </div>)}
      <Button disabled={action.busy || !items.length || items.some(i => !i.week)} onClick={() => void save()}>{action.busy ? '저장 중…' : items.some(i => i.error) ? `실패한 ${items.filter(i => !i.saved).length}장 다시 저장` : `${course.data?.name || '과목'}에 ${items.filter(i => !i.saved).length}장 저장`}</Button>
    </>}
  </div>;
}
