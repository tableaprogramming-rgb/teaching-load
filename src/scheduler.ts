import { newId } from './defaults';
import { formatDaysShort, formatRange, overlaps, sortDays } from './time';
import type {
  AppData,
  Assignment,
  AvailabilityBlock,
  Day,
  Issue,
  Room,
  Schedule,
  Settings,
  Subject,
  Teacher,
} from './types';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const norm = (s: string) => s.trim().toLowerCase();

export function sectionLabel(i: number): string {
  let s = '';
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

export function sessionMinutes(subject: Subject, settings: Settings): number {
  const meetings = Math.max(1, Math.round(subject.meetingsPerWeek || 1));
  const raw = ((subject.hoursPerWeek || 0) * 60) / meetings;
  const slot = settings.slotMinutes || 30;
  return Math.max(slot, Math.round(raw / slot) * slot);
}

export function assignmentMinutes(a: Assignment): number {
  if (a.start == null || a.end == null) return 0;
  return (a.end - a.start) * a.days.length;
}

export function isPlaced(a: Assignment): boolean {
  return !!a.teacherId && !!a.roomId && a.start != null && a.end != null && a.days.length > 0;
}

export function teacherCanTeach(t: Teacher, code: string): boolean {
  const c = norm(code);
  return t.subjects.some((s) => norm(s) === c);
}

export function qualifiedTeachers(teachers: Teacher[], code: string): Teacher[] {
  return teachers.filter((t) => teacherCanTeach(t, code));
}

export function roomsOfType(rooms: Room[], type: string): Room[] {
  const t = norm(type || '');
  return rooms.filter((r) => norm(r.type || '') === t);
}

function schoolWindow(settings: Settings): { start: number; end: number } {
  const ws = Object.values(settings.periods);
  return { start: Math.min(...ws.map((w) => w.start)), end: Math.max(...ws.map((w) => w.end)) };
}

/** Merge touching/overlapping availability blocks for one day. */
function mergedBlocks(blocks: AvailabilityBlock[], day: Day): Array<[number, number]> {
  const list = blocks
    .filter((b) => b.day === day)
    .map((b) => [b.start, b.end] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  for (const [s, e] of list) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

export function roomAvailable(room: Room, day: Day, start: number, end: number, settings: Settings): boolean {
  if (room.availability.length === 0) {
    const w = schoolWindow(settings);
    return settings.days.includes(day) && start >= w.start && end <= w.end;
  }
  return mergedBlocks(room.availability, day).some(([s, e]) => s <= start && end <= e);
}

/** True when the whole class time falls inside the teacher's preferred period(s). No preference = anything goes. */
export function withinPreferred(teacher: Teacher, start: number, end: number, settings: Settings): boolean {
  if (teacher.preferred.length === 0) return true;
  const windows = teacher.preferred.map((p) => settings.periods[p]);
  const step = Math.min(settings.slotMinutes || 30, 30);
  for (let t = start; t < end; t += step) {
    const chunkEnd = Math.min(t + step, end);
    if (!windows.some((w) => w.start <= t && chunkEnd <= w.end)) return false;
  }
  return true;
}

/** Candidate meeting-day patterns, most "standard" first (evenly spread, e.g. MTh, TF, MWF). */
export function dayPatterns(days: Day[], meetings: number): Day[][] {
  const n = days.length;
  const k = Math.min(Math.max(1, meetings), n);
  const combos: number[][] = [];
  const rec = (startIdx: number, acc: number[]) => {
    if (acc.length === k) {
      combos.push([...acc]);
      return;
    }
    for (let i = startIdx; i < n; i++) rec(i + 1, [...acc, i]);
  };
  rec(0, []);
  const score = (c: number[]) => {
    if (c.length === 1) return 0;
    const ideal = n / k;
    const gaps = c.slice(1).map((v, i) => v - c[i]);
    return gaps.reduce((sum, g) => sum + Math.abs(g - ideal), 0);
  };
  return combos
    .map((c) => ({ c, s: score(c) }))
    .sort((a, b) => a.s - b.s || a.c[0] - b.c[0])
    .map(({ c }) => c.map((i) => days[i]));
}

// ---------------------------------------------------------------------------
// Occupancy tracking
// ---------------------------------------------------------------------------

class Occupancy {
  private map = new Map<string, Array<[number, number]>>();
  add(key: string, day: Day, start: number, end: number) {
    const k = `${key}|${day}`;
    const list = this.map.get(k) ?? [];
    list.push([start, end]);
    this.map.set(k, list);
  }
  isFree(key: string, day: Day, start: number, end: number): boolean {
    const list = this.map.get(`${key}|${day}`);
    return !list || !list.some(([s, e]) => overlaps(s, e, start, end));
  }
  touches(key: string, day: Day, start: number, end: number): boolean {
    const list = this.map.get(`${key}|${day}`);
    return !!list && list.some(([s, e]) => s === end || e === start);
  }
}

const groupKey = (group: string, section: string) => `G|${norm(group)}|${section}`;

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

interface Task {
  subject: Subject;
  section: string;
  duration: number;
  qualified: Teacher[];
  rooms: Room[];
}

export function generateSchedule(data: AppData): Schedule {
  const { subjects, teachers, rooms, settings } = data;
  const subjectByCode = new Map(subjects.map((s) => [norm(s.code), s]));

  const teacherOcc = new Occupancy();
  const roomOcc = new Occupancy();
  const groupOcc = new Occupancy();
  const teacherLoad = new Map<string, number>();
  const teacherDaily = new Map<string, number>();

  const book = (a: Assignment, subject: Subject | undefined) => {
    if (!isPlaced(a)) return;
    for (const d of a.days) {
      teacherOcc.add(a.teacherId!, d, a.start!, a.end!);
      roomOcc.add(a.roomId!, d, a.start!, a.end!);
      if (subject?.group) groupOcc.add(groupKey(subject.group, a.section), d, a.start!, a.end!);
      const dk = `${a.teacherId}|${d}`;
      teacherDaily.set(dk, (teacherDaily.get(dk) ?? 0) + (a.end! - a.start!));
    }
    teacherLoad.set(a.teacherId!, (teacherLoad.get(a.teacherId!) ?? 0) + assignmentMinutes(a));
  };

  // Keep locked assignments that still refer to a known subject.
  const kept: Assignment[] = (data.schedule?.assignments ?? []).filter(
    (a) => a.locked && subjectByCode.has(norm(a.subjectCode)),
  );
  const keptKeys = new Set(kept.map((a) => `${norm(a.subjectCode)}|${a.section}`));
  kept.forEach((a) => book(a, subjectByCode.get(norm(a.subjectCode))));

  const tasks: Task[] = [];
  for (const subject of subjects) {
    const count = Math.max(0, Math.round(subject.sections || 0));
    for (let i = 0; i < count; i++) {
      const section = sectionLabel(i);
      if (keptKeys.has(`${norm(subject.code)}|${section}`)) continue;
      tasks.push({
        subject,
        section,
        duration: sessionMinutes(subject, settings),
        qualified: qualifiedTeachers(teachers, subject.code),
        rooms: roomsOfType(rooms, subject.roomType),
      });
    }
  }

  // Most constrained first: fewest teachers, fewest rooms, longest weekly time.
  tasks.sort(
    (a, b) =>
      a.qualified.length - b.qualified.length ||
      a.rooms.length - b.rooms.length ||
      b.duration * b.subject.meetingsPerWeek - a.duration * a.subject.meetingsPerWeek ||
      a.subject.code.localeCompare(b.subject.code) ||
      a.section.localeCompare(b.section),
  );

  const window = schoolWindow(settings);
  const slot = settings.slotMinutes || 30;
  const maxDaily = settings.maxHoursPerDay > 0 ? settings.maxHoursPerDay * 60 : Infinity;
  const sortedRoomsCache = new Map<string, Room[]>();
  const results: Assignment[] = [...kept];

  for (const task of tasks) {
    const { subject, section, duration, qualified } = task;
    const base: Assignment = {
      id: newId(),
      subjectCode: subject.code,
      section,
      teacherId: null,
      roomId: null,
      days: [],
      start: null,
      end: null,
      locked: false,
    };

    if (qualified.length === 0) {
      results.push({ ...base, note: `No teacher is listed as able to teach ${subject.code}.` });
      continue;
    }
    if (task.rooms.length === 0) {
      results.push({ ...base, note: `No room of type "${subject.roomType || '(blank)'}" exists.` });
      continue;
    }

    const weekly = duration * Math.max(1, Math.round(subject.meetingsPerWeek || 1));
    const withCapacity = qualified.filter((t) => (teacherLoad.get(t.id) ?? 0) + weekly <= t.maxHours * 60);
    if (withCapacity.length === 0) {
      results.push({
        ...base,
        note: `All qualified teachers (${qualified.map((t) => t.name).join(', ')}) would go over their max load.`,
      });
      continue;
    }

    const roomKey = norm(subject.roomType);
    let candidateRooms = sortedRoomsCache.get(roomKey);
    if (!candidateRooms) {
      candidateRooms = [...task.rooms].sort(
        (a, b) => (a.capacity ?? Infinity) - (b.capacity ?? Infinity) || a.name.localeCompare(b.name),
      );
      sortedRoomsCache.set(roomKey, candidateRooms);
    }

    const patterns = dayPatterns(settings.days, subject.meetingsPerWeek);
    const passes = settings.allowOutsidePreference ? [true, false] : [true];
    type Best = { score: number; teacher: Teacher; days: Day[]; start: number; room: Room };
    let best = null as Best | null;

    for (const preferredOnly of passes) {
      for (const teacher of withCapacity) {
        const loadRatio = (teacherLoad.get(teacher.id) ?? 0) / Math.max(1, teacher.maxHours * 60);
        for (const [patternIdx, days] of patterns.entries()) {
          if (days.some((d) => teacher.unavailableDays.includes(d))) continue;
          if (days.some((d) => (teacherDaily.get(`${teacher.id}|${d}`) ?? 0) + duration > maxDaily)) continue;
          for (let start = window.start; start + duration <= window.end; start += slot) {
            const end = start + duration;
            const preferred = withinPreferred(teacher, start, end, settings);
            if (preferredOnly && !preferred) continue;
            if (!days.every((d) => teacherOcc.isFree(teacher.id, d, start, end))) continue;
            if (subject.group && !days.every((d) => groupOcc.isFree(groupKey(subject.group, section), d, start, end)))
              continue;
            const room = candidateRooms!.find((r) =>
              days.every((d) => roomAvailable(r, d, start, end, settings) && roomOcc.isFree(r.id, d, start, end)),
            );
            if (!room) continue;
            // Lower is better.
            let score = loadRatio * 100 + patternIdx * 4 + (start - window.start) / 60;
            const adjacent = days.filter((d) => teacherOcc.touches(teacher.id, d, start, end)).length;
            score -= adjacent * 3;
            if (!best || score < best.score) best = { score, teacher, days, start, room };
          }
        }
      }
      if (best) break;
    }

    if (!best) {
      const names = withCapacity.map((t) => t.name).join(', ');
      const extra = settings.allowOutsidePreference
        ? ''
        : ' Turning on "Allow classes outside preferred time" in Settings may help.';
      results.push({
        ...base,
        note: `No free time found where a qualified teacher (${names}), a ${subject.roomType} room${
          subject.group ? ` and group ${subject.group}-${section}` : ''
        } are all available.${extra}`,
      });
      continue;
    }

    const b = best;
    const placed: Assignment = {
      ...base,
      teacherId: b.teacher.id,
      roomId: b.room.id,
      days: sortDays(b.days),
      start: b.start,
      end: b.start + duration,
    };
    book(placed, subject);
    results.push(placed);
  }

  results.sort((a, b) => a.subjectCode.localeCompare(b.subjectCode) || a.section.localeCompare(b.section));
  return { generatedAt: new Date().toISOString(), assignments: results };
}

// ---------------------------------------------------------------------------
// Validation: conflicts the chair must resolve, and warnings worth a look.
// ---------------------------------------------------------------------------

export function describeAssignment(a: Assignment): string {
  return `${a.subjectCode}-${a.section}`;
}

export function validate(data: AppData): Issue[] {
  const { subjects, teachers, rooms, settings, schedule } = data;
  const issues: Issue[] = [];
  const subjectByCode = new Map(subjects.map((s) => [norm(s.code), s]));
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const roomById = new Map(rooms.map((r) => [r.id, r]));

  // --- input checks -------------------------------------------------------
  const dupes = <T,>(items: T[], key: (t: T) => string) => {
    const seen = new Map<string, number>();
    items.forEach((i) => seen.set(norm(key(i)), (seen.get(norm(key(i))) ?? 0) + 1));
    return [...seen.entries()].filter(([k, n]) => k && n > 1).map(([k]) => k);
  };
  dupes(subjects, (s) => s.code).forEach((c) =>
    issues.push({ severity: 'warning', message: `Subject code "${c.toUpperCase()}" is listed more than once.` }),
  );
  dupes(rooms, (r) => r.name).forEach((c) =>
    issues.push({ severity: 'warning', message: `Room "${c}" is listed more than once.` }),
  );
  dupes(teachers, (t) => t.name).forEach((c) =>
    issues.push({ severity: 'warning', message: `Teacher "${c}" is listed more than once.` }),
  );
  // Once a schedule exists, unplaced sections carry these reasons themselves.
  for (const s of schedule ? [] : subjects) {
    if (qualifiedTeachers(teachers, s.code).length === 0)
      issues.push({ severity: 'conflict', subjectCode: s.code, message: `${s.code}: no teacher can teach this subject.` });
    if (roomsOfType(rooms, s.roomType).length === 0)
      issues.push({
        severity: 'conflict',
        subjectCode: s.code,
        message: `${s.code}: no room of type "${s.roomType || '(blank)'}".`,
      });
  }
  for (const t of teachers) {
    const unknown = t.subjects.filter((c) => !subjectByCode.has(norm(c)));
    if (unknown.length)
      issues.push({
        severity: 'warning',
        teacherId: t.id,
        message: `${t.name} lists subject(s) not in the subject list: ${unknown.join(', ')}.`,
      });
  }

  if (!schedule) return issues;

  // --- schedule checks ----------------------------------------------------
  const placed = schedule.assignments.filter(isPlaced);
  for (const a of schedule.assignments) {
    if (!isPlaced(a)) {
      issues.push({
        severity: 'conflict',
        assignmentId: a.id,
        subjectCode: a.subjectCode,
        message: `${describeAssignment(a)} is not scheduled.${a.note ? ' ' + a.note : ''}`,
      });
    }
  }

  // Missing sections (subject sections increased after generating).
  for (const s of subjects) {
    for (let i = 0; i < s.sections; i++) {
      const sec = sectionLabel(i);
      if (!schedule.assignments.some((a) => norm(a.subjectCode) === norm(s.code) && a.section === sec))
        issues.push({
          severity: 'warning',
          subjectCode: s.code,
          message: `${s.code}-${sec} is not in the schedule yet. Generate again to add it.`,
        });
    }
  }

  const pairCheck = (
    keyOf: (a: Assignment) => string | null,
    label: (a: Assignment, b: Assignment) => string,
  ) => {
    const byKey = new Map<string, Assignment[]>();
    for (const a of placed) {
      const k = keyOf(a);
      if (!k) continue;
      byKey.set(k, [...(byKey.get(k) ?? []), a]);
    }
    for (const list of byKey.values()) {
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const shared = a.days.filter((d) => b.days.includes(d));
          if (shared.length && overlaps(a.start!, a.end!, b.start!, b.end!)) {
            issues.push({ severity: 'conflict', assignmentId: a.id, message: label(a, b) });
            issues.push({ severity: 'conflict', assignmentId: b.id, message: label(b, a) });
          }
        }
    }
  };
  const when = (a: Assignment) => `${formatDaysShort(a.days)} ${formatRange(a.start, a.end)}`;
  pairCheck(
    (a) => a.teacherId,
    (a, b) =>
      `${teacherById.get(a.teacherId!)?.name ?? 'Teacher'} is double-booked: ${describeAssignment(a)} and ${describeAssignment(b)} (${when(b)}).`,
  );
  pairCheck(
    (a) => a.roomId,
    (a, b) =>
      `Room ${roomById.get(a.roomId!)?.name ?? '?'} is double-booked: ${describeAssignment(a)} and ${describeAssignment(b)} (${when(b)}).`,
  );
  pairCheck(
    (a) => {
      const g = subjectByCode.get(norm(a.subjectCode))?.group;
      return g ? groupKey(g, a.section) : null;
    },
    (a, b) =>
      `Students of ${subjectByCode.get(norm(a.subjectCode))?.group}-${a.section} have overlapping classes: ${describeAssignment(a)} and ${describeAssignment(b)}.`,
  );

  // Per-assignment checks
  for (const a of placed) {
    const t = teacherById.get(a.teacherId!);
    const r = roomById.get(a.roomId!);
    const s = subjectByCode.get(norm(a.subjectCode));
    const tag = describeAssignment(a);
    if (!t) {
      issues.push({ severity: 'conflict', assignmentId: a.id, message: `${tag}: assigned teacher no longer exists.` });
      continue;
    }
    if (!r) {
      issues.push({ severity: 'conflict', assignmentId: a.id, message: `${tag}: assigned room no longer exists.` });
      continue;
    }
    if (!s) issues.push({ severity: 'warning', assignmentId: a.id, message: `${tag}: subject is no longer in the subject list.` });
    if (!teacherCanTeach(t, a.subjectCode))
      issues.push({ severity: 'warning', assignmentId: a.id, message: `${tag}: ${t.name} is not listed for ${a.subjectCode}.` });
    const badDays = a.days.filter((d) => t.unavailableDays.includes(d));
    if (badDays.length)
      issues.push({
        severity: 'conflict',
        assignmentId: a.id,
        message: `${tag}: ${t.name} is unavailable on ${badDays.join(', ')}.`,
      });
    if (!withinPreferred(t, a.start!, a.end!, settings))
      issues.push({
        severity: 'warning',
        assignmentId: a.id,
        teacherId: t.id,
        message: `${tag}: outside ${t.name}'s preferred time (${t.preferred.join(', ')}).`,
      });
    const unavailable = a.days.filter((d) => !roomAvailable(r, d, a.start!, a.end!, settings));
    if (unavailable.length)
      issues.push({
        severity: 'conflict',
        assignmentId: a.id,
        message: `${tag}: room ${r.name} is not available on ${unavailable.join(', ')} at ${formatRange(a.start, a.end)}.`,
      });
    if (s && norm(s.roomType) !== norm(r.type))
      issues.push({
        severity: 'warning',
        assignmentId: a.id,
        message: `${tag}: needs a ${s.roomType} room but ${r.name} is ${r.type}.`,
      });
  }

  // Teacher load checks
  for (const t of teachers) {
    const mine = placed.filter((a) => a.teacherId === t.id);
    const minutes = mine.reduce((n, a) => n + assignmentMinutes(a), 0);
    if (minutes > t.maxHours * 60)
      issues.push({
        severity: 'conflict',
        teacherId: t.id,
        message: `${t.name} has ${fmtHours(minutes)} h, over the max load of ${t.maxHours} h.`,
      });
    if (settings.maxHoursPerDay > 0) {
      for (const d of settings.days) {
        const daily = mine.filter((a) => a.days.includes(d)).reduce((n, a) => n + (a.end! - a.start!), 0);
        if (daily > settings.maxHoursPerDay * 60)
          issues.push({
            severity: 'warning',
            teacherId: t.id,
            message: `${t.name} teaches ${fmtHours(daily)} h on ${d}, more than the ${settings.maxHoursPerDay} h daily limit.`,
          });
      }
    }
    if (mine.length === 0)
      issues.push({ severity: 'warning', teacherId: t.id, message: `${t.name} has no classes assigned.` });
  }

  return issues;
}

export function fmtHours(minutes: number): string {
  const h = minutes / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

export function teacherMinutes(schedule: Schedule | null, teacherId: string): number {
  if (!schedule) return 0;
  return schedule.assignments
    .filter((a) => a.teacherId === teacherId && isPlaced(a))
    .reduce((n, a) => n + assignmentMinutes(a), 0);
}

// ---------------------------------------------------------------------------
// Suggestions for fixing one assignment by hand
// ---------------------------------------------------------------------------

export interface SlotSuggestion {
  teacherId: string;
  roomId: string;
  days: Day[];
  start: number;
  end: number;
  preferred: boolean;
  overLoad: boolean;
}

/**
 * Free (teacher, days, time, room) options for one assignment, given everything else stays put.
 * Includes teachers who would go over their max load (flagged) so the chair can decide.
 */
export function suggestSlots(data: AppData, assignment: Assignment, limit = 12): SlotSuggestion[] {
  const { subjects, teachers, rooms, settings, schedule } = data;
  const subject = subjects.find((s) => norm(s.code) === norm(assignment.subjectCode));
  if (!subject || !schedule) return [];
  const others = schedule.assignments.filter((a) => a.id !== assignment.id && isPlaced(a));
  const subjectByCode = new Map(subjects.map((s) => [norm(s.code), s]));
  const teacherOcc = new Occupancy();
  const roomOcc = new Occupancy();
  const groupOcc = new Occupancy();
  const load = new Map<string, number>();
  for (const a of others) {
    const g = subjectByCode.get(norm(a.subjectCode))?.group;
    for (const d of a.days) {
      teacherOcc.add(a.teacherId!, d, a.start!, a.end!);
      roomOcc.add(a.roomId!, d, a.start!, a.end!);
      if (g) groupOcc.add(groupKey(g, a.section), d, a.start!, a.end!);
    }
    load.set(a.teacherId!, (load.get(a.teacherId!) ?? 0) + assignmentMinutes(a));
  }
  const duration = sessionMinutes(subject, settings);
  const weekly = duration * Math.max(1, Math.round(subject.meetingsPerWeek || 1));
  const window = schoolWindow(settings);
  const slot = settings.slotMinutes || 30;
  const candidateRooms = roomsOfType(rooms, subject.roomType);
  const patterns = dayPatterns(settings.days, subject.meetingsPerWeek);
  const out: Array<SlotSuggestion & { score: number }> = [];

  for (const teacher of qualifiedTeachers(teachers, subject.code)) {
    const overLoad = (load.get(teacher.id) ?? 0) + weekly > teacher.maxHours * 60;
    for (const [pi, days] of patterns.entries()) {
      if (days.some((d) => teacher.unavailableDays.includes(d))) continue;
      for (let start = window.start; start + duration <= window.end; start += slot) {
        const end = start + duration;
        if (!days.every((d) => teacherOcc.isFree(teacher.id, d, start, end))) continue;
        if (subject.group && !days.every((d) => groupOcc.isFree(groupKey(subject.group, assignment.section), d, start, end)))
          continue;
        const room = candidateRooms.find((r) =>
          days.every((d) => roomAvailable(r, d, start, end, settings) && roomOcc.isFree(r.id, d, start, end)),
        );
        if (!room) continue;
        const preferred = withinPreferred(teacher, start, end, settings);
        const score = (preferred ? 0 : 1000) + (overLoad ? 2000 : 0) + pi * 10 + (start - window.start) / 30;
        out.push({ teacherId: teacher.id, roomId: room.id, days: sortDays(days), start, end, preferred, overLoad, score });
      }
    }
  }
  out.sort((a, b) => a.score - b.score);
  // Keep variety: at most 3 suggestions per teacher+pattern.
  const seen = new Map<string, number>();
  const picked: SlotSuggestion[] = [];
  for (const o of out) {
    const k = `${o.teacherId}|${o.days.join()}`;
    if ((seen.get(k) ?? 0) >= 3) continue;
    seen.set(k, (seen.get(k) ?? 0) + 1);
    const { score: _score, ...rest } = o;
    void _score;
    picked.push(rest);
    if (picked.length >= limit) break;
  }
  return picked;
}
