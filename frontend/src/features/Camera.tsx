import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button, ErrorNotice, Notice } from '../components/ui';
import { get, imageUrl, upload } from '../lib/api';
import { useApp } from '../lib/app-context';
import { DISCARD_MESSAGE, NEEDS_SELECTION_MESSAGE, localDate, msUntilClassEnd, msUntilNextClassStart, uploadFailure } from '../lib/capture';
import { useAction, useResource } from '../lib/hooks';
import { createId } from '../lib/id';
import clockIcon from '../assets/camera/clock.svg';
import chevronIcon from '../assets/camera/chevron.svg';
import shutterRing from '../assets/camera/shutter-ring.svg';
import shutterButton from '../assets/camera/shutter-button.svg';
import shutterButtonPressed from '../assets/camera/shutter-button-pressed.svg';

import { CameraSaveToast, type SaveStatus } from '../components/CameraSaveToast';
import { weekdays, type Course, type CourseDetail, type CurrentClass, type Photo } from '../lib/types';
import { weekForDate } from '../lib/dates';
import { CourseSelectSheet } from '../components/CourseSelectSheet';

interface Shot { file: Blob; id: string; at: string }
/** Where to save. null lets the server classify by the capture time. */
interface Target { courseId: string; week: number; manual: boolean }
/** How long the "저장되었습니다" notice stays, long enough to tap "보러가기". */
const SAVED_NOTICE_MS = 7000;
function classLabel(name: string, week: number) { return name ? `${name} / ${week}주차` : `${week}주차`; }

export function CameraPage() {
  const { semester, notify, reset, go } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [cameraState, setCameraState] = useState<'idle' | 'ready' | 'denied'>('idle');
  const [pressed, setPressed] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus | null>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(statusTimer.current), []);
  const [current, setCurrent] = useState<CurrentClass>();
  const [classError, setClassError] = useState('');
  // A manual selection lasts for this capture session: until the tab is left or the day changes (spec §6.3).
  const [manual, setManual] = useState<{ courseId: string; week: number; date: string } | null>(null);
  const [sheet, setSheet] = useState<'select' | null>(null);
  const [thumbnail, setThumbnail] = useState('');
  const localImage = useRef('');
  const cameraArea = useRef<HTMLDivElement>(null);
  const thumbnailArea = useRef<HTMLButtonElement>(null);
  // The photo behind the thumbnail, opened large in the gallery when the thumbnail is tapped.
  const lastPhotoId = useRef('');
  const capturing = useRef(false);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ url: string; from: DOMRect; to: DOMRect; id: string } | null>(null);
  const [captureMessage, setCaptureMessage] = useState(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const messageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const audio = useRef<AudioContext | null>(null);
  const [muted, setMuted] = useState(() => localStorage.getItem('catchup-shutter-muted') !== 'false');
  const [failures, setFailures] = useState<{ shot: Shot; target: Target | null; message: string; select: boolean }[]>([]);
  const [retrying, setRetrying] = useState<string[]>([]);
  const inFlight = useRef(new Set<string>());
  const [selectionShot, setSelectionShot] = useState<Shot | null>(null);
  useEffect(() => () => { clearTimeout(feedbackTimer.current); clearTimeout(messageTimer.current); if (localImage.current) URL.revokeObjectURL(localImage.current); void audio.current?.close(); }, []);
  const [manualCount, setManualCount] = useState(0);
  // The last shot could not be classified; save it once the user picks a course and week.
  const [awaitingSelection, setAwaitingSelection] = useState(false);
  const action = useAction();
  const courses = useResource(() => semester ? get<Course[]>('/semesters/' + semester.id + '/courses') : Promise.resolve([]), [semester?.id]);
  // The timetable: shown in the course sheet and used to catch the start of the next class.
  const courseDetails = useResource(() => courses.data ? Promise.all(courses.data.map(c => get<CourseDetail>('/courses/' + c.id))) : Promise.resolve(undefined), [courses.data?.map(c => c.id)]);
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
  // Re-check exactly when the current class ends so the header never shows a finished class.
  useEffect(() => {
    if (!semester) return;
    const ms = msUntilClassEnd(current, semester.timezone);
    if (ms === null) return;
    const timer = setTimeout(() => void refreshClass(), ms + 1000);
    return () => clearTimeout(timer);
  }, [current, semester, refreshClass]);
  // With no class on now, re-check the moment the next timetable class starts, so its course appears
  // in the header and the shutter unlocks right away instead of up to one polling interval later.
  const timetable = courseDetails.data?.flatMap(c => c.schedules);
  const timetableKey = JSON.stringify(timetable);
  useEffect(() => {
    if (!semester || !timetable || current?.status === 'matched') return;
    const ms = msUntilNextClassStart(timetable, semester.timezone);
    if (ms === null) return;
    const timer = setTimeout(() => void refreshClass(), ms + 1000);
    return () => clearTimeout(timer);
  }, [current, semester, refreshClass, timetableKey]);
  // Returning to the app (phone unlocked, tab switched) can cross a class boundary.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshClass(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshClass]);
  useEffect(() => {
    if (!semester) return;
    let active = true;
    get<Photo[]>('/semesters/' + semester.id + '/photos').then(p => { const recent = p.find(x => x.source === 'camera'); if (active && recent && !lastPhotoId.current) lastPhotoId.current = recent.id; if (active && recent && !localImage.current) setThumbnail(imageUrl(recent.thumbnailUrl || recent.imageUrl)); }).catch(() => {});
    return () => { active = false; };
  }, [semester]);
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
  function openSelection() { setSheet('select'); }
  function send(shot: Shot, target: Target | null) {
    const form = new FormData();
    form.append('file', shot.file, shot.file.type === 'image/png' ? 'capture.png' : shot.file.type === 'image/webp' ? 'capture.webp' : 'capture.jpg');
    const fields: Record<string, string> = { semesterId: semester!.id, source: 'camera', classification: target?.manual ? 'manual' : 'automatic', capturedAt: shot.at, clientRequestId: shot.id };
    if (target) { fields.courseId = target.courseId; fields.weekNumber = String(target.week); }
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    return upload<Photo>(form);
  }
  function saved(photo: Photo, target: Target | null) {
    lastPhotoId.current = photo.id;
    const name = courses.data?.find(c => c.id === photo.courseId)?.name || (auto?.course.id === photo.courseId ? auto.course.name : '');

    if (target?.manual) setManualCount(n => n + 1);
    else void refreshClass();
    // Shown on the camera as the Figma "저장 완료" notice; the app toast covers leaving the tab mid-save.
    showStatus({ kind: 'saved', label: classLabel(name, photo.weekNumber), onOpen: () => {
      reset({ page: 'archive' }); go({ page: 'course', courseId: photo.courseId }); go({ page: 'week', courseId: photo.courseId, week: photo.weekNumber });
    } }, SAVED_NOTICE_MS);
    notify(`${name ? `${name} · ` : ''}${photo.weekNumber}주차에 저장했어요.`);
  }
  function showStatus(next: SaveStatus | null, hideAfterMs?: number) {
    clearTimeout(statusTimer.current); setSaveStatus(next);
    if (hideAfterMs) statusTimer.current = setTimeout(() => setSaveStatus(null), hideAfterMs);
  }
  /** Each upload is independent; retry uses the same request id to avoid duplicate saves. */
  async function attempt(shot: Shot, target: Target | null): Promise<void> {
    if (inFlight.current.has(shot.id)) return;
    inFlight.current.add(shot.id); setRetrying(ids => [...ids, shot.id]);
    const name = target ? courses.data?.find(c => c.id === target.courseId)?.name || '' : '';
    showStatus({ kind: 'saving', label: target ? classLabel(name, target.week) : '' });
    try {
      let photo: Photo;
      try { photo = await send(shot, target); }
      catch (e) {
        if (uploadFailure(e) === 'reclassify' && target && !target.manual) {
          void refreshClass();
          photo = await send(shot, null);
        } else throw e;
      }
      setFailures(items => items.filter(item => item.shot.id !== shot.id));
      saved(photo, target);
    } catch (e) {
      showStatus(null);
      const kind = uploadFailure(e);
      const select = kind === 'select';
      if (select) void refreshClass();
      const message = select ? NEEDS_SELECTION_MESSAGE : kind === 'discard' ? DISCARD_MESSAGE : (e instanceof Error ? e.message : '저장하지 못했어요.');
      setFailures(items => [...items.filter(item => item.shot.id !== shot.id), { shot, target, message, select }]);
    } finally { inFlight.current.delete(shot.id); setRetrying(ids => ids.filter(id => id !== shot.id)); }
  }
  function savePhoto(file: Blob, id: string = createId(), at = new Date().toISOString()) {
    if (!semester) return;
    const shot = { file, id, at };
    if (manual && manual.date !== localDate(new Date(at), semester.timezone)) {
      setManual(null); setFailures(items => [...items, { shot, target: null, message: NEEDS_SELECTION_MESSAGE, select: true }]);
      void refreshClass(); return;
    }
    if (!selectedId || !selectedWeek) return;
    void attempt(shot, { courseId: selectedId, week: selectedWeek, manual: !!manual });
  }
  /**
   * The Figma course sheet has no week picker: a course is saved to this week of the semester.
   * Outside the semester, fall back to the server's suggestion or the week already in use.
   */
  function chooseCourse(courseId: string) {
    if (!semester) return;
    const week = weekForDate(semester, localDate(new Date(), semester.timezone))
      || (current?.status === 'needs_manual_selection' ? current.suggestedWeekNumber : null)
      || selectedWeek || 1;
    applySelection(courseId, week);
  }
  const closeSheet = useCallback(() => { setSheet(null); setAwaitingSelection(false); setSelectionShot(null); }, []);
  function applySelection(courseId: string, week: number) {
    if (!semester) return;
    const target = { courseId, week, manual: true };
    setManual({ courseId, week, date: localDate(new Date(), semester.timezone) }); setManualCount(0); setSheet(null);
    if (awaitingSelection && selectionShot) {
      setAwaitingSelection(false); setSelectionShot(null);
      void attempt(selectionShot, target);
    }
  }
  /** Figma "카메라 - 셔터 누를 때": red while held. While the shot uploads the shutter is gray again ("카메라 - 저장 중"). */
  function pressShutter() {
    setPressed(true);
    // The button can become disabled while held, so release on the window, not the button.
    const release = () => { setPressed(false); window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release); };
    window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
  }
  function prepareSound() {
    if (muted) return;
    try { audio.current ||= new AudioContext(); void audio.current.resume().catch(() => {}); } catch { /* audio is optional */ }
  }
  function playSound() {
    try {
      const ctx = audio.current; if (muted || !ctx || ctx.state !== 'running') return;
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'square'; osc.frequency.setValueAtTime(900, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + .055);
      gain.gain.setValueAtTime(.035, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .06);
      osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + .06);
    } catch { /* capture must continue even if sound is unavailable */ }
  }
  function shutter() {
    if (capturing.current) return;
    if (cameraState !== 'ready' || !video.current?.videoWidth) { void enableCamera(); return; }
    capturing.current = true; setCaptureBusy(true); prepareSound();
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.current.videoWidth; canvas.height = video.current.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('camera');
      context.drawImage(video.current, 0, 0);
      canvas.toBlob(blob => {
        capturing.current = false; setCaptureBusy(false);
        if (!blob) { action.setError('촬영하지 못했어요. 다시 시도해 주세요.'); return; }
        action.setError(''); playSound();
        const url = URL.createObjectURL(blob);
        if (localImage.current) URL.revokeObjectURL(localImage.current);
        localImage.current = url; setThumbnail(url);
        const from = cameraArea.current?.getBoundingClientRect(); const to = thumbnailArea.current?.getBoundingClientRect();
        if (from && to) { setFeedback({ url, from, to, id: createId() }); clearTimeout(feedbackTimer.current); feedbackTimer.current = setTimeout(() => setFeedback(null), 350); }
        setCaptureMessage(true); clearTimeout(messageTimer.current); messageTimer.current = setTimeout(() => setCaptureMessage(false), 1000);
        savePhoto(blob);
      }, 'image/jpeg', 0.92);
    } catch { capturing.current = false; setCaptureBusy(false); action.setError('촬영하지 못했어요. 다시 시도해 주세요.'); }
  }
  if (!semester) return <Notice>먼저 학기와 시간표를 등록해 주세요.</Notice>;
  const count = manual ? manualCount : auto?.sessionPhotoCount || 0;
  const badge = !selectedId ? '수업 없음' : manual ? '직접 지정' : '현재 수업';
  const time = selectedWeek ? `${selectedWeek}주차${auto && !manual ? ` ${auto.schedule.startTime}~${auto.schedule.endTime}` : ''}` : '';
  const scheduleLabel = auto && !manual ? `${weekdays[auto.schedule.weekday - 1]} ${auto.schedule.startTime}부터 ${auto.schedule.endTime}까지` : '';
  return <div className="camera-layout">
    <section className="camera-class" aria-label="저장할 수업">
      <div className="camera-class-meta">
        <span className={`camera-badge ${selectedId ? '' : 'camera-badge--empty'}`}>{badge}</span>
        {time && <span className="camera-class-time" aria-label={scheduleLabel || undefined}><img src={clockIcon} alt="" width={12.3} height={12.3} />{time}</span>}
      </div>
      <strong className="camera-class-name">{selectedId ? selectedName : '저장할 과목을 선택해 주세요'}</strong>
      <button type="button" className="camera-class-change" onClick={openSelection} aria-label={selectedId ? '저장할 수업 변경' : '저장할 수업 선택'}>
        <span>{selectedId ? '변경' : '선택'}<img src={chevronIcon} alt="" width={7} height={4} /></span>
      </button>
    </section>
    <div ref={cameraArea} className="camera-preview">
      {feedback && <div key={feedback.id} className="capture-flash" />}
      {captureMessage && <div className="capture-complete" role="status">촬영 완료 ✓</div>}
      <video ref={video} autoPlay muted playsInline className={cameraState === 'ready' ? 'live-video' : 'hidden'} />
      {cameraState !== 'ready' && <div className="camera-placeholder">
        {cameraState === 'denied'
          ? <><strong>카메라 권한이 필요해요.</strong><span>브라우저 설정에서 카메라 접근을 허용해 주세요.</span><Button variant="secondary" onClick={() => void enableCamera()}>다시 허용</Button></>
          : <><span>판서를 화면 안에 맞춰 촬영해요.</span><Button variant="secondary" onClick={() => void enableCamera()}>카메라 켜기</Button></>}
        <button type="button" className="text-link camera-file" disabled={!selectedId || captureBusy} onClick={() => fileInput.current?.click()}>기기 카메라로 촬영하기</button>
      </div>}
      <div className="camera-overlay">
        <ErrorNotice message={classError || action.error} />
        {!selectedId && !classError && <p className="camera-hint">촬영하기 전에 저장할 과목을 선택해 주세요.</p>}
        {failures.map(item => <div className="camera-failure" key={item.shot.id} role="alert">
          <span>저장 실패: {item.message}</span>
          <Button variant="secondary" className="camera-retry" disabled={retrying.includes(item.shot.id)} onClick={() => {
            if (item.select) { setSelectionShot(item.shot); setAwaitingSelection(true); openSelection(); }
            else void attempt(item.shot, item.target);
          }}>{item.select ? '과목 선택 후 저장' : '저장 다시 시도'}</Button>
        </div>)}
      </div>
      {retrying.length > 0 ? <CameraSaveToast kind="saving" label={`${retrying.length}장 저장 중`} /> : saveStatus && <CameraSaveToast {...saveStatus} />}
    </div>
    <div className="camera-controls">
      <button type="button" ref={thumbnailArea} className="recent-button" aria-label="최근 촬영한 사진 크게 보기" disabled={!thumbnail}
        onClick={() => reset({ page: 'archive', view: 'gallery', ...(lastPhotoId.current ? { photoId: lastPhotoId.current } : {}) })}>
        {thumbnail && <img src={thumbnail} alt="" />}
      </button>
      <button type="button" className="shutter" aria-label="촬영 및 자동 저장" aria-busy={captureBusy} data-pressed={pressed || undefined} disabled={!selectedId || captureBusy} onClick={shutter}
        onPointerDown={pressShutter} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') pressShutter(); }} onKeyUp={() => setPressed(false)} onBlur={() => setPressed(false)}>
        <img className="shutter-ring" src={shutterRing} alt="" width={73} height={73} />
        <img className="shutter-button" src={shutterButton} alt="" width={65} height={65} />
        <img className="shutter-button shutter-button--pressed" src={shutterButtonPressed} alt="" width={65} height={65} />
      </button>
      <div className="count" aria-label={`현재 수업에 저장한 사진 ${count}장`}><small>현재 수업</small><strong>{count}장</strong></div>
    </div>
    <button type="button" className="camera-sound" aria-pressed={!muted} onClick={() => setMuted(value => { localStorage.setItem('catchup-shutter-muted', String(!value)); return !value; })}>셔터음 {muted ? '끔' : '켬'}</button>
    {feedback && <img key={feedback.id} className="capture-flight" src={feedback.url} alt="" style={{ left: feedback.from.left, top: feedback.from.top, width: feedback.from.width, height: feedback.from.height, '--flight-x': `${feedback.to.left - feedback.from.left}px`, '--flight-y': `${feedback.to.top - feedback.from.top}px`, '--flight-scale-x': feedback.to.width / feedback.from.width, '--flight-scale-y': feedback.to.height / feedback.from.height } as CSSProperties} />}
    <input ref={fileInput} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e => {
      const file = e.target.files?.[0]; if (file && selectedId) void savePhoto(file); e.target.value = '';
    }} />
    {sheet === 'select' && <CourseSelectSheet courses={courseDetails.data} loading={courses.loading || courseDetails.loading} error={courses.error || courseDetails.error} selectedId={selectedId}
      message={awaitingSelection ? '방금 사진을 저장할 과목을 선택해 주세요.' : undefined} onSelect={chooseCourse} onClose={closeSheet} />}
  </div>;
}
