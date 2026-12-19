import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, ErrorNotice, Field, Notice, Sheet } from '../components/ui';
import { get, imageUrl, upload } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useAction, useResource } from '../lib/hooks';

import { weekdays, type Course, type CurrentClass, type Photo, type Week } from '../lib/types';

export function CameraPage() {
  const { semester, notify, go, toast } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [cameraState, setCameraState] = useState<'idle' | 'ready' | 'denied'>('idle');
  const [current, setCurrent] = useState<CurrentClass>();
  const [classError, setClassError] = useState('');
  const [manual, setManual] = useState<{ courseId: string; week: number } | null>(null);
  const [sheet, setSheet] = useState<'select' | 'recent' | null>(null);
  const [courseId, setCourseId] = useState('');
  const [week, setWeek] = useState(1);
  const [revision, setRevision] = useState(0);
  const [recent, setRecent] = useState<Photo | null>(null);
  const [manualCount, setManualCount] = useState(0);
  const [retry, setRetry] = useState<{ file: Blob; id: string; at: string } | null>(null);
  const action = useAction();
  const courses = useResource(() => semester ? get<Course[]>('/semesters/' + semester.id + '/courses') : Promise.resolve([]), [semester?.id]);
  const weeks = useResource(() => courseId ? get<Week[]>('/courses/' + courseId + '/weeks') : Promise.resolve([]), [courseId]);
  const refreshClass = useCallback(async () => {
    if (!semester) return;
    try {
      const result = await get<CurrentClass>('/semesters/' + semester.id + '/current-class?at=' + encodeURIComponent(new Date().toISOString()));
      setCurrent(result); setClassError('');
    } catch (e) { setClassError(e instanceof Error ? e.message : '수업 정보를 불러오지 못했어요.'); }
  }, [semester]);
  useEffect(() => {
    void refreshClass(); const timer = setInterval(() => void refreshClass(), 30000);
    return () => clearInterval(timer);
  }, [refreshClass]);
  useEffect(() => {
    if (!semester) return;
    let active = true;
    get<Photo[]>('/semesters/' + semester.id + '/photos').then(p => { if (active) setRecent(p.find(x => x.source === 'camera') || null); }).catch(() => {});
    return () => { active = false; };
  }, [semester, revision]);
  useEffect(() => () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; }, []);
  async function enableCamera() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
      stream.current?.getTracks().forEach(t => t.stop());
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      stream.current = media; setCameraState('ready');
      if (video.current) { video.current.srcObject = media; void video.current.play().catch(() => {}); }
    } catch { setCameraState('denied'); }
  }
  const auto = current?.status === 'matched' ? current : null;
  const selectedId = manual?.courseId || auto?.course.id;
  const selectedWeek = manual?.week || auto?.weekNumber;
  const selectedName = courses.data?.find(c => c.id === selectedId)?.name || auto?.course.name;
  function openSelection() {
    setCourseId(selectedId || courses.data?.[0]?.id || '');
    setWeek(selectedWeek || (current?.status === 'needs_manual_selection' ? current.suggestedWeekNumber : null) || 1);
    setSheet('select');
  }
  async function savePhoto(file: Blob, id: string = crypto.randomUUID(), at = new Date().toISOString()) {
    if (!semester || !selectedId || !selectedWeek) return;
    await action.run(async () => {
      setRetry({ file, id, at });
      const form = new FormData();
      form.append('file', file, file.type === 'image/png' ? 'capture.png' : 'capture.jpg');
      for (const [k, v] of Object.entries({ semesterId: semester.id, source: 'camera', classification: manual ? 'manual' : 'automatic', courseId: selectedId, weekNumber: String(selectedWeek), capturedAt: at, clientRequestId: id })) form.append(k, v);
      const photo = await upload<Photo>(form);
      setRecent(photo); setRetry(null); setRevision(n => n + 1);
      if (manual) setManualCount(n => n + 1);
      else void refreshClass();
      notify(`${selectedName} · ${selectedWeek}주차에 저장했어요.`);
    });
  }
  function shutter() {
    if (cameraState !== 'ready' || !video.current?.videoWidth) { void enableCamera(); return; }
    const canvas = document.createElement('canvas');
    canvas.width = video.current.videoWidth; canvas.height = video.current.videoHeight;
    canvas.getContext('2d')?.drawImage(video.current, 0, 0);
    canvas.toBlob(blob => { if (blob) void savePhoto(blob); else notify('촬영하지 못했어요. 다시 시도해 주세요.'); }, 'image/jpeg', 0.92);
  }
  if (!semester) return <Notice>먼저 학기와 시간표를 등록해 주세요.</Notice>;
  const count = manual ? manualCount : auto?.sessionPhotoCount || 0;
  return <div className="camera-layout">
    <ErrorNotice message={classError || action.error} />
    <div className="camera-class">
      <small>{selectedId ? manual ? '이번 촬영 · 직접 지정' : '시간표 자동 인식 · 저장할 수업' : '현재 등록된 수업 없음'}</small>
      <button onClick={openSelection}>{selectedId ? `${selectedName} · ${selectedWeek}주차   변경 ›` : '저장할 과목 선택 ›'}</button>
      {auto && !manual && <small>{weekdays[auto.schedule.weekday - 1]} {auto.schedule.startTime}–{auto.schedule.endTime}</small>}
    </div>
    <div className="camera-preview">
      {toast && <div className="camera-toast" role="status">✓　{toast}<small>계속해서 촬영할 수 있어요.</small></div>}
      <video ref={video} autoPlay muted playsInline className={cameraState === 'ready' ? 'live-video' : 'hidden'} />
      {cameraState !== 'ready' && <div className="camera-placeholder">
        {cameraState === 'denied' ? <><strong>카메라 권한이 필요해요.</strong><span>브라우저 설정에서 카메라 접근을 허용해 주세요.</span><Button variant="secondary" onClick={() => void enableCamera()}>다시 허용</Button></> : <><span>실시간 카메라<br />판서 영역</span><Button variant="secondary" onClick={() => void enableCamera()}>카메라 켜기</Button></>}
      </div>}
    </div>
    <p className="camera-hint">{selectedId ? '셔터를 누르면 자동 저장돼요.' : '촬영하기 전에 저장할 과목을 선택해 주세요.'}</p>
    {retry && !action.busy && <Button variant="secondary" onClick={() => void savePhoto(retry.file, retry.id, retry.at)}>저장 다시 시도</Button>}
    <div className="camera-controls">
      <button className="recent-button" onClick={() => setSheet('recent')}><span>{recent ? <img src={imageUrl(recent.imageUrl)} alt="최근 촬영" /> : '최근 기록'}</span><small>최근 촬영</small></button>
      <button className="shutter" aria-label="촬영 및 자동 저장" disabled={!selectedId || action.busy} onClick={shutter}><span /></button>
      <div className="count"><strong>{count}장</strong><small>이번 수업</small></div>
    </div>
    <input ref={fileInput} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e => {
      const file = e.target.files?.[0]; if (file && selectedId) void savePhoto(file); e.target.value = '';
    }} />
    {cameraState !== 'ready' && <button className="text-link camera-file" disabled={!selectedId || action.busy} onClick={() => fileInput.current?.click()}>기기 카메라로 촬영하기</button>}
    {sheet === 'select' && <Sheet title="저장할 수업 선택" close={() => setSheet(null)}>
      <p className="muted">이번 촬영에서 사용할 과목을 한 번만 지정해요.</p>
      <Field label="과목"><select value={courseId} onChange={e => { setCourseId(e.target.value); setWeek(1); }}>{!courses.data?.length && <option value="">등록된 과목 없음</option>}{courses.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="주차"><select value={week} onChange={e => setWeek(Number(e.target.value))}>{weeks.data?.map(w => <option key={w.weekNumber} value={w.weekNumber}>{w.weekNumber}주차</option>)}</select></Field>
      <Button disabled={!courseId || !weeks.data?.length} onClick={() => { setManual({ courseId, week }); setManualCount(0); setSheet(null); }}>이번 촬영에 적용</Button>
    </Sheet>}
    {sheet === 'recent' && <Sheet title="최근 촬영" close={() => setSheet(null)}>
      {recent ? <><img className="detail-image" src={imageUrl(recent.imageUrl)} alt="최근 촬영 원본" /><Button onClick={() => { setSheet(null); go({ page: 'photo', photoId: recent.id, courseId: recent.courseId, week: recent.weekNumber }); }}>사진 상세 보기</Button></> : <p className="muted">아직 촬영한 사진이 없어요.</p>}
    </Sheet>}
  </div>;
}
