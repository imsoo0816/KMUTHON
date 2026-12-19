import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, ErrorNotice, Notice, Sheet } from '../components/ui';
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
/** How long the "저장되었습니다" notice stays (spec §4.3: about 2 seconds). */
const SAVED_NOTICE_MS = 2000;
function classLabel(name: string, week: number) { return name ? `${name} / ${week}주차` : `${week}주차`; }

export function CameraPage() {
  const { semester, notify, go } = useApp();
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
  const [sheet, setSheet] = useState<'select' | 'recent' | null>(null);
  const [revision, setRevision] = useState(0);
  const [recent, setRecent] = useState<Photo | null>(null);
  const [manualCount, setManualCount] = useState(0);
  const [retry, setRetry] = useState<Shot | null>(null);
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
    const name = courses.data?.find(c => c.id === photo.courseId)?.name || (auto?.course.id === photo.courseId ? auto.course.name : '');
    setRecent(photo); setRetry(null); setRevision(n => n + 1);
    if (target?.manual) setManualCount(n => n + 1);
    else void refreshClass();
    // Shown on the camera as the Figma "저장 완료" notice; the app toast covers leaving the tab mid-save.
    showStatus({ kind: 'saved', label: classLabel(name, photo.weekNumber) }, SAVED_NOTICE_MS);
    notify(`${name ? `${name} · ` : ''}${photo.weekNumber}주차에 저장했어요.`);
  }
  function showStatus(next: SaveStatus | null, hideAfterMs?: number) {
    clearTimeout(statusTimer.current); setSaveStatus(next);
    if (hideAfterMs) statusTimer.current = setTimeout(() => setSaveStatus(null), hideAfterMs);
  }
  /** Upload one shot and turn each failure into the matching next step (spec §4.3, §8.5). */
  async function attempt(shot: Shot, target: Target | null): Promise<void> {
    // Without a target the server places the shot by its capture time, so the class is not known yet.
    const name = target ? courses.data?.find(c => c.id === target.courseId)?.name || (auto?.course.id === target.courseId ? auto.course.name : '') : '';
    showStatus({ kind: 'saving', label: target ? classLabel(name, target.week) : '' });
    try { saved(await send(shot, target), target); }
    catch (e) {
      showStatus(null);
      const kind = uploadFailure(e);
      if (kind === 'reclassify' && target && !target.manual) {
        // The class changed since the screen was loaded: save where the capture time belongs.
        void refreshClass();
        return attempt(shot, null);
      }
      if (kind === 'select') {
        void refreshClass(); setManual(null); setAwaitingSelection(true); openSelection();
        throw new Error(NEEDS_SELECTION_MESSAGE);
      }
      if (kind === 'discard') { setRetry(null); throw new Error(e instanceof Error && e.message ? e.message : DISCARD_MESSAGE); }
      throw e; // network/server error: the retry button resends the same shot
    }
  }
  async function savePhoto(file: Blob, id: string = createId(), at = new Date().toISOString()) {
    if (!semester) return;
    const shot = { file, id, at };
    if (manual && manual.date !== localDate(new Date(at), semester.timezone)) {
      // The day changed: the manual selection no longer applies.
      setManual(null); setRetry(shot); setAwaitingSelection(true); void refreshClass(); openSelection();
      action.setError(NEEDS_SELECTION_MESSAGE);
      return;
    }
    if (!selectedId || !selectedWeek) return;
    await action.run(async () => {
      setRetry(shot);
      await attempt(shot, { courseId: selectedId, week: selectedWeek, manual: !!manual });
    });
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
  const closeSheet = useCallback(() => { setSheet(null); setAwaitingSelection(false); }, []);
  function applySelection(courseId: string, week: number) {
    if (!semester) return;
    const target = { courseId, week, manual: true };
    setManual({ courseId, week, date: localDate(new Date(), semester.timezone) }); setManualCount(0); setSheet(null);
    if (awaitingSelection && retry) {
      setAwaitingSelection(false);
      void action.run(() => attempt(retry, target));
    }
  }
  /** Figma "카메라 - 셔터 누를 때": red while held. While the shot uploads the shutter is gray again ("카메라 - 저장 중"). */
  function pressShutter() {
    setPressed(true);
    // The button can become disabled while held, so release on the window, not the button.
    const release = () => { setPressed(false); window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release); };
    window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
  }
  function shutter() {
    if (cameraState !== 'ready' || !video.current?.videoWidth) { void enableCamera(); return; }
    const canvas = document.createElement('canvas');
    canvas.width = video.current.videoWidth; canvas.height = video.current.videoHeight;
    canvas.getContext('2d')?.drawImage(video.current, 0, 0);
    canvas.toBlob(blob => { if (blob) void savePhoto(blob); else action.setError('촬영하지 못했어요. 다시 시도해 주세요.'); }, 'image/jpeg', 0.92);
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
    <div className="camera-preview">
      <video ref={video} autoPlay muted playsInline className={cameraState === 'ready' ? 'live-video' : 'hidden'} />
      {cameraState !== 'ready' && <div className="camera-placeholder">
        {cameraState === 'denied'
          ? <><strong>카메라 권한이 필요해요.</strong><span>브라우저 설정에서 카메라 접근을 허용해 주세요.</span><Button variant="secondary" onClick={() => void enableCamera()}>다시 허용</Button></>
          : <><span>판서를 화면 안에 맞춰 촬영해요.</span><Button variant="secondary" onClick={() => void enableCamera()}>카메라 켜기</Button></>}
        <button type="button" className="text-link camera-file" disabled={!selectedId || action.busy} onClick={() => fileInput.current?.click()}>기기 카메라로 촬영하기</button>
      </div>}
      <div className="camera-overlay">
        <ErrorNotice message={classError || action.error} />
        {!selectedId && !classError && <p className="camera-hint">촬영하기 전에 저장할 과목을 선택해 주세요.</p>}
        {retry && !action.busy && <Button variant="secondary" className="camera-retry" onClick={() => void savePhoto(retry.file, retry.id, retry.at)}>저장 다시 시도</Button>}
      </div>
      {saveStatus && <CameraSaveToast {...saveStatus} />}
    </div>
    <div className="camera-controls">
      <button type="button" className="recent-button" aria-label="최근 촬영 보기" onClick={() => setSheet('recent')}>
        {recent && <img src={imageUrl(recent.thumbnailUrl || recent.imageUrl)} alt="" />}
      </button>
      <button type="button" className="shutter" aria-label="촬영 및 자동 저장" aria-busy={action.busy} data-pressed={pressed || undefined} disabled={!selectedId || action.busy} onClick={shutter}
        onPointerDown={pressShutter} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') pressShutter(); }} onKeyUp={() => setPressed(false)} onBlur={() => setPressed(false)}>
        <img className="shutter-ring" src={shutterRing} alt="" width={73} height={73} />
        <img className="shutter-button" src={shutterButton} alt="" width={65} height={65} />
        <img className="shutter-button shutter-button--pressed" src={shutterButtonPressed} alt="" width={65} height={65} />
      </button>
      <div className="count" aria-label={`현재 수업에 저장한 사진 ${count}장`}><small>현재 수업</small><strong>{count}장</strong></div>
    </div>
    <input ref={fileInput} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e => {
      const file = e.target.files?.[0]; if (file && selectedId) void savePhoto(file); e.target.value = '';
    }} />
    {sheet === 'select' && <CourseSelectSheet courses={courseDetails.data} loading={courses.loading || courseDetails.loading} error={courses.error || courseDetails.error} selectedId={selectedId}
      message={awaitingSelection ? '방금 사진을 저장할 과목을 선택해 주세요.' : undefined} onSelect={chooseCourse} onClose={closeSheet} />}
    {sheet === 'recent' && <Sheet title="최근 촬영" close={() => setSheet(null)}>
      {recent ? <><img className="detail-image" src={imageUrl(recent.imageUrl)} alt="최근 촬영 원본" /><Button onClick={() => { setSheet(null); go({ page: 'photo', photoId: recent.id, courseId: recent.courseId, week: recent.weekNumber }); }}>사진 상세 보기</Button></> : <p className="muted">아직 촬영한 사진이 없어요.</p>}
    </Sheet>}
  </div>;
}
