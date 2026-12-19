import type { ReactNode } from 'react';
import { chipDateLabel } from '../lib/dates';
import backIcon from '../assets/archive/back-chevron.svg';
import chevronIcon from '../assets/archive/chevron-right.svg';

/** Shared pieces of the Figma "과목별 화면" pages (course detail and week detail). */

/** Back arrow with the page name centered over the frame, as on every Figma detail screen. */
export function DetailTopBar({ title, onBack }: { title: string; onBack: () => void }) {
  return <div className="detail-topbar">
    <button type="button" className="detail-back" aria-label="뒤로" onClick={onBack}>
      <img src={backIcon} alt="" width={20.6} height={11.6} />
    </button>
    <p className="detail-topbar-title">{title}</p>
  </div>;
}

export function DateChips({ dates, className = '' }: { dates: string[]; className?: string }) {
  if (!dates.length) return null;
  return <span className={`date-chips ${className}`}>
    {dates.map(d => <span className="date-chip" key={d}>{chipDateLabel(d)}</span>)}
  </span>;
}

export function WeekCard({ week, detail, dates, onClick }: { week: number; detail: string; dates: string[]; onClick: () => void }) {
  return <button type="button" className="week-card" onClick={onClick}>
    <span className="week-card-title"><strong>{week}주차</strong><small>{detail}</small></span>
    <DateChips dates={dates} />
    <img className="week-card-chevron" src={chevronIcon} alt="" width={14.5} height={8.5} />
  </button>;
}

/** Pill switch shared by the archive main view and the week page text tabs. */
export function PillSwitch<T extends string>({ value, options, onChange, label, className = '' }: { value: T; options: readonly { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; className?: string }) {
  return <div className={`archive-switch ${className}`} role="group" aria-label={label}>
    {options.map(o => <button key={o.value} type="button" className={value === o.value ? 'selected' : ''} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
  </div>;
}
