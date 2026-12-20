import { useState } from 'react';
import { exportSubjects, importSubjects, mergeByKey, subjectKey, TEMPLATES } from '../csv';
import { newId } from '../defaults';
import { ask } from '../dialog';
import { downloadText, pickTextFile } from '../files';
import { fmtNum, qualifiedTeachers, scheduledHours } from '../scheduler';
import { periodSpans, spanFor } from '../periods';
import { formatDaysShort, formatTime, parseDays, parseTime, toInputTime } from '../time';
import type { AppData, Component, Subject } from '../types';
import { CommitInput, Empty, ImportNotice, NumberInput, Toolbar, type ImportReport } from './common';

interface Props {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}

export function SubjectsTab({ data, update }: Props) {
  const [report, setReport] = useState<ImportReport | null>(null);
  const [filter, setFilter] = useState('');
  const [dayErrors, setDayErrors] = useState<Record<string, boolean>>({});
  const [custom, setCustom] = useState<Record<string, boolean>>({});
  const spans = periodSpans(data.settings);

  const setSubject = (id: string, patch: Partial<Subject>) =>
    update((d) => ({ ...d, subjects: d.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  const onImport = async () => {
    const file = await pickTextFile('.csv,text/csv');
    if (!file) return;
    const { items, errors } = importSubjects(file.text, data.settings);
    update((d) => ({ ...d, subjects: mergeByKey(d.subjects, items, subjectKey) }));
    setReport({ added: items.length, errors, file: file.name });
  };

  /** Turn a single subject row into a lecture row plus a lab row with the same code and section. */
  const split = (s: Subject) =>
    update((d) => {
      const i = d.subjects.findIndex((x) => x.id === s.id);
      const lec: Subject = { ...s, component: 'Lec' };
      const lab: Subject = { ...s, id: newId(), component: 'Lab', start: null, end: null, room: '' };
      const subjects = [...d.subjects];
      subjects.splice(i, 1, lec, lab);
      return { ...d, subjects };
    });

  const totalUnits = data.subjects.reduce((n, s) => n + s.units, 0);
  const q = filter.trim().toLowerCase();
  const rows = q
    ? data.subjects.filter((s) => [s.code, s.title, s.section, s.group, s.room].some((v) => v.toLowerCase().includes(q)))
    : data.subjects;
  const sections = new Set(data.subjects.map((s) => `${s.code}|${s.section}`.toLowerCase())).size;

  return (
    <section>
      <div className="section-head">
        <div>
          <h2>Subjects</h2>
          <p className="muted">
            {data.subjects.length} scheduled classes · {sections} subject sections · {fmtNum(totalUnits)} units to assign
          </p>
        </div>
        <Toolbar>
          <button onClick={onImport}>Import CSV</button>
          <button onClick={() => downloadText(TEMPLATES.subjects, 'subjects-template.csv')}>Template</button>
          <button disabled={!data.subjects.length} onClick={() => downloadText(exportSubjects(data.subjects, data.settings), 'subjects.csv')}>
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
                    section: 'A',
                    component: '',
                    units: 3,
                    days: ['Mon', 'Thu'],
                    start: null,
                    end: null,
                    room: '',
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
        Each row is a class that already has its schedule. CSV columns:{' '}
        <code>code, title, section, type, units, days, period, room, group</code>. <strong>Units</strong> are contact
        hours per week. <strong>Days</strong> follow 2 meetings a week: <code>MTh</code>, <code>TF</code> or{' '}
        <code>WS</code>. <strong>Period</strong> is one of the time periods in Settings, as <code>P1</code> or a run
        like <code>P2-P3</code> (or give <code>start</code> and <code>end</code> times instead). A subject with a lecture and a laboratory gets two rows with the same code and section, type{' '}
        <code>Lec</code> and <code>Lab</code>, each with its own time; they can go to different teachers. Leave{' '}
        <strong>room</strong> blank to let the app pick one. <strong>Group</strong> (e.g. BSIT-1) is optional and flags
        overlapping classes for the same block of students.
      </p>
      {data.subjects.length > 0 && (
        <input
          className="filter"
          placeholder="Filter by code, title, section, group or room"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      {data.subjects.length === 0 ? (
        <Empty>No subjects yet. Import a CSV, or add them one by one.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="grid-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Title</th>
                <th>Section</th>
                <th>Lec/Lab</th>
                <th>Units</th>
                <th>Days</th>
                <th>Period</th>
                <th>Room</th>
                <th>Group</th>
                <th>Teachers</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const qn = qualifiedTeachers(data.teachers, s.code);
                const hours = scheduledHours(s);
                const mismatch = hours > 0 && Math.abs(hours - s.units) > 0.01;
                const span = spanFor(data.settings, s.start, s.end);
                const hasTimes = s.start != null || s.end != null;
                const roomKnown = !s.room || data.rooms.some((r) => r.name.toLowerCase() === s.room.toLowerCase());
                return (
                  <tr key={s.id}>
                    <td>
                      <CommitInput className="w-code" value={s.code} onCommit={(v) => setSubject(s.id, { code: v.trim() })} />
                    </td>
                    <td>
                      <CommitInput className="w-title" value={s.title} onCommit={(v) => setSubject(s.id, { title: v })} />
                    </td>
                    <td>
                      <CommitInput className="w-sec" value={s.section} onCommit={(v) => setSubject(s.id, { section: v.trim() })} />
                    </td>
                    <td>
                      <select
                        value={s.component}
                        onChange={(e) => setSubject(s.id, { component: e.target.value as Component })}
                      >
                        <option value="">—</option>
                        <option value="Lec">Lec</option>
                        <option value="Lab">Lab</option>
                      </select>
                    </td>
                    <td>
                      <NumberInput
                        className={`num-s ${mismatch ? 'invalid' : ''}`}
                        value={s.units}
                        step={0.5}
                        onChange={(v) => setSubject(s.id, { units: v ?? 0 })}
                      />
                      {mismatch && (
                        <div className="warn small" title="Units should equal the weekly hours of the schedule">
                          sched {fmtNum(hours)} h
                        </div>
                      )}
                    </td>
                    <td>
                      <CommitInput
                        className={`w-days ${dayErrors[s.id] ? 'invalid' : ''}`}
                        value={formatDaysShort(s.days)}
                        placeholder="MTh"
                        onCommit={(v) => {
                          const days = v.trim() ? parseDays(v, data.settings.days) : [];
                          setDayErrors((e) => ({ ...e, [s.id]: days === null }));
                          if (days) setSubject(s.id, { days });
                        }}
                      />
                    </td>
                    <td className="nowrap">
                      <select
                        className={span || !hasTimes ? '' : 'invalid'}
                        value={span ? span.code : hasTimes || custom[s.id] ? 'custom' : ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === 'custom') return setCustom((c) => ({ ...c, [s.id]: true }));
                          setCustom((c) => ({ ...c, [s.id]: false }));
                          const sp = spans.find((x) => x.code === v);
                          setSubject(s.id, { start: sp?.start ?? null, end: sp?.end ?? null });
                        }}
                      >
                        <option value="">— pick —</option>
                        {spans.map((sp) => (
                          <option key={sp.code} value={sp.code}>
                            {sp.label} · {formatTime(sp.start)}–{formatTime(sp.end)}
                          </option>
                        ))}
                        <option value="custom">Custom time…</option>
                      </select>
                      {!span && (hasTimes || custom[s.id]) && (
                        <div className="custom-time">
                          <input
                            type="time"
                            value={toInputTime(s.start)}
                            onChange={(e) => setSubject(s.id, { start: parseTime(e.target.value) })}
                          />
                          <input
                            type="time"
                            value={toInputTime(s.end)}
                            onChange={(e) => setSubject(s.id, { end: parseTime(e.target.value) })}
                          />
                        </div>
                      )}
                    </td>
                    <td>
                      <select
                        className={roomKnown ? '' : 'invalid'}
                        value={roomKnown ? (data.rooms.find((r) => r.name.toLowerCase() === s.room.toLowerCase())?.name ?? '') : s.room}
                        onChange={(e) => setSubject(s.id, { room: e.target.value })}
                      >
                        <option value="">Auto</option>
                        {!roomKnown && <option value={s.room}>{s.room} (not in rooms)</option>}
                        {data.rooms.map((r) => (
                          <option key={r.id} value={r.name}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <CommitInput className="w-group" value={s.group} onCommit={(v) => setSubject(s.id, { group: v.trim() })} />
                    </td>
                    <td className={qn.length ? 'muted small' : 'bad small'} title={qn.map((t) => t.name).join('\n')}>
                      {qn.length ? `${qn.length} can teach` : 'None'}
                    </td>
                    <td className="nowrap">
                      {s.component === '' && (
                        <button className="small-btn" title="Split into a lecture row and a lab row" onClick={() => split(s)}>
                          + Lab
                        </button>
                      )}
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
