import { useState } from 'react';
import { blocksFromGrid, periodsCovered, sortedPeriods } from '../periods';
import { formatTime } from '../time';
import type { AvailabilityBlock, Day, Settings, Teacher } from '../types';

interface Props {
  teacher: Teacher;
  settings: Settings;
  onSave: (blocks: AvailabilityBlock[]) => void;
  onClose: () => void;
}

/** Pick a teacher's preferred periods on a day × period grid. */
export function PreferredTimesEditor({ teacher, settings, onSave, onClose }: Props) {
  const periods = sortedPeriods(settings);
  const days = settings.days;
  const [sel, setSel] = useState<Map<Day, Set<string>>>(
    () => new Map(days.map((d) => [d, periodsCovered(teacher.preferredTimes, d, settings)])),
  );
  const has = (d: Day, id: string) => sel.get(d)?.has(id) ?? false;
  const setCell = (d: Day, id: string, on: boolean) =>
    setSel((m) => {
      const next = new Map(m);
      const set = new Set(next.get(d) ?? []);
      if (on) set.add(id);
      else set.delete(id);
      next.set(d, set);
      return next;
    });
  const toggleDay = (d: Day) => {
    const on = !periods.every((p) => has(d, p.id));
    periods.forEach((p) => setCell(d, p.id, on));
  };
  const togglePeriod = (id: string) => {
    const on = !days.every((d) => has(d, id));
    days.forEach((d) => setCell(d, id, on));
  };
  const count = [...sel.values()].reduce((n, s) => n + s.size, 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h3>Preferred times: {teacher.name || 'New teacher'}</h3>
            <div className="muted small">
              Tick the periods this teacher prefers. Click a day or a period to tick the whole row or column. Leave
              everything blank for no preference.
            </div>
          </div>
          <button className="icon" onClick={onClose}>
            ✕
          </button>
        </div>
        {periods.length === 0 ? (
          <p className="bad">Add time periods in Settings first.</p>
        ) : (
          <div className="table-wrap">
            <table className="pref-grid">
              <thead>
                <tr>
                  <th />
                  {periods.map((p, i) => (
                    <th key={p.id}>
                      <button className="link" onClick={() => togglePeriod(p.id)} title="Tick or clear this period on every day">
                        P{i + 1}
                      </button>
                      <div className="muted small">
                        {formatTime(p.start)}
                        <br />
                        {formatTime(p.end)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d}>
                    <th>
                      <button className="link" onClick={() => toggleDay(d)} title="Tick or clear the whole day">
                        {d}
                      </button>
                    </th>
                    {periods.map((p) => (
                      <td key={p.id}>
                        <input
                          type="checkbox"
                          aria-label={`${d} ${p.name}`}
                          checked={has(d, p.id)}
                          onChange={(e) => setCell(d, p.id, e.target.checked)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="modal-foot">
          <span className="muted small">{count === 0 ? 'No preference: any time is fine.' : `${count} period(s) a week`}</span>
          <div className="toolbar">
            <button
              onClick={() => setSel(new Map(days.map((d) => [d, new Set<string>(periods.map((p) => p.id))])))}
            >
              Select all
            </button>
            <button onClick={() => setSel(new Map(days.map((d) => [d, new Set<string>()])))}>Clear all</button>
            <button onClick={onClose}>Cancel</button>
            <button className="primary" onClick={() => onSave(blocksFromGrid(sel, settings))}>
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
