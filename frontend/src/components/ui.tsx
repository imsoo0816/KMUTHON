import { DetailTopBar } from './ArchiveDetail';
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return <button type="button" className={`button button--${variant} ${className}`} {...props} />;
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span className="field-label">{label}</span>{children}</label>;
}
export function Heading({ title, subtitle, back }: { title: string; subtitle?: string; back?: () => void }) {
  return <header className="heading">{back && <DetailTopBar title={title.replace(/\n/g, ' ')} onBack={back} />}<div className="heading-line"><h1>{title}</h1></div>{subtitle && <p>{subtitle}</p>}</header>;
}
export function Segments<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return <div className="segments" role="group">{options.map(o => <button type="button" key={o.value} className={value === o.value ? 'selected' : ''} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>;
}
export function Row({ title, subtitle, onClick, end = '›' }: { title: string; subtitle?: string; onClick: () => void; end?: string }) {
  return <button type="button" className="row" onClick={onClick}><span><strong>{title}</strong>{subtitle && <small>{subtitle}</small>}</span><span className="row-end">{end}</span></button>;
}
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className="sheet" onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="sheet-body"><div className="sheet-handle" /><div className="sheet-title"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label="닫기">×</button></div>{children}</div>
  </dialog>;
}
export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div>; }
export function Notice({ children }: { children: ReactNode }) { return <div className="notice">{children}</div>; }
export function ErrorNotice({ message }: { message: string }) { return message ? <div className="error" role="alert">{message}</div> : null; }
export function PhotoTile({ src, label, onClick }: { src?: string; label: string; onClick?: () => void }) {
  const content = src ? <img src={src} alt={label} /> : <span>{label}</span>;
  return onClick ? <button className="photo-tile" onClick={onClick} type="button">{content}</button> : <div className="photo-tile">{content}</div>;
}
