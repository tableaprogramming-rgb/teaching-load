import { useState } from 'react';
import { exportTeachers, importTeachers, mergeByKey, TEMPLATES } from '../csv';
import { newId } from '../defaults';
import { ask } from '../dialog';
import { downloadText, pickTextFile } from '../files';
import { fmtHours, teacherMinutes } from '../scheduler';
import { capitalize } from '../time';
import { PERIODS, type AppData, type Teacher } from '../types';
import { CommitInput, DayChips, Empty, ImportNotice, NumberInput, Toolbar, toggle, type ImportReport } from './common';

interface Props {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}

export function TeachersTab({ data, update }: Props) {
  const [report, setReport] = useState<ImportReport | null>(null);
  const codes = new Set(data.subjects.map((s) => s.code.toLowerCase()));

  const setTeacher = (id: string, patch: Partial<Teacher>) =>
    update((d) => ({ ...d, teachers: d.teachers.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));

  const onImport = async () => {
    const file = await pickTextFile('.csv,text/csv');
    if (!file) return;
    const { items, errors } = importTeachers(file.text, data.settings);
    update((d) => ({ ...d, teachers: mergeByKey(d.teachers, items, (t) => t.name) }));
    setReport({ added: items.length, errors, file: file.name });
  };

  return (
    <section>
      <div className="section-head">
        <div>
          <h2>Teachers</h2>
          <p className="muted">
            {data.teachers.length} teachers · {data.teachers.reduce((n, t) => n + t.maxHours, 0)} max hours per week
            combined
          </p>
        </div>
        <Toolbar>
          <button onClick={onImport}>Import CSV</button>
          <button onClick={() => downloadText(TEMPLATES.teachers, 'teachers-template.csv')}>Template</button>
          <button disabled={!data.teachers.length} onClick={() => downloadText(exportTeachers(data.teachers), 'teachers.csv')}>
            Export CSV
          </button>
          <button
            className="danger-ghost"
            disabled={!data.teachers.length}
            onClick={async () => (await ask('Remove all teachers?', 'Remove all')) && update((d) => ({ ...d, teachers: [] }))}
          >
            Clear
          </button>
          <button
            className="primary"
            onClick={() =>
              update((d) => ({
                ...d,
                teachers: [
                  ...d.teachers,
                  { id: newId(), name: '', subjects: [], preferred: [], maxHours: 24, unavailableDays: [] },
                ],
              }))
            }
          >
            + Add teacher
          </button>
        </Toolbar>
      </div>
      <ImportNotice report={report} onClose={() => setReport(null)} />
      <p className="hint">
        CSV columns: <code>name, subjects, preferred_time, max_hours, unavailable_days</code>. Separate subject codes and
        times with semicolons, e.g. <code>IT101;IT102</code> and <code>morning;afternoon</code>. A blank preferred time
        means no preference. Unavailable days are optional (e.g. <code>Sat</code>).
      </p>
      {data.teachers.length === 0 ? (
        <Empty>No teachers yet. Import a CSV, or add them one by one.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="grid-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Subjects (codes)</th>
                <th>Preferred time</th>
                <th>Max hrs/wk</th>
                <th>Unavailable days</th>
                {data.schedule && <th>Assigned</th>}
                <th />
              </tr>
            </thead>
            <tbody>
              {data.teachers.map((t) => {
                const unknown = t.subjects.filter((c) => !codes.has(c.toLowerCase()));
                const assigned = teacherMinutes(data.schedule, t.id);
                return (
                  <tr key={t.id}>
                    <td>
                      <CommitInput className="w-name" value={t.name} onCommit={(v) => setTeacher(t.id, { name: v.trim() })} />
                    </td>
                    <td>
                      <CommitInput
                        className={`w-subjects ${unknown.length ? 'invalid' : ''}`}
                        title={unknown.length ? `Not in subject list: ${unknown.join(', ')}` : ''}
                        value={t.subjects.join('; ')}
                        placeholder="IT101; IT102"
                        onCommit={(v) =>
                          setTeacher(t.id, {
                            subjects: v
                              .split(/[;,]+/)
                              .map((x) => x.trim())
                              .filter(Boolean),
                          })
                        }
                      />
                    </td>
                    <td>
                      <div className="chips">
                        {PERIODS.map((p) => (
                          <button
                            type="button"
                            key={p}
                            className={`chip ${t.preferred.includes(p) ? 'chip-on' : ''}`}
                            onClick={() =>
                              setTeacher(t.id, { preferred: PERIODS.filter((x) => toggle(t.preferred, p).includes(x)) })
                            }
                          >
                            {capitalize(p)}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td>
                      <NumberInput value={t.maxHours} step={0.5} onChange={(v) => setTeacher(t.id, { maxHours: v ?? 0 })} />
                    </td>
                    <td>
                      <DayChips
                        days={data.settings.days}
                        selected={t.unavailableDays}
                        tone="off"
                        onToggle={(d) => setTeacher(t.id, { unavailableDays: toggle(t.unavailableDays, d) })}
                      />
                    </td>
                    {data.schedule && (
                      <td className={`nowrap ${assigned > t.maxHours * 60 ? 'bad' : 'muted'}`}>
                        {fmtHours(assigned)} / {t.maxHours} h
                      </td>
                    )}
                    <td>
                      <button
                        className="icon"
                        title="Remove"
                        onClick={() => update((d) => ({ ...d, teachers: d.teachers.filter((x) => x.id !== t.id) }))}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
