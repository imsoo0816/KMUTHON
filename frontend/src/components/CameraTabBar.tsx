import folderIcon from '../assets/camera/nav-folder.svg';
import folderActiveIcon from '../assets/camera/nav-folder-active.svg';
import cameraIcon from '../assets/camera/nav-camera.svg';
import cameraInactiveIcon from '../assets/camera/nav-camera-inactive.svg';
import settingsIcon from '../assets/camera/nav-settings.svg';
import activeDot from '../assets/camera/nav-active-dot.svg';

type Tab = 'archive' | 'camera' | 'settings';
interface TabBarProps { onSelect: (tab: Tab) => void }

/** Bottom tab bar of the camera screen (Figma "카메라 - 기본"); the camera tab is always the current one here. */
export function CameraTabBar({ onSelect }: TabBarProps) {
  const items = [
    { tab: 'archive', label: '아카이브', icon: folderIcon },
    { tab: 'camera', label: '촬영', icon: cameraIcon },
    { tab: 'settings', label: '설정', icon: settingsIcon },
  ] as const;
  return <nav className="camera-tabbar" aria-label="주요 메뉴">
    {items.map(item => {
      const current = item.tab === 'camera';
      return <button key={item.tab} type="button" aria-label={item.label} aria-current={current ? 'page' : undefined} onClick={() => onSelect(item.tab)}>
        <img src={item.icon} alt="" width={30} height={30} />
        {current && <img className="camera-tabbar-dot" src={activeDot} alt="" width={6} height={6} />}
      </button>;
    })}
  </nav>;
}

/** Light tab bar of the archive screens (Figma "아카이브 - 주차별 보기"); the archive tab is the current one here. */
export function ArchiveTabBar({ onSelect }: TabBarProps) {
  const items = [
    { tab: 'archive', label: '아카이브', icon: folderActiveIcon },
    { tab: 'camera', label: '촬영', icon: cameraInactiveIcon },
    { tab: 'settings', label: '설정', icon: settingsIcon },
  ] as const;
  return <nav className="archive-tabbar" aria-label="주요 메뉴">
    {items.map(item => {
      const current = item.tab === 'archive';
      return <button key={item.tab} type="button" className={current ? 'active' : ''} aria-current={current ? 'page' : undefined} onClick={() => onSelect(item.tab)}>
        <img src={item.icon} alt="" width={30} height={30} />
        <span>{item.label}</span>
      </button>;
    })}
  </nav>;
}
