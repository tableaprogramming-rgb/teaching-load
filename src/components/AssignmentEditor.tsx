import { useMemo, useState } from 'react';
import { classLabel, fmtNum, freeRooms, roomTypeLabel, teacherOptions, validate } from '../scheduler';
import { formatDaysShort, formatRange } from '../time';
import type { AppData, Assignment } from '../types';

interface Props {
  data: AppData;
  assignment: Assignment;
  onSave: (a: Assignment) => void;
  onClose: () => void;
}

export function AssignmentEditor({ data, assignment, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<Assignment>({ ...assignment });
  const subject = data.subjects.find((s) => s.id === assignment.subjectId);

  const draftData: AppData = useMemo(
    () => ({
      ...data,
      schedule: data.schedule && {
        ...data.schedule,
        assignments: data.schedule.assignments.map((a) => (a.id === draft.id ? { ...draft, note: undefined } : a)),
      },
    }),
    [data, draft],
  );
  const issues = useMemo(() => {
    const all = validate(draftData);
    return all.filter((i) => i.assignmentId === draft.id || (draft.teacherId && i.teacherId === draft.teacherId && /overloaded/.test(i.message)));
  }, [draftData, draft.id, draft.teacherId]);
  const options = useMemo(() => teacherOptions(data, assignment), [data, assignment]);
  const rooms = useMemo(() => freeRooms(data, assignment), [data, assignment]);
  const otherRooms = data.rooms.filter((r) => !rooms.includes(r));

  // Any manual change locks the class so regenerating won't change it (the checkbox can undo that).
  const set = (patch: Partial<Assignment>) => setDraft((d) => ({ ...d, locked: true, ...patch }));
  const target = (id: string | null) => data.teachers.find((t) => t.id === id)?.targetUnits ?? 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h3>{classLabel(assignment)}</h3>
            <div className="muted small">
              {subject?.title} · {fmtNum(assignment.units)} units · {formatDaysShort(assignment.days)}{' '}
              {formatRange(assignment.start, assignment.end)} · needs a {roomTypeLabel(assignment)} room
              {subject?.group ? ` · ${subject.group}-${assignment.section}` : ''}
            </div>
            <div className="muted small">The day and time come from the Subjects tab.</div>
          </div>
          <button className="icon" onClick={onClose}>
            ✕
          </button>
        </div>

        {assignment.note && <div className="notice notice-warn small">{assignment.note}</div>}

        <div className="form-grid">
          <label>
            Teacher
            <select value={draft.teacherId ?? ''} onChange={(e) => set({ teacherId: e.target.value || null })}>
              <option value="">— none —</option>
              <optgroup label="Can teach this subject">
                {options
                  .filter((o) => o.qualified)
                  .map((o) => (
                    <option key={o.teacher.id} value={o.teacher.id}>
                      {o.teacher.name} ({fmtNum(o.units)}/{fmtNum(o.teacher.targetUnits)} units)
                      {o.free ? '' : ` – ${o.reason}`}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Other teachers">
                {options
                  .filter((o) => !o.qualified)
                  .map((o) => (
                    <option key={o.teacher.id} value={o.teacher.id}>
                      {o.teacher.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </label>
          <label>
            Room
            <select value={draft.roomId ?? ''} onChange={(e) => set({ roomId: e.target.value || null })}>
              <option value="">— none —</option>
              <optgroup label={`Free ${roomTypeLabel(assignment)} rooms`}>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Other rooms">
                {otherRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.type})
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        </div>

        <div className="issues-mini">
          {issues.length === 0 ? (
            <div className="ok small">No conflicts with this setup.</div>
          ) : (
            issues.map((i, k) => (
              <div key={k} className={`small ${i.severity === 'conflict' ? 'bad' : 'warn'}`}>
                {i.severity === 'conflict' ? '⛔' : '⚠️'} {i.message}
              </div>
            ))
          )}
          {draft.teacherId && (
            <div className="muted small">
              Load with this class:{' '}
              {fmtNum(
                (options.find((o) => o.teacher.id === draft.teacherId)?.units ?? 0) + assignment.units,
              )}{' '}
              of {fmtNum(target(draft.teacherId))} target units.
            </div>
          )}
        </div>

        <details className="suggestions" open={!assignment.teacherId}>
          <summary>Qualified teachers ({options.filter((o) => o.qualified).length})</summary>
          <table className="mini-table">
            <tbody>
              {options
                .filter((o) => o.qualified)
                .map((o) => (
                  <tr key={o.teacher.id}>
                    <td>{o.teacher.name}</td>
                    <td className="nowrap">
                      {fmtNum(o.units)}/{fmtNum(o.teacher.targetUnits)} units
                    </td>
                    <td className="small">
                      {o.free ? <span className="ok">free</span> : <span className={o.reason.includes('busy') ? 'bad' : 'warn'}>{o.reason}</span>}
                      {!o.preferred && <span className="warn"> · outside preferred times</span>}
                      {o.prefersOther && <span className="warn"> · prefers the other part</span>}
                    </td>
                    <td>
                      <button className="small-btn" onClick={() => set({ teacherId: o.teacher.id })}>
                        Use
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="muted small">
            "Would go over target units" can still be chosen: the teacher will show as overloaded.
          </p>
        </details>

        <div className="modal-foot">
          <label className="check">
            <input type="checkbox" checked={draft.locked} onChange={(e) => set({ locked: e.target.checked })} />
            Lock (keep this when regenerating)
          </label>
          <div className="toolbar">
            <button onClick={() => set({ teacherId: null, locked: false })}>Remove teacher</button>
            <button onClick={onClose}>Cancel</button>
            <button className="primary" onClick={() => onSave({ ...draft, note: undefined })}>
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
