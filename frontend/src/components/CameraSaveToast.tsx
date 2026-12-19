import savingCircle from '../assets/camera/toast-saving-circle.svg';
import savingDots from '../assets/camera/toast-saving-dots.svg';
import savedCircle from '../assets/camera/toast-saved-circle.svg';
import savedCheck from '../assets/camera/toast-saved-check.svg';

export interface SaveStatus { kind: 'saving' | 'saved'; /** e.g. "정수론 / 3주차"; empty while the server picks the class. */ label: string; /** Opens the week the photo was saved to. */ onOpen?: () => void }

/** Notice over the camera preview — Figma "카메라 - 저장 중" and "카메라 - 저장 완료". */
export function CameraSaveToast({ kind, label, onOpen }: SaveStatus) {
  const saving = kind === 'saving';
  return <div className={`camera-save-toast camera-save-toast--${kind}`} role="status" aria-live="polite">
    <span className="camera-save-toast-icon" aria-hidden="true">
      <img src={saving ? savingCircle : savedCircle} alt="" width={23.3466} height={23.3466} />
      {saving
        ? <img className="camera-save-toast-dots" src={savingDots} alt="" width={15.442} height={3.81414} />
        : <img className="camera-save-toast-check" src={savedCheck} alt="" width={12} height={9.00001} />}
    </span>
    <p>{label && <strong>[{label}]</strong>}{label ? '에 ' : ''}{saving ? '저장 중입니다.' : '저장되었습니다.'}</p>
    {!saving && onOpen && <button type="button" className="camera-save-toast-open" onClick={onOpen}>보러가기<svg width="6" height="10" viewBox="0 0 6 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 1 4 4-4 4" /></svg></button>}
  </div>;
}
