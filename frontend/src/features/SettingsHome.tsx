import { useApp, type Page } from '../lib/app-context';
import avatarIcon from '../assets/settings/avatar.svg';
import chevronIcon from '../assets/settings/chevron.svg';
import timetableIcon from '../assets/settings/timetable.svg';
import coursesIcon from '../assets/settings/courses.svg';
import semesterIcon from '../assets/settings/semester.svg';
import exportIcon from '../assets/settings/export.svg';

const menu: { page: Page; icon: string; title: string; description: string }[] = [
  { page: 'schedule', icon: timetableIcon, title: '시간표 관리', description: '수업 시간에 맞춰 자동으로 분류해요.' },
  { page: 'course-settings', icon: coursesIcon, title: '과목 관리', description: '수업 과목을 추가하거나 수정해요.' },
  { page: 'semester-settings', icon: semesterIcon, title: '학기 정보', description: '학기와 주차 기간을 설정해요.' },
  { page: 'preference-settings', icon: exportIcon, title: '기본 내보내기 방식', description: '학습 자료를 내보내는 기본 방식을 선택해요.' },
];

/** Chevron from Figma (a down "V"), turned to point right. */
function Chevron({ className = '' }: { className?: string }) {
  return <span className={`settings-chevron ${className}`} aria-hidden="true"><img src={chevronIcon} alt="" width={14.5} height={8.5} /></span>;
}

/** Settings main — Figma "설정 메인 화면": profile card, then one card per settings area. */
export function SettingsHome() {
  const { go, logout, semester } = useApp();
  return <div className="archive-page settings-home">
    <header className="archive-heading"><h1>설정</h1></header>
    <button type="button" className="settings-profile" aria-label="계정 — 로그아웃" onClick={() => { if (confirm('로그아웃할까요?')) logout(); }}>
      <img src={avatarIcon} alt="" width={65} height={65} />
      <span><strong>내 계정</strong><small>{semester?.name || '로컬 시연 계정'}</small></span>
      <Chevron className="settings-chevron--profile" />
    </button>
    <nav className="settings-menu" aria-label="설정 메뉴">
      {menu.map(item => <button type="button" className="settings-item" key={item.page} onClick={() => go({ page: item.page })}>
        <span className="settings-item-icon"><img src={item.icon} alt="" width={26} height={26} /></span>
        <span className="settings-item-text"><strong>{item.title}</strong><small>{item.description}</small></span>
        <Chevron />
      </button>)}
    </nav>
  </div>;
}
