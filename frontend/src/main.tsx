import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AppContext, type Route } from './lib/app-context';
import { get, errorMessage } from './lib/api';
import type { Semester, Settings } from './lib/types';
import { Button, ErrorNotice } from './components/ui';
import { ArchiveTabBar, CameraTabBar } from './components/CameraTabBar';
import { Onboarding, SettingsPage } from './features/Setup';
import { CameraPage } from './features/Camera';
import { ArchivePage, CoursePage, WeekPage, PhotosPage, PhotoPage } from './features/Archive';
import { ImportPage } from './features/Import';
import './styles.css';

function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [semester, setSemester] = useState<Semester | null>(null);
  const [route, setRoute] = useState<Route>({ page: 'auth' });
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const depth = useRef(0);
  const [ready, setReady] = useState(false);
  const reload = useCallback(async () => {
    const [me, semesters] = await Promise.all([get<Settings>('/me'), get<Semester[]>('/semesters')]);
    setSettings(me); setSemester(semesters[0] || null);
  }, []);
  const reset = useCallback((next: Route) => {
    depth.current = 0; setRoute(next); history.replaceState({ route: next, depth: 0 }, '');
  }, []);
  const go = useCallback((next: Route) => {
    depth.current += 1; setRoute(next); history.pushState({ route: next, depth: depth.current }, '');
  }, []);
  const back = useCallback(() => { if (depth.current > 0) history.back(); }, []);
  const notify = useCallback((message: string) => {
    setToast(message); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 2400);
  }, []);
  useEffect(() => {
    let active = true;
    reload().then(() => get<Settings>('/me')).then(me => {
      if (!active) return;
      reset({ page: me.onboardingCompleted && !sessionStorage.getItem('demo-logged-out') ? 'camera' : 'auth' });
      setReady(true);
    }).catch(e => { if (active) setError(errorMessage(e)); });
    return () => { active = false; clearTimeout(timer.current); };
  }, [reload, reset]);
  useEffect(() => {
    const pop = (event: PopStateEvent) => {
      if (event.state?.route) { depth.current = event.state.depth || 0; setRoute(event.state.route); }
    };
    window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop);
  }, []);
  function logout() { sessionStorage.setItem('demo-logged-out', '1'); reset({ page: 'auth' }); notify('로그아웃했어요.'); }
  if (!ready || !settings) return <main className="boot"><ErrorNotice message={error} />{error ? <Button onClick={() => location.reload()}>다시 연결</Button> : <p>아카이브를 불러오는 중이에요.</p>}</main>;
  const { page } = route;
  const tab = ['archive','photos','photo','import','classify'].includes(page) ? 'archive' : page === 'camera' ? 'camera' : ['settings','schedule','semester-settings','preference-settings'].includes(page) ? 'settings' : null;
  let screen: React.ReactNode;
  if (['auth','semester','timetable','course-form','preference'].includes(page)) screen = <Onboarding route={route} />;
  else if (page === 'camera') screen = <CameraPage />;
  else if (page === 'archive') screen = <ArchivePage />;
  else if (page === 'course' && route.courseId) screen = <CoursePage courseId={route.courseId} />;
  else if (page === 'week' && route.courseId && route.week) screen = <WeekPage courseId={route.courseId} week={route.week} />;
  else if (page === 'photos' && route.courseId && route.week) screen = <PhotosPage courseId={route.courseId} week={route.week} />;
  else if (page === 'photo' && route.photoId) screen = <PhotoPage photoId={route.photoId} courseId={route.courseId} week={route.week} />;
  else if ((page === 'import' || page === 'classify') && route.courseId) screen = <ImportPage courseId={route.courseId} confirm={page === 'classify'} />;
  else screen = <SettingsPage route={route} />;
  return <AppContext.Provider value={{ semester, settings, go, back, reset, reload, notify, logout, toast }}>
    <div className={`app-frame ${page === 'camera' ? 'app-frame--camera' : page === 'archive' ? 'app-frame--archive' : ['course','week'].includes(page) ? 'app-frame--detail' : ''}`}>
      <div className="status-bar" aria-hidden="true"><span>9:41</span><span className="status-dots">▪ ▪ ▪</span></div>
      <main className="screen" key={JSON.stringify(route)}>{screen}</main>
      {page === 'camera' && <CameraTabBar onSelect={next => reset({ page: next })} />}
      {tab === 'archive' && <ArchiveTabBar onSelect={next => reset({ page: next })} />}
      {tab === 'settings' && <nav className="bottom-nav" aria-label="주요 메뉴">
        {([{ page: 'archive', label: '아카이브', icon: '📁' }, { page: 'camera', label: '촬영', icon: '📷' }, { page: 'settings', label: '설정', icon: '⚙️' }] as const).map(item =>
          <button key={item.page} className={tab === item.page ? 'active' : ''} aria-current={tab === item.page ? 'page' : undefined} onClick={() => reset({ page: item.page })}><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
      </nav>}
      {toast && page !== 'camera' && <div className="toast" role="status">{toast}</div>}
    </div>
  </AppContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
