import { useMemo, useState } from 'react';
import type { PdfOptions } from '../pdf';
import { formatAvailability } from '../csv';
import { assignmentHours, classLabel, fmtNum, generateSchedule, isPlaced, teacherUnits } from '../scheduler';
import { formatDaysShort, formatRange } from '../time';
import type { AppData, Assignment, Issue, Severity } from '../types';
import { AssignmentEditor } from './AssignmentEditor';
import { Empty } from './common';
import { ask } from '../dialog';
import { Timetable } from './Timetable';

interface Props {
  data: AppData;
  issues: Issue[];
  update: (fn: (d: AppData) => AppData) => void;
}

type View = 'teachers' | 'rooms' | 'all';

export function ScheduleTab({ data, issues, update }: Props) {
  const [view, setView] = useState<View>('teachers');
  const [teacherId, setTeacherId] = useState<string>('');
  const [roomId, setRoomId] = useState<string>('');
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [showWarnings, setShowWarnings] = useState(false);
  const [pdfOpts, setPdfOpts] = useState<PdfOptions>({ timetables: true, rooms: false, warnings: true });
  const [busy, setBusy] = useState(false);

  const schedule = data.schedule;
  const conflicts = issues.filter((i) => i.severity === 'conflict');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const severity = useMemo(() => {
    const m = new Map<string, Severity>();
    for (const i of issues) {
      if (!i.assignmentId) continue;
      if (i.severity === 'conflict' || !m.has(i.assignmentId)) m.set(i.assignmentId, i.severity);
    }
    return m;
  }, [issues]);

  const teacherById = new Map(data.teachers.map((t) => [t.id, t]));
  const roomById = new Map(data.rooms.map((r) => [r.id, r]));
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const ready = data.subjects.length > 0 && data.rooms.length > 0 && data.teachers.length > 0;
  const lockedCount = schedule?.assignments.filter((a) => a.locked).length ?? 0;

  const generate = async () => {
    if (
      schedule &&
      schedule.assignments.some((a) => !a.locked) &&
      !(await ask(
        lockedCount
          ? `Regenerate the schedule? The ${lockedCount} locked class(es) stay where they are; everything else is rebuilt.`
          : 'Regenerate the schedule? Every class will be placed again from scratch.',
        'Regenerate',
      ))
    )
      return;
    setBusy(true);
    // Let the button repaint before the (synchronous) solver runs.
    setTimeout(() => {
      update((d) => ({ ...d, schedule: generateSchedule(d) }));
      setBusy(false);
    }, 20);
  };

  const saveAssignment = (a: Assignment) => {
    update((d) =>
      d.schedule
        ? { ...d, schedule: { ...d.schedule, assignments: d.schedule.assignments.map((x) => (x.id === a.id ? a : x)) } }
        : d,
    );
    setEditing(null);
  };

  const openIssue = (i: Issue) => {
    if (i.assignmentId) {
      const a = schedule?.assignments.find((x) => x.id === i.assignmentId);
      if (a) setEditing(a);
    } else if (i.teacherId) {
      setView('teachers');
      setTeacherId(i.teacherId);
    }
  };

  if (!schedule) {
    return (
      <section>
        <div className="section-head">
          <div>
            <h2>Schedule</h2>
            <p className="muted">Generate a suggested schedule from your subjects, rooms and teachers.</p>
          </div>
          <button className="primary big" disabled={!ready || busy} onClick={generate}>
            {busy ? 'Generating…' : 'Generate schedule'}
          </button>
        </div>
        {!ready && (
          <Empty>
            Add at least one subject, room and teacher first (or click <strong>Load demo data</strong> at the top to try it with 100 ready-made records).
          </Empty>
        )}
        {ready && issues.length > 0 && <IssueList title="Before you generate" items={issues} onOpen={openIssue} />}
      </section>
    );
  }

  const placed = schedule.assignments.filter(isPlaced);
  const selectedTeacher = teacherById.get(teacherId) ?? data.teachers[0];
  const selectedRoom = roomById.get(roomId) ?? data.rooms[0];
  const sorted = [...schedule.assignments].sort(
    (a, b) =>
      a.subjectCode.localeCompare(b.subjectCode) || a.section.localeCompare(b.section) || a.component.localeCompare(b.component),
  );

  return (
    <section>
      <div className="section-head">
        <div>
          <h2>Schedule</h2>
          <p className="muted">
            Generated {new Date(schedule.generatedAt).toLocaleString()}
            {lockedCount > 0 && ` · ${lockedCount} locked`}. Click any class to change it.
          </p>
        </div>
        <div className="toolbar">
          <button
            className="danger-ghost"
            onClick={async () => (await ask('Discard the current schedule?', 'Discard')) && update((d) => ({ ...d, schedule: null }))}
          >
            Discard
          </button>
          <button disabled={busy} onClick={generate}>
            {busy ? 'Generating…' : 'Regenerate'}
          </button>
          <div className="pdf-box">
            <button className="primary" onClick={async () => (await import('../pdf')).exportPdf(data, issues, pdfOpts)}>
              Download PDF
            </button>
            <div className="pdf-opts">
              <label className="check">
                <input
                  type="checkbox"
                  checked={pdfOpts.timetables}
                  onChange={(e) => setPdfOpts({ ...pdfOpts, timetables: e.target.checked })}
                />
                Weekly grids
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={pdfOpts.rooms}
                  onChange={(e) => setPdfOpts({ ...pdfOpts, rooms: e.target.checked })}
                />
                Room schedules
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={pdfOpts.warnings}
                  onChange={(e) => setPdfOpts({ ...pdfOpts, warnings: e.target.checked })}
                />
                Warnings
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <span className="stat-num">
            {placed.length}/{schedule.assignments.length}
          </span>
          <span className="stat-label">classes fully staffed</span>
        </div>
        <div className={`stat ${conflicts.length ? 'stat-bad' : 'stat-ok'}`}>
          <span className="stat-num">{conflicts.length}</span>
          <span className="stat-label">conflicts to resolve</span>
        </div>
        <div className={`stat ${warnings.length ? 'stat-warn' : ''}`}>
          <span className="stat-num">{warnings.length}</span>
          <span className="stat-label">warnings</span>
        </div>
        <div className="stat">
          <span className="stat-num">{fmtNum(schedule.assignments.filter((a) => a.teacherId).reduce((n, a) => n + a.units, 0))}</span>
          <span className="stat-label">units assigned</span>
        </div>
      </div>

      {conflicts.length > 0 && <IssueList title="Conflicts the app could not settle" items={conflicts} onOpen={openIssue} />}
      {warnings.length > 0 && (
        <div className="warn-toggle">
          <button className="link" onClick={() => setShowWarnings((v) => !v)}>
            {showWarnings ? 'Hide' : 'Show'} {warnings.length} warning{warnings.length === 1 ? '' : 's'}
          </button>
          {showWarnings && <IssueList title="Warnings" items={warnings} onOpen={openIssue} />}
        </div>
      )}

      <div className="tabs-inline">
        {(['teachers', 'rooms', 'all'] as View[]).map((v) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
            {v === 'all' ? 'All classes' : `By ${v.slice(0, -1)}`}
          </button>
        ))}
      </div>

      {view === 'teachers' && selectedTeacher && (
        <div className="split">
          <aside className="side-list">
            {data.teachers.map((t) => {
              const units = teacherUnits(schedule, t.id);
              const pct = Math.min(100, (units / Math.max(1, t.targetUnits)) * 100);
              const has = issues.some(
                (i) => i.severity === 'conflict' && (i.teacherId === t.id || schedule.assignments.some((a) => a.id === i.assignmentId && a.teacherId === t.id)),
              );
              return (
                <button
                  key={t.id}
                  className={`side-item ${t.id === selectedTeacher.id ? 'active' : ''}`}
                  onClick={() => setTeacherId(t.id)}
                >
                  <span className="side-name">
                    {has && <span className="dot-bad" />}
                    {t.name}
                  </span>
                  <span className="bar">
                    <span className={`bar-fill ${units > t.targetUnits ? 'over' : ''}`} style={{ width: `${pct}%` }} />
                  </span>
                  <span className="muted small">
                    {fmtNum(units)} / {fmtNum(t.targetUnits)} units
                    {units > t.targetUnits ? ' · overload' : units < t.targetUnits ? ' · underload' : ''}
                  </span>
                </button>
              );
            })}
          </aside>
          <div className="split-main">
            <h3>
              {selectedTeacher.name}{' '}
              <span className="muted small">
                Prefers {formatAvailability(selectedTeacher.preferredTimes, data.settings) || 'any time'}
                {selectedTeacher.unavailableDays.length > 0 && ` · off ${selectedTeacher.unavailableDays.join(', ')}`}
              </span>
            </h3>
            {classTable(schedule.assignments.filter((a) => a.teacherId === selectedTeacher.id), { hideTeacher: true })}
            <Timetable
              data={data}
              assignments={placed.filter((a) => a.teacherId === selectedTeacher.id)}
              show="room"
              severity={severity}
              onSelect={setEditing}
            />
          </div>
        </div>
      )}

      {view === 'rooms' && selectedRoom && (
        <div className="split">
          <aside className="side-list">
            {data.rooms.map((r) => {
              const hrs = placed.filter((a) => a.roomId === r.id).reduce((n, a) => n + assignmentHours(a), 0);
              return (
                <button
                  key={r.id}
                  className={`side-item ${r.id === selectedRoom.id ? 'active' : ''}`}
                  onClick={() => setRoomId(r.id)}
                >
                  <span className="side-name">{r.name}</span>
                  <span className="muted small">
                    {r.type} · {fmtNum(hrs)} h used
                  </span>
                </button>
              );
            })}
          </aside>
          <div className="split-main">
            <h3>
              {selectedRoom.name} <span className="muted small">{selectedRoom.type}</span>
            </h3>
            <Timetable
              data={data}
              assignments={placed.filter((a) => a.roomId === selectedRoom.id)}
              show="teacher"
              severity={severity}
              onSelect={setEditing}
            />
          </div>
        </div>
      )}

      {view === 'all' && (
        classTable(sorted, { showTitle: true })
      )}

      {editing && (
        <AssignmentEditor data={data} assignment={editing} onSave={saveAssignment} onClose={() => setEditing(null)} />
      )}
    </section>
  );

  function classTable(rows: Assignment[], { hideTeacher = false, showTitle = false } = {}) {
    const hide = hideTeacher ? 'teacher' : '';
    if (rows.length === 0) return <Empty>No classes assigned.</Empty>;
    return (
      <div className="table-wrap">
        <table className="grid-table classes">
          <thead>
            <tr>
              <th>Class</th>
              {showTitle && <th>Title</th>}
              {hide !== 'teacher' && <th>Teacher</th>}
              <th>Days</th>
              <th>Time</th>
              <th>Room</th>
              <th>Units</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const sev = severity.get(a.id);
              return (
                <tr key={a.id} className={`clickable ${sev ? `row-${sev}` : ''}`} onClick={() => setEditing(a)}>
                  <td className="nowrap">
                    <strong>{classLabel(a)}</strong>
                  </td>
                  {showTitle && <td>{subjectById.get(a.subjectId)?.title}</td>}
                  {hide !== 'teacher' && <td>{teacherById.get(a.teacherId ?? '')?.name ?? <span className="bad">—</span>}</td>}
                  <td>{formatDaysShort(a.days) || <span className="bad">—</span>}</td>
                  <td className="nowrap">{formatRange(a.start, a.end) || <span className="bad">—</span>}</td>
                  <td>{roomById.get(a.roomId ?? '')?.name ?? <span className="bad">—</span>}</td>
                  <td>{fmtNum(a.units)}</td>
                  <td className="nowrap small">
                    {a.locked && '🔒 '}
                    {sev === 'conflict' ? <span className="bad">conflict</span> : sev === 'warning' ? <span className="warn">check</span> : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }
}

function IssueList({ title, items, onOpen }: { title: string; items: Issue[]; onOpen: (i: Issue) => void }) {
  return (
    <div className="issues">
      <h3>{title}</h3>
      <ul>
        {items.map((i, k) => (
          <li key={k} className={i.severity}>
            <span>{i.severity === 'conflict' ? '⛔' : '⚠️'}</span>
            <span className="issue-msg">{i.message}</span>
            {(i.assignmentId || i.teacherId) && (
              <button className="small-btn" onClick={() => onOpen(i)}>
                {i.assignmentId ? 'Fix' : 'View'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
