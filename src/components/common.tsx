import { useEffect, useState, type ReactNode } from 'react';
import type { Day } from '../types';

/** Text input that only commits on blur or Enter, so parsing doesn't fight the user while typing. */
export function CommitInput({
  value,
  onCommit,
  placeholder,
  className,
  title,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  className?: string;
  title?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      className={className}
      value={draft}
      placeholder={placeholder}
      title={title}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setDraft(value);
      }}
    />
  );
}

export function NumberInput({
  value,
  onChange,
  min = 0,
  step = 1,
  className = 'num',
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  step?: number;
  className?: string;
}) {
  return (
    <input
      type="number"
      className={className}
      min={min}
      step={step}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  );
}

export function DayChips({
  days,
  selected,
  onToggle,
  tone = 'on',
}: {
  days: Day[];
  selected: Day[];
  onToggle: (d: Day) => void;
  tone?: 'on' | 'off';
}) {
  return (
    <div className="chips">
      {days.map((d) => (
        <button
          type="button"
          key={d}
          className={`chip ${selected.includes(d) ? `chip-${tone}` : ''}`}
          onClick={() => onToggle(d)}
        >
          {d}
        </button>
      ))}
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="toolbar">{children}</div>;
}

export interface ImportReport {
  added: number;
  errors: string[];
  file: string;
}

export function ImportNotice({ report, onClose }: { report: ImportReport | null; onClose: () => void }) {
  if (!report) return null;
  return (
    <div className={`notice ${report.errors.length ? 'notice-warn' : 'notice-ok'}`}>
      <div className="notice-head">
        <strong>
          Imported {report.added} row{report.added === 1 ? '' : 's'} from {report.file}
          {report.errors.length ? ` with ${report.errors.length} problem${report.errors.length === 1 ? '' : 's'}` : ''}.
        </strong>
        <button className="link" onClick={onClose}>
          Dismiss
        </button>
      </div>
      {report.errors.length > 0 && (
        <ul>
          {report.errors.slice(0, 20).map((e, i) => (
            <li key={i}>{e}</li>
          ))}
          {report.errors.length > 20 && <li>…and {report.errors.length - 20} more.</li>}
        </ul>
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}
