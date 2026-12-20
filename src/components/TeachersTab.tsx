import { useState } from 'react';
import {
  exportTeachers,
  formatAvailability,
  formatComponentPrefs,
  importTeachers,
  mergeByKey,
  parseComponentPrefs,
  TEMPLATES,
} from '../csv';
import { newId } from '../defaults';
import { ask } from '../dialog';
import { downloadText, pickTextFile } from '../files';
import { fmtNum, teacherUnits } from '../scheduler';
import type { AppData, Teacher } from '../types';
import { PreferredTimesEditor } from './PreferredTimesEditor';
import { CommitInput, DayChips, Empty, ImportNotice, NumberInput, Toolbar, toggle, type ImportReport } from './common';

interface Props {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}

export function TeachersTab({ data, update }: Props) {
  const [report, setReport] = useState<ImportReport | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [editingPref, setEditingPref] = useState<Teacher | null>(null);
  const codes = new Set(data.subjects.map((s) => s.code.toLowerCase()));
  const splitCodes = new Set(data.subjects.filter((s) => s.component).map((s) => s.code.toLowerCase()));

  const setTeacher = (id: string, patch: Partial<Teacher>) =>
    update((d) => ({ ...d, teachers: d.teachers.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));

  const onImport = async () => {
    const file = await pickTextFile('.csv,text/csv');
    if (!file) return;
    const { items, errors } = importTeachers(file.text, data.settings);
    update((d) => ({ ...d, teachers: mergeByKey(d.teachers, items, (t) => t.name) }));
    setReport({ added: items.length, errors, file: file.name });
  };

  const totalTarget = data.teachers.reduce((n, t) => n + t.targetUnits, 0);
  const demand = data.subjects.reduce((n, s) => n + s.units, 0);

  return (
    <section>
      <div className="section-head">
        <div>
          <h2>Teachers</h2>
          <p className="muted">
            {data.teachers.length} teachers · {fmtNum(totalTarget)} target units combined
            {demand > 0 && ` for ${fmtNum(demand)} units of classes`}
          </p>
        </div>
        <Toolbar>
          <button onClick={onImport}>Import CSV</button>
          <button onClick={() => downloadText(TEMPLATES.teachers, 'teachers-template.csv')}>Template</button>
          <button disabled={!data.teachers.length} onClick={() => downloadText(exportTeachers(data.teachers, data.settings), 'teachers.csv')}>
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
                  { id: newId(), name: '', subjects: [], preferredTimes: [], targetUnits: 21, componentPrefs: {}, unavailableDays: [] },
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
        CSV columns: <code>name, subjects, preferred_times, target_units, lec_lab_preference, unavailable_days</code>.
        Subject codes are separated by semicolons (<code>IT101;IT102</code>). <strong>Preferred times</strong> are picked from the time periods in Settings: click a teacher's
        preferred times to tick them on a grid. In CSV write days and periods separated by commas, e.g.{' '}
        <code>Mon/Thu P1-P3, Tue/Fri P4</code>. Blank means no preference. <strong>Target units</strong> is what the app aims for when assigning; you can still overload or
        underload a teacher by hand. <strong>Lec/Lab preference</strong> applies to subjects with both parts, e.g.{' '}
        <code>IT102:Lab; IT201:Lec</code>.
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
                <th>Preferred times</th>
                <th>Target units</th>
                <th>Lec/Lab preference</th>
                <th>Unavailable days</th>
                {data.schedule && <th>Assigned</th>}
                <th />
              </tr>
            </thead>
            <tbody>
              {data.teachers.map((t) => {
                const unknown = t.subjects.filter((c) => !codes.has(c.toLowerCase()));
                const assigned = teacherUnits(data.schedule, t.id);
                const errPref = errors[`${t.id}:c`] ?? '';
                const loadClass = assigned > t.targetUnits ? 'warn' : assigned < t.targetUnits ? 'muted' : 'ok';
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
                        placeholder="e.g. IT101; IT102"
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
                      <button className="pref-btn" onClick={() => setEditingPref(t)} title="Pick preferred periods">
                        {formatAvailability(t.preferredTimes, data.settings) || <span className="muted">Any time</span>}
                        <span className="pref-edit">Edit</span>
                      </button>
                    </td>
                    <td>
                      <NumberInput value={t.targetUnits} step={0.5} onChange={(v) => setTeacher(t.id, { targetUnits: v ?? 0 })} />
                    </td>
                    <td>
                      <CommitInput
                        className={`w-pref ${errPref ? 'invalid' : ''}`}
                        title={
                          Object.keys(t.componentPrefs).some((c) => !splitCodes.has(c.toLowerCase()))
                            ? 'Some of these subjects have no Lec/Lab split'
                            : ''
                        }
                        value={formatComponentPrefs(t.componentPrefs)}
                        placeholder="e.g. IT102:Lab"
                        onCommit={(v) => {
                          const { prefs, bad } = parseComponentPrefs(v);
                          setErrors((e) => ({ ...e, [`${t.id}:c`]: bad.length ? `Could not read: ${bad.join('; ')}` : '' }));
                          if (!bad.length) setTeacher(t.id, { componentPrefs: prefs });
                        }}
                      />
                      {errPref && <div className="bad small">{errPref}</div>}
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
                      <td className={`nowrap ${loadClass}`}>
                        {fmtNum(assigned)} / {fmtNum(t.targetUnits)}
                        {assigned > t.targetUnits && <div className="small">overload</div>}
                        {assigned < t.targetUnits && <div className="small">underload</div>}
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
      {editingPref && (
        <PreferredTimesEditor
          teacher={editingPref}
          settings={data.settings}
          onClose={() => setEditingPref(null)}
          onSave={(blocks) => {
            setTeacher(editingPref.id, { preferredTimes: blocks });
            setEditingPref(null);
          }}
        />
      )}
    </section>
  );
}
