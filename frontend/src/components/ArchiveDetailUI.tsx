import { useState } from 'react';
import { get } from '../lib/api';
import { useApp } from '../lib/app-context';
import { dateInZone, galleryDateLabel } from '../lib/dates';
import { useResource } from '../lib/hooks';
import { scheduleSummary } from '../lib/schedule';
import type { CourseDetail, Photo, Week, WeekDetail } from '../lib/types';
import { Empty, ErrorNotice } from './ui';
import folder from '../assets/archive-detail/course-folder.svg';
import backIcon from '../assets/archive-detail/detail-back.svg';
import chevron from '../assets/archive-detail/detail-chevron.svg';
import down from '../assets/archive-detail/detail-next.svg';
import line from '../assets/archive-detail/detail-line.svg';
import add from '../assets/archive-detail/detail-add.svg';

export function groupPhotoDates(photos: Photo[], timezone = 'Asia/Seoul') {
  const groups = new Map<string, Photo[]>();
  for (const photo of photos) {
    const time = photo.capturedAt ? new Date(photo.capturedAt) : null;
    const day = time && !Number.isNaN(time.getTime()) ? dateInZone(time, timezone) : '';
    groups.set(day, [...(groups.get(day) || []), photo]);
  }
  return [...groups.entries()];
}

export function captureDayLabel(day: string) {
  if (!day) return '촬영 날짜 미확인';
  const date = new Date(day + 'T12:00:00Z');
  const parts = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value || '';
  return value('month') + ' ' + value('day') + '일 (' + value('weekday') + ')';
}

function DetailBack({ back }: { back: () => void }) {
  return <button className="detail-back" type="button" onClick={back} aria-label="뒤로"><img src={backIcon} alt="" /></button>;
}

function WeekCard({ courseId, week, timezone, open }: { courseId: string; week: Week; timezone?: string; open: () => void }) {
  const detail = useResource(() => get<WeekDetail>('/courses/' + courseId + '/weeks/' + week.weekNumber), [courseId, week.weekNumber]);
  const days = groupPhotoDates(detail.data?.photos || [], timezone);
  return <button className="detail-week-card" type="button" onClick={open}>
    <span className="detail-week-card-content">
      <span className="detail-week-card-title"><strong>{week.weekNumber}주차</strong><small>사진 {week.photoCount}장</small></span>
      <span className="detail-date-chips">
        {days.map(([day]) => <span key={day}>{captureDayLabel(day)}</span>)}
        {!days.length && <span>{detail.loading ? '날짜 불러오는 중' : detail.error ? '날짜 확인 불가' : '기록 없음'}</span>}
      </span>
    </span>
    <img className="detail-chevron" src={chevron} alt="" />
  </button>;
}

export function CourseDetailScreen({ courseId }: { courseId: string }) {
  const { go, back, semester } = useApp();
  const [order, setOrder] = useState<'latest' | 'oldest'>('latest');
  const data = useResource(async () => {
    const [course, weeks] = await Promise.all([
      get<CourseDetail>('/courses/' + courseId), get<Week[]>('/courses/' + courseId + '/weeks')
    ]);
    return { course, weeks };
  }, [courseId]);
  const recorded = (data.data?.weeks || []).filter(w => w.photoCount > 0)
    .sort((a, b) => order === 'latest' ? b.weekNumber - a.weekNumber : a.weekNumber - b.weekNumber);
  const empty = (data.data?.weeks || []).filter(w => !w.photoCount);
  const openWeek = (week: Week) => go({ page: 'week', courseId, week: week.weekNumber });
  return <div className="archive-detail-page course-detail-page">
    <DetailBack back={back} />
    <ErrorNotice message={data.error} />
    {data.loading && <p className="muted">불러오는 중이에요.</p>}
    {data.data && <>
      <header className="detail-course-heading">
        <img src={folder} alt="" />
        <div><h1>{data.data.course.name}</h1><p>{scheduleSummary(data.data.course.schedules)}</p></div>
      </header>
      <img className="detail-rule" src={line} alt="" />
      <div className="detail-section-heading">
        <h2>주차별 기록</h2>
        <label className="detail-sort"><span className="sr-only">주차 정렬</span>
          <select value={order} onChange={e => setOrder(e.target.value as 'latest' | 'oldest')}>
            <option value="latest">최신순</option><option value="oldest">오래된순</option>
          </select><img src={down} alt="" />
        </label>
      </div>
      <div className="detail-week-list">
        {recorded.map(w => <WeekCard key={w.weekNumber} courseId={courseId} week={w} timezone={semester?.timezone} open={() => openWeek(w)} />)}
        {!recorded.length && <Empty>아직 저장된 주차 기록이 없어요.</Empty>}
        {!!empty.length && <details className="detail-empty-weeks">
          <summary>기록 없는 주차 ({empty.length})</summary>
          {empty.map(w => <button type="button" key={w.weekNumber} onClick={() => openWeek(w)}>{w.weekNumber}주차</button>)}
        </details>}
      </div>
      <div className="detail-add-row"><button type="button" className="detail-add" onClick={() => go({ page: 'import', courseId })}>
        <img src={add} alt="" />사진 추가
      </button></div>
    </>}
  </div>;
}

export function WeekDetailHeading({ week, detail, back, timezone }: {
  week: number; detail?: WeekDetail; back: () => void; timezone?: string;
}) {
  const days = groupPhotoDates(detail?.photos || [], timezone);
  return <header className="detail-week-heading">
    <DetailBack back={back} />
    {detail && <p>{detail.courseName}</p>}
    <h1>{week}주차</h1>
    {!!days.length && <div className="detail-date-chips">{days.map(([day]) => <span key={day}>{captureDayLabel(day)}</span>)}</div>}
    <img className="detail-rule" src={line} alt="" />
  </header>;
}

export function PhotoDateHeading({ day }: { day: string }) {
  return <h3 className="detail-date-heading">{day ? galleryDateLabel(day) : '촬영 날짜 미확인'}</h3>;
}
