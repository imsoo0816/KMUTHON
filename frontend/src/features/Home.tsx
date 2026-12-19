import { useEffect, useState } from 'react';
import { get } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { CurrentClass } from '../lib/types';
import homeScreen from '../assets/home/home-screen.webp';
import widgetCamera from '../assets/home/widget-camera.png';

/** Figma "홈 화면" (69:7392): the phone's home screen with the Catch Up! widget. */
export function HomePage() {
  const { semester, reset } = useApp();
  const [current, setCurrent] = useState<CurrentClass>();
  useEffect(() => {
    if (!semester) return;
    let active = true;
    const load = () => get<CurrentClass>('/semesters/' + semester.id + '/current-class?at=' + encodeURIComponent(new Date().toISOString()))
      .then(result => { if (active) setCurrent(result); })
      .catch(() => { /* the widget keeps its last state */ });
    void load(); const timer = setInterval(load, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [semester]);
  const matched = current?.status === 'matched' ? current : undefined;
  return <div className="home">
    <img className="home-wallpaper" src={homeScreen} alt="" draggable={false} />
    <button type="button" className="home-widget" onClick={() => reset({ page: 'camera' })} aria-label="Catch Up! 위젯, 촬영 화면 열기">
      <span className="home-widget-label">{matched ? '현재 수업' : '지금은'}</span>
      <span className="home-widget-course">{matched ? matched.course.name : '수업 없음'}</span>
      <span className="home-widget-meta">{matched ? `${matched.weekNumber}주차 · ${matched.schedule.startTime}–${matched.schedule.endTime}` : current ? '직접 골라서 촬영해요' : '\u00a0'}</span>
      <span className="home-widget-rule" />
      <span className="home-widget-action">촬영하기</span>
      <img className="home-widget-camera" src={widgetCamera} alt="" draggable={false} />
    </button>
  </div>;
}
