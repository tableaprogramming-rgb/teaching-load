import { formatTime } from '../time';
import type { AppData, Assignment, Severity } from '../types';

interface Props {
  data: AppData;
  assignments: Assignment[];
  show: 'room' | 'teacher' | 'both';
  severity: Map<string, Severity>;
  onSelect: (a: Assignment) => void;
}

const ROW = 22;

export function Timetable({ data, assignments, show, severity, onSelect }: Props) {
  const { settings } = data;
  const windows = Object.values(settings.periods);
  const winStart = Math.min(...windows.map((w) => w.start));
  const winEnd = Math.max(...windows.map((w) => w.end));
  const step = 30;
  const rows = Math.max(1, Math.ceil((winEnd - winStart) / step));
  const teacherById = new Map(data.teachers.map((t) => [t.id, t]));
  const roomById = new Map(data.rooms.map((r) => [r.id, r]));
  const subjectByCode = new Map(data.subjects.map((s) => [s.code.toLowerCase(), s]));

  return (
    <div className="timetable" style={{ gridTemplateColumns: `64px repeat(${settings.days.length}, minmax(110px, 1fr))` }}>
      <div className="tt-head" />
      {settings.days.map((d) => (
        <div key={d} className="tt-head">
          {d}
        </div>
      ))}
      <div className="tt-times" style={{ height: rows * ROW }}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="tt-time" style={{ top: i * ROW, height: ROW }}>
            {(winStart + i * step) % 60 === 0 ? formatTime(winStart + i * step) : ''}
          </div>
        ))}
      </div>
      {settings.days.map((day) => {
        const items = assignments
          .filter((a) => a.days.includes(day) && a.start != null && a.end != null)
          .sort((a, b) => a.start! - b.start!);
        // Lay overlapping classes side by side so conflicts stay visible.
        const laneEnds: number[] = [];
        const lanes = items.map((a) => {
          let lane = laneEnds.findIndex((e) => e <= a.start!);
          if (lane < 0) {
            lane = laneEnds.length;
            laneEnds.push(a.end!);
          } else laneEnds[lane] = a.end!;
          return lane;
        });
        const laneCount = Math.max(1, laneEnds.length);
        return (
          <div key={day} className="tt-day" style={{ height: rows * ROW }}>
            {Array.from({ length: rows }, (_, i) => (
              <div
                key={i}
                className={`tt-line ${(winStart + i * step) % 60 === 0 ? 'tt-hour' : ''}`}
                style={{ top: i * ROW }}
              />
            ))}
            {items.map((a, i) => {
              const sev = severity.get(a.id);
              const subject = subjectByCode.get(a.subjectCode.toLowerCase());
              return (
                <button
                  key={a.id}
                  className={`tt-block ${sev ? `tt-${sev}` : ''} ${subject?.roomType.toLowerCase() === 'lab' ? 'tt-lab' : ''}`}
                  style={{
                    top: ((a.start! - winStart) / step) * ROW,
                    height: ((a.end! - a.start!) / step) * ROW - 2,
                    left: `${(lanes[i] / laneCount) * 100}%`,
                    width: `calc(${100 / laneCount}% - 3px)`,
                  }}
                  title={`${a.subjectCode}-${a.section} ${subject?.title ?? ''}\n${formatTime(a.start)} – ${formatTime(a.end)}`}
                  onClick={() => onSelect(a)}
                >
                  <strong>
                    {a.subjectCode}-{a.section}
                  </strong>
                  {a.locked && <span title="Locked"> 🔒</span>}
                  <span>
                    {show !== 'room' && (teacherById.get(a.teacherId ?? '')?.name ?? 'No teacher')}
                    {show === 'both' && ' · '}
                    {show !== 'teacher' && (roomById.get(a.roomId ?? '')?.name ?? 'No room')}
                  </span>
                  <span className="tt-when">
                    {formatTime(a.start)}–{formatTime(a.end)}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
