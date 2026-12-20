import { DEFAULT_SETTINGS, newId } from '../defaults';
import { sortedPeriods } from '../periods';
import { fmtNum } from '../scheduler';
import { ask } from '../dialog';
import { parseTime, toInputTime } from '../time';
import { ALL_DAYS, type AppData, type Period, type Settings } from '../types';
import { DayChips, NumberInput, toggle } from './common';

interface Props {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}

export function SettingsTab({ data, update }: Props) {
  const s = data.settings;
  const set = (patch: Partial<Settings>) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  const setPeriod = (id: string, patch: Partial<Period>) =>
    set({ periods: s.periods.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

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
          The periods of the school day. Each class's time and each teacher's preferred times are picked from these,
          and rooms with no availability listed are open from the first period to the last. In CSV files you can refer
          to them as P1, P2, … (in time order) or by name, and to back-to-back periods as P1-P2.
        </p>
        <table className="grid-table periods-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Start</th>
              <th>End</th>
              <th>Length</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {s.periods.map((p) => {
              const sorted = sortedPeriods(s);
              const idx = sorted.findIndex((x) => x.id === p.id);
              const overlap = s.periods.some((o) => o.id !== p.id && o.start < p.end && p.start < o.end);
              const bad = p.end <= p.start || overlap;
              return (
                <tr key={p.id}>
                  <td className="muted">{idx >= 0 ? `P${idx + 1}` : '—'}</td>
                  <td>
                    <input value={p.name} onChange={(e) => setPeriod(p.id, { name: e.target.value })} />
                  </td>
                  <td>
                    <input
                      type="time"
                      className={bad ? 'invalid' : ''}
                      value={toInputTime(p.start)}
                      onChange={(e) => {
                        const v = parseTime(e.target.value);
                        if (v != null) setPeriod(p.id, { start: v });
                      }}
                    />
                  </td>
                  <td>
                    <input
                      type="time"
                      className={bad ? 'invalid' : ''}
                      value={toInputTime(p.end)}
                      onChange={(e) => {
                        const v = parseTime(e.target.value);
                        if (v != null) setPeriod(p.id, { end: v });
                      }}
                    />
                  </td>
                  <td className={bad ? 'bad small' : 'muted small'}>
                    {p.end <= p.start ? 'ends before it starts' : overlap ? 'overlaps another period' : `${fmtNum((p.end - p.start) / 60)} h`}
                  </td>
                  <td>
                    <button className="icon" title="Remove" onClick={() => set({ periods: s.periods.filter((x) => x.id !== p.id) })}>
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <button
            onClick={() => {
              const sorted = sortedPeriods(s);
              const last = sorted[sorted.length - 1];
              const len = last ? last.end - last.start : 120;
              const start = last ? last.end : 7 * 60;
              set({
                periods: [...s.periods, { id: newId(), name: `Period ${s.periods.length + 1}`, start, end: Math.min(start + len, 24 * 60) }],
              });
            }}
          >
            + Add period
          </button>
          <button onClick={() => set({ periods: [...s.periods].sort((a, b) => a.start - b.start) })}>Sort by time</button>
        </div>
        <p className="muted small">
          Changing a period does not move classes that already use its old times; they will show a warning until you
          pick a period for them again.
        </p>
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
