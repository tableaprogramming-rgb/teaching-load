import { DEFAULT_SETTINGS } from '../defaults';
import { ask } from '../dialog';
import { parseTime, toInputTime } from '../time';
import { ALL_DAYS, type AppData, type Settings } from '../types';
import { DayChips, NumberInput, toggle } from './common';

interface Props {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}

export function SettingsTab({ data, update }: Props) {
  const s = data.settings;
  const set = (patch: Partial<Settings>) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));

  return (
    <section className="settings">
      <div className="section-head">
        <div>
          <h2>Settings</h2>
          <p className="muted">These appear on the PDF and control how teachers and rooms are assigned.</p>
        </div>
        <button
          className="danger-ghost"
          onClick={async () =>
            (await ask('Reset scheduling settings to defaults? Document details are kept.', 'Reset')) &&
            set({
              ...structuredClone(DEFAULT_SETTINGS),
              institution: s.institution,
              department: s.department,
              term: s.term,
              preparedBy: s.preparedBy,
            })
          }
        >
          Reset to defaults
        </button>
      </div>

      <div className="card">
        <h3>Document details</h3>
        <div className="form-grid">
          <label>
            School / institution
            <input value={s.institution} onChange={(e) => set({ institution: e.target.value })} />
          </label>
          <label>
            Department
            <input value={s.department} onChange={(e) => set({ department: e.target.value })} />
          </label>
          <label>
            Term / school year
            <input value={s.term} placeholder="e.g. 2nd Semester, SY 2026-2027" onChange={(e) => set({ term: e.target.value })} />
          </label>
          <label>
            Prepared by
            <input value={s.preparedBy} placeholder="Department Chair" onChange={(e) => set({ preparedBy: e.target.value })} />
          </label>
        </div>
      </div>

      <div className="card">
        <h3>School days and hours</h3>
        <DayChips
          days={ALL_DAYS}
          selected={s.days}
          onToggle={(d) => set({ days: ALL_DAYS.filter((x) => toggle(s.days, d).includes(x)) })}
        />
        <p className="muted small">
          Rooms with no availability listed are open during these hours. The weekly grids show this range.
        </p>
        <div className="period-row">
          <strong>Open</strong>
          <input
            type="time"
            value={toInputTime(s.dayStart)}
            onChange={(e) => {
              const v = parseTime(e.target.value);
              if (v != null) set({ dayStart: v });
            }}
          />
          <span>to</span>
          <input
            type="time"
            value={toInputTime(s.dayEnd)}
            onChange={(e) => {
              const v = parseTime(e.target.value);
              if (v != null) set({ dayEnd: v });
            }}
          />
        </div>
      </div>

      <div className="card">
        <h3>Assignment rules</h3>
        <div className="form-grid">
          <label>
            Max teaching hours per day (0 = no limit)
            <NumberInput value={s.maxHoursPerDay} step={0.5} onChange={(v) => set({ maxHoursPerDay: v ?? 0 })} />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={s.allowOutsidePreference}
            onChange={(e) => set({ allowOutsidePreference: e.target.checked })}
          />
          Allow assigning a teacher outside their preferred times when no one else fits (shown as a warning)
        </label>
        <p className="muted small">
          The app never assigns a teacher past their target units. You can still overload or underload a teacher by hand
          in the Schedule tab; it shows as a warning.
        </p>
      </div>
    </section>
  );
}
