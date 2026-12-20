import { DEFAULT_SETTINGS } from '../defaults';
import { ask } from '../dialog';
import { capitalize, parseTime, toInputTime } from '../time';
import { ALL_DAYS, PERIODS, type AppData, type Settings } from '../types';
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
          <p className="muted">These appear on the PDF and control how the schedule is built.</p>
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
            <input
              value={s.term}
              placeholder="e.g. 2nd Semester, SY 2026-2027"
              onChange={(e) => set({ term: e.target.value })}
            />
          </label>
          <label>
            Prepared by
            <input
              value={s.preparedBy}
              placeholder="Department Chair"
              onChange={(e) => set({ preparedBy: e.target.value })}
            />
          </label>
        </div>
      </div>

      <div className="card">
        <h3>School days</h3>
        <DayChips
          days={ALL_DAYS}
          selected={s.days}
          onToggle={(d) => set({ days: ALL_DAYS.filter((x) => toggle(s.days, d).includes(x)) })}
        />
      </div>

      <div className="card">
        <h3>Time periods</h3>
        <p className="muted small">
          Teachers' preferred times refer to these windows. Classes are only scheduled between the earliest start and
          the latest end.
        </p>
        <div className="period-grid">
          {PERIODS.map((p) => (
            <div key={p} className="period-row">
              <strong>{capitalize(p)}</strong>
              <input
                type="time"
                value={toInputTime(s.periods[p].start)}
                onChange={(e) => {
                  const v = parseTime(e.target.value);
                  if (v != null) set({ periods: { ...s.periods, [p]: { ...s.periods[p], start: v } } });
                }}
              />
              <span>to</span>
              <input
                type="time"
                value={toInputTime(s.periods[p].end)}
                onChange={(e) => {
                  const v = parseTime(e.target.value);
                  if (v != null) set({ periods: { ...s.periods, [p]: { ...s.periods[p], end: v } } });
                }}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Scheduling rules</h3>
        <div className="form-grid">
          <label>
            Time step (minutes)
            <select value={s.slotMinutes} onChange={(e) => set({ slotMinutes: Number(e.target.value) })}>
              {[15, 30, 60].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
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
          Allow classes outside a teacher's preferred time when nothing else fits (shown as a warning)
        </label>
      </div>
    </section>
  );
}
