import wifiIcon from '../assets/status/wifi.svg';
import batteryIcon from '../assets/status/battery.svg';

const mask = (src: string) => ({ WebkitMaskImage: `url("${src}")`, maskImage: `url("${src}")` });

/** iPhone 17 Pro status bar from Figma "Status Bar - iPhone": time, Dynamic Island, signal / Wi-Fi / battery.
 *  Icons follow `color`, so the camera screen can show them in white. Decorative only. */
export function StatusBar() {
  return <div className="status-bar" aria-hidden="true">
    <span className="status-time">9:41</span>
    <span className="status-island" />
    <span className="status-levels">
      <span className="status-cell"><i /><i /><i /><i /></span>
      <span className="status-icon status-wifi" style={mask(wifiIcon)} />
      <span className="status-icon status-battery" style={mask(batteryIcon)} />
    </span>
  </div>;
}
