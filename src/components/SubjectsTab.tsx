import { useState } from 'react';
import { exportSubjects, importSubjects, mergeByKey, TEMPLATES } from '../csv';
import { newId } from '../defaults';
import { ask } from '../dialog';
import { downloadText, pickTextFile } from '../files';
import { qualifiedTeachers, sessionMinutes } from '../scheduler';
import type { AppData, Subject } from '../types';
import { CommitInput, Empty, ImportNotice, NumberInput, Toolbar, type ImportReport } from './common';

interface Props {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}

export function SubjectsTab({ data, update }: Props) {
  const [report, setReport] = useState<ImportReport | null>(null);
  const roomTypes = [...new Set(data.rooms.map((r) => r.type).filter(Boolean))];

  const setSubject = (id: string, patch: Partial<Subject>) =>
    update((d) => ({ ...d, subjects: d.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  const onImport = async () => {
    const file = await pickTextFile('.csv,text/csv');
    if (!file) return;
    const { items, errors } = importSubjects(file.text);
    update((d) => ({ ...d, subjects: mergeByKey(d.subjects, items, (s) => s.code) }));
    setReport({ added: items.length, errors, file: file.name });
  };

  const totalHours = data.subjects.reduce((n, s) => n + s.hoursPerWeek * s.sections, 0);

  return (
    <section>
      <div className="section-head">
        <div>
          <h2>Subjects</h2>
          <p className="muted">
            {data.subjects.length} subjects · {data.subjects.reduce((n, s) => n + s.sections, 0)} sections ·{' '}
            {totalHours} teaching hours per week to assign
          </p>
        </div>
        <Toolbar>
          <button onClick={onImport}>Import CSV</button>
          <button onClick={() => downloadText(TEMPLATES.subjects, 'subjects-template.csv')}>Template</button>
          <button disabled={!data.subjects.length} onClick={() => downloadText(exportSubjects(data.subjects), 'subjects.csv')}>
            Export CSV
          </button>
          <button
            className="danger-ghost"
            disabled={!data.subjects.length}
            onClick={async () => (await ask('Remove all subjects?', 'Remove all')) && update((d) => ({ ...d, subjects: [] }))}
          >
            Clear
          </button>
          <button
            className="primary"
            onClick={() =>
              update((d) => ({
                ...d,
                subjects: [
                  ...d.subjects,
                  {
                    id: newId(),
                    code: '',
                    title: '',
                    hoursPerWeek: 3,
                    meetingsPerWeek: 2,
                    roomType: roomTypes[0] ?? 'Lecture',
                    sections: 1,
                    group: '',
                  },
                ],
              }))
            }
          >
            + Add subject
          </button>
        </Toolbar>
      </div>
      <ImportNotice report={report} onClose={() => setReport(null)} />
      <p className="hint">
        CSV columns: <code>code, title, hours_per_week, meetings_per_week, room_type, sections, group</code>. Importing
        updates subjects with the same code and adds new ones. <strong>Group</strong> is optional (e.g. BSIT-1): section A
        of every subject in a group is the same set of students, so their classes won't overlap.
      </p>
      {data.subjects.length === 0 ? (
        <Empty>No subjects yet. Import a CSV, or add them one by one.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="grid-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Title</th>
                <th title="Contact hours per week for one section">Hours/wk</th>
                <th title="How many times a section meets per week">Meetings/wk</th>
                <th>Per meeting</th>
                <th>Room type</th>
                <th>Sections</th>
                <th>Group</th>
                <th>Teachers</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.subjects.map((s) => {
                const q = qualifiedTeachers(data.teachers, s.code);
                const typeOk = !roomTypes.length || roomTypes.some((t) => t.toLowerCase() === s.roomType.toLowerCase());
                return (
                  <tr key={s.id}>
                    <td>
                      <CommitInput className="w-code" value={s.code} onCommit={(v) => setSubject(s.id, { code: v.trim() })} />
                    </td>
                    <td>
                      <CommitInput className="w-title" value={s.title} onCommit={(v) => setSubject(s.id, { title: v })} />
                    </td>
                    <td>
                      <NumberInput
                        value={s.hoursPerWeek}
                        step={0.5}
                        onChange={(v) => setSubject(s.id, { hoursPerWeek: v ?? 0 })}
                      />
                    </td>
                    <td>
                      <NumberInput
                        value={s.meetingsPerWeek}
                        min={1}
                        onChange={(v) => setSubject(s.id, { meetingsPerWeek: Math.max(1, Math.round(v ?? 1)) })}
                      />
                    </td>
                    <td className="muted nowrap">{(sessionMinutes(s, data.settings) / 60).toFixed(1)} h</td>
                    <td>
                      <CommitInput
                        className={`w-type ${typeOk ? '' : 'invalid'}`}
                        title={typeOk ? '' : 'No room has this type'}
                        value={s.roomType}
                        onCommit={(v) => setSubject(s.id, { roomType: v.trim() })}
                      />
                    </td>
                    <td>
                      <NumberInput value={s.sections} onChange={(v) => setSubject(s.id, { sections: Math.round(v ?? 0) })} />
                    </td>
                    <td>
                      <CommitInput className="w-group" value={s.group} onCommit={(v) => setSubject(s.id, { group: v.trim() })} />
                    </td>
                    <td className={q.length ? 'muted small' : 'bad small'}>
                      {q.length ? q.map((t) => t.name).join('; ') : 'None'}
                    </td>
                    <td>
                      <button
                        className="icon"
                        title="Remove"
                        onClick={() => update((d) => ({ ...d, subjects: d.subjects.filter((x) => x.id !== s.id) }))}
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
