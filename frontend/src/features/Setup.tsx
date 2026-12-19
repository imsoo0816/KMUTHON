import { useRef, useState, type FormEvent } from 'react';
import { Button, Empty, ErrorNotice, Field, Heading, Notice, Row } from '../components/ui';
import { get, patch, post, remove } from '../lib/api';
import { useApp, type Route } from '../lib/app-context';
import { defaultSemester } from '../lib/dates';
import { useAction, useResource } from '../lib/hooks';
import { weekdays, type Course, type CourseDetail, type ExportMethod, type Schedule, type Semester } from '../lib/types';

const methods: { value: ExportMethod; title: string; description: string }[] = [
  { value: 'copy', title: '텍스트 복사', description: '문서나 필기 앱에 붙여넣기' },
  { value: 'txt', title: '텍스트 파일 저장', description: '파일로 보관하거나 첨부하기' },
  { value: 'ai_prompt', title: 'AI와 함께 공부하기', description: '학습 목적에 맞는 프롬프트 생성' },
];
function MethodPicker({ value, onChange }: { value: ExportMethod; onChange: (v: ExportMethod) => void }) {
  return <div className="choice-list">{methods.map(m => <label className={`choice ${value === m.value ? 'choice--selected' : ''}`} key={m.value}>
    <input type="radio" name="method" checked={value === m.value} onChange={() => onChange(m.value)} />
    <span><strong>{m.title}</strong><small>{m.description}</small></span>
  </label>)}</div>;
}
function Auth() {
  const { settings, reset } = useApp();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  function enter(e: FormEvent) { e.preventDefault(); sessionStorage.removeItem('demo-logged-out'); reset({ page: settings.onboardingCompleted ? 'camera' : 'semester' }); }
  return <form className="page-stack fill" onSubmit={enter}>
    <Heading title={'수업의 기록을,\n학습 자료로.'} subtitle="찍기만 하면 과목별로 정리되는 수업 아카이브" />
    <div className="placeholder hero-placeholder">서비스 소개 이미지 영역</div>
    <Field label="이메일"><input type="email" placeholder="이메일을 입력하세요" value={email} onChange={e => setEmail(e.target.value)} required /></Field>
    <Field label="비밀번호"><input type="password" placeholder="비밀번호를 입력하세요" value={password} onChange={e => setPassword(e.target.value)} required /></Field>
    <p className="muted">로컬 시연 계정으로 입장해요. 입력한 계정 정보는 저장하지 않아요.</p>
    <div className="actions push"><Button type="submit">로그인</Button><Button variant="secondary" onClick={() => { sessionStorage.removeItem('demo-logged-out'); reset({ page: settings.onboardingCompleted ? 'camera' : 'semester' }); }}>회원가입</Button></div>
  </form>;
}
function SemesterForm({ editing = false }: { editing?: boolean }) {
  const { semester, reload, go, back, notify } = useApp();
  const [form, setForm] = useState(() => editing && semester ? semester : defaultSemester());
  const action = useAction();
  function save(e: FormEvent) {
    e.preventDefault();
    if (form.endDate < form.startDate) { action.setError('종강일은 개강일 이후여야 해요.'); return; }
    void action.run(async () => {
      if (semester) await patch<Semester>('/semesters/' + semester.id, form);
      else await post<Semester>('/semesters', form);
      await reload();
      if (editing) { notify('학기 정보를 저장했어요.'); back(); } else go({ page: 'timetable' });
    });
  }
  return <form className="page-stack fill" onSubmit={save}>
    <Heading title={editing ? '학기 정보' : '이번 학기를 알려주세요'} subtitle="수업 주차를 자동으로 계산할 기준을 설정해요." back={back} />
    <Field label="학기"><input value={form.name} required onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
    <Field label="개강일"><input type="date" required value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })} /></Field>
    <Field label="종강일"><input type="date" required min={form.startDate} value={form.endDate} onChange={e => setForm({ ...form, endDate: e.target.value })} /></Field>
    <Notice>기본 날짜가 제공됩니다. 학교 학사일정에 맞게 수정할 수 있어요.</Notice>
    <ErrorNotice message={action.error} />
    <div className="actions push"><Button type="submit" disabled={action.busy}>{editing ? '저장' : '다음'}</Button>
      {!editing && <Button variant="secondary" onClick={() => void action.run(async () => {
        const defaults = defaultSemester();
        if (semester) await patch('/semesters/' + semester.id, defaults); else await post('/semesters', defaults);
        await reload(); go({ page: 'timetable' });
      })}>기본값으로 계속</Button>}</div>
  </form>;
}
function Timetable({ settings = false }: { settings?: boolean }) {
  const { semester, go, back } = useApp();
  const courses = useResource(async () => {
    if (!semester) return [];
    const list = await get<Course[]>('/semesters/' + semester.id + '/courses');
    return Promise.all(list.map(c => get<CourseDetail>('/courses/' + c.id)));
  }, [semester?.id]);
  return <div className="page-stack fill">
    <Heading title={settings ? '시간표 관리' : '시간표를 등록해 주세요'} subtitle={settings ? semester?.name : '촬영 시간에 맞춰 과목을 자동으로 분류해요.'} back={back} />
    <ErrorNotice message={courses.error} />
    {courses.loading && <p className="muted">불러오는 중이에요.</p>}
    {courses.data?.length === 0 && <Empty>등록된 과목이 없어요.</Empty>}
    {courses.data?.map(c => <Row key={c.id} title={c.name} subtitle={c.schedules.map(s => `${weekdays[s.weekday - 1]} ${s.startTime}–${s.endTime}`).join(' / ') || '수업 시간 없음'} onClick={() => go({ page: 'course-form', courseId: c.id })} />)}
    <Button variant="secondary" onClick={() => go({ page: 'course-form' })}>+ 과목 추가</Button>
    {!settings && <Notice>과목명, 요일, 시작 시간과 종료 시간을 입력해 주세요.</Notice>}
    {!settings && <div className="actions push"><Button disabled={!courses.data?.some(c => c.schedules.length)} onClick={() => go({ page: 'preference' })}>다음</Button></div>}
  </div>;
}
function CourseForm({ route }: { route: Route }) {
  const { semester, back, notify } = useApp();
  const existing = useResource(async () => route.courseId ? get<CourseDetail>('/courses/' + route.courseId) : null, [route.courseId]);
  if (route.courseId && existing.loading) return <p>불러오는 중이에요.</p>;
  if (existing.error) return <ErrorNotice message={existing.error} />;
  return <CourseEditor key={route.courseId || 'new'} course={existing.data || null} semester={semester} done={() => { notify('과목을 저장했어요.'); back(); }} />;
}
function CourseEditor({ course, semester, done }: { course: CourseDetail | null; semester: Semester | null; done: () => void }) {
  const { back } = useApp(); const action = useAction();
  // If the course was created but saving its class time failed, a retry must not create the course again.
  const created = useRef<string | null>(null);
  const [name, setName] = useState(course?.name || '');
  const [scheduleId, setScheduleId] = useState(course?.schedules[0]?.id || '');
  const first = course?.schedules[0];
  const [slot, setSlot] = useState({ weekday: first?.weekday || 1, startTime: first?.startTime || '10:00', endTime: first?.endTime || '12:00' });
  function selectSlot(s: Schedule) { setScheduleId(s.id); setSlot({ weekday: s.weekday, startTime: s.startTime, endTime: s.endTime }); }
  function save(e: FormEvent) {
    e.preventDefault(); if (!semester) return;
    void action.run(async () => {
      if (slot.endTime <= slot.startTime) throw new Error('종료 시간은 시작 시간 이후여야 해요.');
      const existingId = course?.id || created.current;
      const c = existingId ? await patch<Course>('/courses/' + existingId, { name }) : await post<Course>('/semesters/' + semester.id + '/courses', { name });
      created.current = course ? null : c.id;
      if (scheduleId) await patch('/schedules/' + scheduleId, slot);
      else await post('/courses/' + c.id + '/schedules', slot);
      done();
    });
  }
  return <form className="page-stack fill" onSubmit={save}>
    <Heading title={course ? '과목 수정' : '과목 추가'} subtitle="요일과 수업 시간을 등록해 주세요." back={back} />
    <Field label="과목명"><input value={name} onChange={e => setName(e.target.value)} placeholder="디자인 연구" required /></Field>
    {course && <Field label="수업 시간 선택"><select value={scheduleId} onChange={e => {
      const s = course.schedules.find(x => x.id === e.target.value);
      if (s) selectSlot(s); else { setScheduleId(''); setSlot({ weekday: 1, startTime: '10:00', endTime: '12:00' }); }
    }}><option value="">새 시간 추가</option>{course.schedules.map(s => <option key={s.id} value={s.id}>{weekdays[s.weekday - 1]} {s.startTime}–{s.endTime}</option>)}</select></Field>}
    <Field label="요일"><select value={slot.weekday} onChange={e => setSlot({ ...slot, weekday: Number(e.target.value) })}>{weekdays.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></Field>
    <Field label="시작 시간"><input type="time" required value={slot.startTime} onChange={e => setSlot({ ...slot, startTime: e.target.value })} /></Field>
    <Field label="종료 시간"><input type="time" required value={slot.endTime} onChange={e => setSlot({ ...slot, endTime: e.target.value })} /></Field>
    <Notice>같은 과목의 다른 요일 수업은 추가로 등록할 수 있어요.</Notice>
    <ErrorNotice message={action.error} />
    <div className="actions push"><Button type="submit" disabled={action.busy}>과목 저장</Button><Button variant="secondary" onClick={back}>취소</Button>
      {course && <><Button variant="ghost" disabled={!scheduleId || action.busy} onClick={() => { if (confirm('이 수업 시간을 삭제할까요?')) void action.run(async () => { await remove('/schedules/' + scheduleId); done(); }); }}>선택한 시간 삭제</Button>
      <Button variant="danger" disabled={action.busy} onClick={() => { if (confirm('과목을 삭제할까요? 사진이 있는 과목은 삭제할 수 없어요.')) void action.run(async () => { await remove('/courses/' + course.id); done(); }); }}>과목 삭제</Button></>}</div>
  </form>;
}
function Preference({ editing = false }: { editing?: boolean }) {
  const { settings, reload, reset, back, notify } = useApp();
  const [value, setValue] = useState<ExportMethod>(settings.defaultExportMethod); const action = useAction();
  function save(method: ExportMethod) { void action.run(async () => {
    await patch('/me/settings', { defaultExportMethod: method });
    if (!editing) await post('/onboarding/complete');
    await reload(); notify('설정을 저장했어요.'); if (editing) back(); else reset({ page: 'camera' });
  }); }
  return <div className="page-stack fill">
    <Heading title={editing ? '기본 내보내기 방식' : '수업 자료를 주로\n어떻게 활용하시나요?'} subtitle="자주 사용하는 방식을 선택해 주세요." back={back} />
    <MethodPicker value={value} onChange={setValue} />
    <Notice>내보내기 화면의 기본값으로 설정되며 언제든 변경할 수 있어요.</Notice>
    <ErrorNotice message={action.error} />
    <div className="actions push"><Button disabled={action.busy} onClick={() => save(value)}>{editing ? '설정 저장' : '시작하기'}</Button>
      {!editing && <Button variant="secondary" disabled={action.busy} onClick={() => save('copy')}>나중에 설정하기</Button>}</div>
  </div>;
}
export function Onboarding({ route }: { route: Route }) {
  if (route.page === 'auth') return <Auth />;
  if (route.page === 'semester') return <SemesterForm />;
  if (route.page === 'timetable') return <Timetable />;
  if (route.page === 'course-form') return <CourseForm route={route} />;
  return <Preference />;
}
export function SettingsPage({ route }: { route: Route }) {
  const { semester, settings, go, logout } = useApp();
  if (route.page === 'schedule') return <Timetable settings />;
  if (route.page === 'semester-settings') return <SemesterForm editing />;
  if (route.page === 'preference-settings') return <Preference editing />;
  return <div className="page-stack">
    <Heading title="설정" subtitle="개인 학습 환경" />
    <Row title="시간표 관리" subtitle="과목 추가 · 수정 · 삭제" onClick={() => go({ page: 'schedule' })} />
    <Row title="학기 정보" subtitle={semester?.name || '학기 설정'} onClick={() => go({ page: 'semester-settings' })} />
    <Row title="기본 내보내기 방식" subtitle={methods.find(m => m.value === settings.defaultExportMethod)?.title} onClick={() => go({ page: 'preference-settings' })} />
    <Row title="계정 관리" subtitle="로그아웃" onClick={logout} />
  </div>;
}
