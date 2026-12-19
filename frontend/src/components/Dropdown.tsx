import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import chevronIcon from '../assets/archive/sort-chevron.svg';

export interface DropdownOption<T> { value: T; label: string }

/**
 * Styled replacement for a native <select>: the browser's option popup can't be themed,
 * so the menu is drawn here. Works with mouse, touch and keyboard (arrows, Enter, Escape).
 * - `inline`: text + chevron, for sort/filter controls on the Figma screens.
 * - `field`: fills a <Field> row in forms.
 */
export function Dropdown<T extends string | number>({ value, options, onChange, label, variant = 'inline', align = 'start', disabled, icon, className = '' }: {
  value: T; options: DropdownOption<T>[]; onChange: (value: T) => void; label: string;
  variant?: 'inline' | 'field'; align?: 'start' | 'end'; disabled?: boolean;
  /** Custom indicator for the inline trigger; defaults to the archive chevron. */
  icon?: { src: string; width: number; height: number; className?: string };
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<{ up: boolean; style: CSSProperties }>({ up: false, style: {} });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const selectedIndex = Math.max(0, options.findIndex(o => o.value === value));
  const current = options.find(o => o.value === value)?.label ?? options[0]?.label ?? '';

  useEffect(() => {
    if (!open) return;
    // Inside a <Field> the whole labelled box acts as the trigger: its click reaches the button and toggles,
    // so a press there must not also count as an outside press (that closed and then reopened the menu).
    const zone = () => root.current?.closest('label') ?? root.current;
    const onDown = (e: PointerEvent) => { if (!zone()?.contains(e.target as Node)) setOpen(false); };
    // The menu is fixed to the viewport, so close it when anything scrolls or the window resizes.
    const onMove = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('scroll', onMove, true); window.removeEventListener('resize', onMove); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function show(index = selectedIndex) {
    if (disabled || !options.length) return;
    // Fixed to the viewport so scroll areas and sheets never clip it; opens upward when there is more room above.
    const box = trigger.current!.getBoundingClientRect();
    const gap = 8, margin = 12;
    const needed = Math.min(252, options.length * 42 + 14);
    const below = window.innerHeight - box.bottom - gap - margin, above = box.top - gap - margin;
    const up = below < needed && above > below;
    const style: CSSProperties = { maxHeight: Math.max(120, Math.min(252, up ? above : below)) };
    if (up) style.bottom = window.innerHeight - box.top + gap; else style.top = box.bottom + gap;
    if (variant === 'field') { style.left = box.left - 12; style.width = box.width + 24; }
    else if (align === 'end') style.right = Math.max(margin, window.innerWidth - box.right - 6);
    else style.left = Math.max(margin, box.left - 8);
    setPlace({ up, style });
    setActive(index); setOpen(true);
  }
  function close(refocus = true) { setOpen(false); if (refocus) trigger.current?.focus(); }
  function choose(index: number) { const o = options[index]; if (o) { if (o.value !== value) onChange(o.value); close(); } }

  function onTriggerKey(e: KeyboardEvent) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
  }
  function onListKey(e: KeyboardEvent) {
    const last = options.length - 1;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(last, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(last); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close(false);
  }

  const chevron = icon || { src: chevronIcon, width: 9.91668, height: 6.1389 };
  return <div ref={root} className={`dropdown dropdown--${variant} ${open ? 'is-open' : ''} ${className}`}>
    <button ref={trigger} type="button" className="dropdown-trigger" disabled={disabled}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`${label}: ${current}`}
      onClick={() => open ? close() : show()} onKeyDown={onTriggerKey}>
      <span className="dropdown-value">{current}</span>
      <img className={`dropdown-chevron ${chevron.className || ''}`} src={chevron.src} alt="" width={chevron.width} height={chevron.height} />
    </button>
    {open && <ul ref={list} id={id} className={`dropdown-menu dropdown-menu--${align}${place.up ? ' dropdown-menu--up' : ''}`} style={place.style} role="listbox" aria-label={label} tabIndex={-1}
      aria-activedescendant={`${id}-${active}`} onKeyDown={onListKey}
      // Keep a surrounding <label> from forwarding the click to the trigger, which would reopen the menu.
      onClick={e => e.preventDefault()}>
      {options.map((o, i) => <li key={String(o.value)} id={`${id}-${i}`} role="option" aria-selected={o.value === value}
        className={`${i === active ? 'active' : ''} ${o.value === value ? 'selected' : ''}`}
        onPointerEnter={() => setActive(i)} onClick={() => choose(i)}>{o.label}</li>)}
    </ul>}
  </div>;
}
