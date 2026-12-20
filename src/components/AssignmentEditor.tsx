import { useMemo, useState } from 'react';
import { fmtHours, qualifiedTeachers, roomsOfType, sessionMinutes, suggestSlots, teacherMinutes, validate } from '../scheduler';
import { formatDaysShort, formatRange, parseTime, sortDays, toInputTime } from '../time';
import type { AppData, Assignment } from '../types';
import { DayChips, toggle } from './common';

interface Props {
  data: AppData;
  assignment: Assignment;
  onSave: (a: Assignment) => void;
  onClose: () => void;
}

export function AssignmentEditor({ data, assignment, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<Assignment>({ ...assignment });
  const subject = data.subjects.find((s) => s.code.toLowerCase() === assignment.subjectCode.toLowerCase());
  const duration = subject ? sessionMinutes(subject, data.settings) : 90;
  const qualified = qualifiedTeachers(data.teachers, assignment.subjectCode);
  const others = data.teachers.filter((t) => !qualified.includes(t));
  const matchingRooms = subject ? roomsOfType(data.rooms, subject.roomType) : [];
  const otherRooms = data.rooms.filter((r) => !matchingRooms.includes(r));

  // Validate the whole schedule with this draft in place, then keep issues about this class.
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
  const issues = useMemo(
    () => validate(draftData).filter((i) => i.assignmentId === draft.id),
    [draftData, draft.id],
  );
  const suggestions = useMemo(() => suggestSlots(data, assignment), [data, assignment]);
  const teacherById = new Map(data.teachers.map((t) => [t.id, t]));
  const roomById = new Map(data.rooms.map((r) => [r.id, r]));

  // Any manual change locks the class so regenerating won't move it (the checkbox can undo that).
  const set = (patch: Partial<Assignment>) => setDraft((d) => ({ ...d, locked: true, ...patch }));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h3>
              {assignment.subjectCode}-{assignment.section}
            </h3>
            <div className="muted small">
              {subject?.title} · {subject?.hoursPerWeek} h/wk in {subject?.meetingsPerWeek} meeting(s) of{' '}
              {fmtHours(duration)} h · {subject?.roomType}
              {subject?.group ? ` · ${subject.group}-${assignment.section}` : ''}
            </div>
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
                {qualified.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({fmtHours(teacherMinutes(data.schedule, t.id))}/{t.maxHours} h)
                  </option>
                ))}
              </optgroup>
              {others.length > 0 && (
                <optgroup label="Other teachers">
                  {others.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <label>
            Room
            <select value={draft.roomId ?? ''} onChange={(e) => set({ roomId: e.target.value || null })}>
              <option value="">— none —</option>
              <optgroup label={`${subject?.roomType ?? 'Matching'} rooms`}>
                {matchingRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </optgroup>
              {otherRooms.length > 0 && (
                <optgroup label="Other rooms">
                  {otherRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.type})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <label>
            Start
            <input
              type="time"
              value={toInputTime(draft.start)}
              onChange={(e) => {
                const v = parseTime(e.target.value);
                set({ start: v, end: v == null ? null : v + (draft.start != null && draft.end != null ? draft.end - draft.start : duration) });
              }}
            />
          </label>
          <label>
            End
            <input
              type="time"
              value={toInputTime(draft.end)}
              onChange={(e) => set({ end: parseTime(e.target.value) })}
            />
          </label>
        </div>
        <div className="field">
          <span>Days</span>
          <DayChips
            days={data.settings.days}
            selected={draft.days}
            onToggle={(d) => set({ days: sortDays(toggle(draft.days, d)) })}
          />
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
        </div>

        <details className="suggestions" open={!assignment.teacherId || !assignment.roomId || assignment.start == null}>
          <summary>Free slots that fit ({suggestions.length})</summary>
          {suggestions.length === 0 ? (
            <p className="muted small">
              No conflict-free slot exists with the current teachers and rooms. Consider adding a qualified teacher,
              opening another room, or moving another class.
            </p>
          ) : (
            <table className="mini-table">
              <tbody>
                {suggestions.map((s, k) => (
                  <tr key={k}>
                    <td>{teacherById.get(s.teacherId)?.name}</td>
                    <td>{formatDaysShort(s.days)}</td>
                    <td className="nowrap">{formatRange(s.start, s.end)}</td>
                    <td>{roomById.get(s.roomId)?.name}</td>
                    <td className="small">
                      {!s.preferred && <span className="warn">outside preferred time </span>}
                      {s.overLoad && <span className="bad">over max load</span>}
                    </td>
                    <td>
                      <button
                        className="small-btn"
                        onClick={() =>
                          set({ teacherId: s.teacherId, roomId: s.roomId, days: s.days, start: s.start, end: s.end })
                        }
                      >
                        Use
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </details>

        <div className="modal-foot">
          <label className="check">
            <input type="checkbox" checked={draft.locked} onChange={(e) => set({ locked: e.target.checked })} />
            Lock (keep this when regenerating)
          </label>
          <div className="toolbar">
            <button
              onClick={() =>
                set({ teacherId: null, roomId: null, days: [], start: null, end: null, locked: false })
              }
            >
              Unschedule
            </button>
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
