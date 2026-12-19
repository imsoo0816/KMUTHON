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

/**
 * Light tab bar of the archive screens (Figma "아카이브 - 주차별 보기"), also used on the settings screens
 * so every page shares the same bar. Figma has no red settings icon, so the active settings icon is the
 * gray asset used as a mask and filled with the accent color.
 */
export function ArchiveTabBar({ onSelect, active = 'archive' }: TabBarProps & { active?: 'archive' | 'settings' }) {
  const items = [
    { tab: 'archive', label: '아카이브', icon: active === 'archive' ? folderActiveIcon : folderIcon },
    { tab: 'camera', label: '촬영', icon: cameraInactiveIcon },
    { tab: 'settings', label: '설정', icon: settingsIcon },
  ] as const;
  return <nav className="archive-tabbar" aria-label="주요 메뉴">
    {items.map(item => {
      const current = item.tab === active;
      const tinted = current && item.tab === 'settings';
      return <button key={item.tab} type="button" className={current ? 'active' : ''} aria-current={current ? 'page' : undefined} onClick={() => onSelect(item.tab)}>
        {tinted
          ? <span className="archive-tabbar-tint" aria-hidden="true" style={{ WebkitMaskImage: `url("${item.icon}")`, maskImage: `url("${item.icon}")` }} />
          : <img src={item.icon} alt="" width={30} height={30} />}
        <span>{item.label}</span>
      </button>;
    })}
  </nav>;
}
