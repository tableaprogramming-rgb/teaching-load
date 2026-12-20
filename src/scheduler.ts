import { newId } from './defaults';
import { schoolWindow, sortedPeriods, spanFor } from './periods';
import { formatDaysShort, formatRange, overlaps, sortDays } from './time';
import type { AppData, Assignment, AvailabilityBlock, Day, Issue, Room, Schedule, Settings, Subject, Teacher } from './types';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const norm = (s: string) => (s ?? '').trim().toLowerCase();

export const isLabRoom = (r: Room) => norm(r.type).startsWith('lab');
export const needsLab = (s: { component: string }) => s.component === 'Lab';
export const roomTypeLabel = (s: { component: string }) => (needsLab(s) ? 'Lab' : 'Lecture');

export function classLabel(a: { subjectCode: string; section: string; component: string }): string {
  return `${a.subjectCode}-${a.section}${a.component ? ` ${a.component}` : ''}`;
}

export function hasTime(s: { days: Day[]; start: number | null; end: number | null }): boolean {
  return s.days.length > 0 && s.start != null && s.end != null && s.end > s.start;
}

/** Contact hours per week implied by the days and time. */
export function scheduledHours(s: { days: Day[]; start: number | null; end: number | null }): number {
  return hasTime(s) ? (s.days.length * (s.end! - s.start!)) / 60 : 0;
}

export function isPlaced(a: Assignment): boolean {
  return !!a.teacherId && !!a.roomId && hasTime(a);
}

export function teacherCanTeach(t: Teacher, code: string): boolean {
  const c = norm(code);
  return t.subjects.some((s) => norm(s) === c);
}

export function qualifiedTeachers(teachers: Teacher[], code: string): Teacher[] {
  return teachers.filter((t) => teacherCanTeach(t, code));
}

export function roomsFor(rooms: Room[], s: { component: string }): Room[] {
  return rooms.filter((r) => isLabRoom(r) === needsLab(s));
}

/** Preferred part for this subject, if the teacher stated one. */
export function componentPref(t: Teacher, code: string): 'Lec' | 'Lab' | undefined {
  const key = Object.keys(t.componentPrefs).find((k) => norm(k) === norm(code));
  return key ? t.componentPrefs[key] : undefined;
}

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
  if (room.availability.length === 0)
  {
    const w = schoolWindow(settings);
    return settings.days.includes(day) && start >= w.start && end <= w.end;
  }
  return mergedBlocks(room.availability, day).some(([s, e]) => s <= start && end <= e);
}

/** True when every meeting falls inside the teacher's preferred times. No preferred times = anything goes. */
export function withinPreferred(t: Teacher, days: Day[], start: number, end: number): boolean {
  if (t.preferredTimes.length === 0) return true;
  return days.every((d) => mergedBlocks(t.preferredTimes, d).some(([s, e]) => s <= start && end <= e));
}

export const assignmentHours = (a: { days: Day[]; start: number | null; end: number | null }) => scheduledHours(a);

export function teacherUnits(schedule: Schedule | null, teacherId: string): number {
  if (!schedule) return 0;
  return schedule.assignments.filter((a) => a.teacherId === teacherId && hasTime(a)).reduce((n, a) => n + a.units, 0);
}

export function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

// ---------------------------------------------------------------------------
// Keeping the schedule in step with the subject list
// ---------------------------------------------------------------------------

function fromSubject(s: Subject): Omit<Assignment, 'id' | 'teacherId' | 'roomId' | 'locked'> {
  return {
    subjectId: s.id,
    subjectCode: s.code,
    section: s.section,
    component: s.component,
    days: sortDays(s.days),
    start: s.start,
    end: s.end,
    units: s.units,
  };
}

/**
 * Subjects carry the days and times. After a subject is edited, added or removed,
 * bring the schedule's copies up to date (new subjects appear unassigned).
 */
export function syncSchedule(data: AppData): AppData {
  if (!data.schedule) return data;
  const byId = new Map(data.schedule.assignments.map((a) => [a.subjectId, a]));
  let changed = data.schedule.assignments.length !== data.subjects.length;
  const assignments = data.subjects.map((s) => {
    const a = byId.get(s.id);
    const fresh = fromSubject(s);
    if (!a) {
      changed = true;
      return { ...fresh, id: newId(), teacherId: null, roomId: null, locked: false };
    }
    const same =
      a.subjectCode === fresh.subjectCode &&
      a.section === fresh.section &&
      a.component === fresh.component &&
      a.start === fresh.start &&
      a.end === fresh.end &&
      a.units === fresh.units &&
      a.days.join() === fresh.days.join();
    if (same) return a;
    changed = true;
    return { ...a, ...fresh };
  });
  return changed ? { ...data, schedule: { ...data.schedule, assignments } } : data;
}

// ---------------------------------------------------------------------------
// Occupancy tracking
// ---------------------------------------------------------------------------

class Occupancy {
  private map = new Map<string, Array<[number, number, string]>>();
  add(key: string, days: Day[], start: number, end: number, tag: string) {
    for (const d of days) {
      const k = `${key}|${d}`;
      const list = this.map.get(k) ?? [];
      list.push([start, end, tag]);
      this.map.set(k, list);
    }
  }
  remove(key: string, tag: string) {
    for (const [k, list] of this.map) {
      if (k.startsWith(`${key}|`))
        this.map.set(
          k,
          list.filter((x) => x[2] !== tag),
        );
    }
  }
  clashes(key: string, days: Day[], start: number, end: number, ignoreTag?: string): string[] {
    const out = new Set<string>();
    for (const d of days)
      for (const [s, e, tag] of this.map.get(`${key}|${d}`) ?? [])
        if (tag !== ignoreTag && overlaps(s, e, start, end)) out.add(tag);
    return [...out];
  }
  minutesOn(key: string, day: Day): number {
    return (this.map.get(`${key}|${day}`) ?? []).reduce((n, [s, e]) => n + (e - s), 0);
  }
}

// ---------------------------------------------------------------------------
// Generator: the times are fixed; pick a room (if not given) and a teacher.
// ---------------------------------------------------------------------------

interface Ctx {
  data: AppData;
  teacherOcc: Occupancy;
  load: Map<string, number>;
  byId: Map<string, Assignment>;
}

type Verdict = { ok: true; score: number } | { ok: false; reason: string };

/** Can teacher t take assignment a, given everything already booked? Lower score is better. */
function evaluate(ctx: Ctx, t: Teacher, a: Assignment): Verdict {
  const { settings } = ctx.data;
  if (!hasTime(a)) return { ok: false, reason: 'no time set' };
  if (a.days.some((d) => t.unavailableDays.includes(d))) return { ok: false, reason: 'unavailable that day' };
  const load = ctx.load.get(t.id) ?? 0;
  if (load + a.units > t.targetUnits + 1e-9) return { ok: false, reason: 'would go over target units' };
  if (ctx.teacherOcc.clashes(t.id, a.days, a.start!, a.end!).length) return { ok: false, reason: 'busy at that time' };
  if (settings.maxHoursPerDay > 0) {
    const len = a.end! - a.start!;
    if (a.days.some((d) => ctx.teacherOcc.minutesOn(t.id, d) + len > settings.maxHoursPerDay * 60))
      return { ok: false, reason: 'daily hour limit' };
  }
  const preferred = withinPreferred(t, a.days, a.start!, a.end!);
  if (!preferred && !settings.allowOutsidePreference) return { ok: false, reason: 'outside preferred times' };
  let score = 0;
  if (!preferred) score += 100;
  const pref = a.component ? componentPref(t, a.subjectCode) : undefined;
  if (pref && pref === a.component) score -= 20;
  if (pref && pref !== a.component) score += 30;
  // Fill teachers toward their target evenly.
  score += ((load + a.units) / Math.max(1, t.targetUnits)) * 40;
  return { ok: true, score };
}

function book(ctx: Ctx, a: Assignment) {
  ctx.teacherOcc.add(a.teacherId!, a.days, a.start!, a.end!, a.id);
  ctx.load.set(a.teacherId!, (ctx.load.get(a.teacherId!) ?? 0) + a.units);
}

function unbook(ctx: Ctx, a: Assignment) {
  ctx.teacherOcc.remove(a.teacherId!, a.id);
  ctx.load.set(a.teacherId!, (ctx.load.get(a.teacherId!) ?? 0) - a.units);
}

function bestTeacher(ctx: Ctx, candidates: Teacher[], a: Assignment, exclude?: string): Teacher | null {
  let best: { t: Teacher; score: number } | null = null;
  for (const t of candidates) {
    if (t.id === exclude) continue;
    const v = evaluate(ctx, t, a);
    if (v.ok && (!best || v.score < best.score)) best = { t, score: v.score };
  }
  return best?.t ?? null;
}

export function generateSchedule(data: AppData): Schedule {
  const { subjects, teachers, rooms, settings } = data;
  const prev = new Map((data.schedule?.assignments ?? []).map((a) => [a.subjectId, a]));
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const roomByName = new Map(rooms.map((r) => [norm(r.name), r]));
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  const assignments: Assignment[] = subjects.map((s) => {
    const old = prev.get(s.id);
    const keep = !!old?.locked;
    return {
      ...fromSubject(s),
      id: old?.id ?? newId(),
      teacherId: keep && old!.teacherId && teacherById.has(old!.teacherId) ? old!.teacherId : null,
      roomId: keep && old!.roomId && roomById.has(old!.roomId) ? old!.roomId : null,
      locked: keep,
    };
  });

  // ---- rooms ---------------------------------------------------------------
  const roomOcc = new Occupancy();
  for (const a of assignments) {
    if (!hasTime(a)) continue;
    const named = subjectById.get(a.subjectId)?.room;
    if (!a.roomId && named) a.roomId = roomByName.get(norm(named))?.id ?? null;
    if (a.roomId) roomOcc.add(a.roomId, a.days, a.start!, a.end!, a.id);
  }
  const needRoom = assignments
    .filter((a) => hasTime(a) && !a.roomId && !subjectById.get(a.subjectId)?.room)
    .sort((a, b) => assignmentHours(b) - assignmentHours(a));
  for (const a of needRoom) {
    const room = roomsFor(rooms, a)
      .sort((x, y) => (x.capacity ?? Infinity) - (y.capacity ?? Infinity) || x.name.localeCompare(y.name))
      .find(
        (r) =>
          a.days.every((d) => roomAvailable(r, d, a.start!, a.end!, settings)) &&
          roomOcc.clashes(r.id, a.days, a.start!, a.end!).length === 0,
      );
    if (room) {
      a.roomId = room.id;
      roomOcc.add(room.id, a.days, a.start!, a.end!, a.id);
    }
  }

  // ---- teachers ------------------------------------------------------------
  const ctx: Ctx = { data, teacherOcc: new Occupancy(), load: new Map(), byId: new Map(assignments.map((a) => [a.id, a])) };
  for (const a of assignments) if (a.teacherId && hasTime(a)) book(ctx, a);

  const todo = assignments
    .filter((a) => !a.teacherId && hasTime(a))
    .map((a) => ({ a, q: qualifiedTeachers(teachers, a.subjectCode) }))
    .sort((x, y) => x.q.length - y.q.length || y.a.units - x.a.units || (x.a.start ?? 0) - (y.a.start ?? 0));

  const failed: Array<{ a: Assignment; q: Teacher[] }> = [];
  for (const item of todo) {
    const t = bestTeacher(ctx, item.q, item.a);
    if (t) {
      item.a.teacherId = t.id;
      book(ctx, item.a);
    } else failed.push(item);
  }

  // ---- repair: free a qualified teacher by handing one of their classes to someone else
  for (const { a, q } of failed) {
    let done = false;
    for (const t of q) {
      if (done) break;
      const clashing = ctx.teacherOcc.clashes(t.id, a.days, a.start!, a.end!);
      const pool = clashing.length ? clashing : assignments.filter((x) => x.teacherId === t.id).map((x) => x.id);
      for (const bid of pool) {
        const b = ctx.byId.get(bid)!;
        if (b.locked) continue;
        unbook(ctx, b);
        b.teacherId = null;
        const okForA = evaluate(ctx, t, a).ok;
        if (okForA) {
          a.teacherId = t.id;
          book(ctx, a);
          const t2 = bestTeacher(ctx, qualifiedTeachers(teachers, b.subjectCode), b, t.id);
          if (t2) {
            b.teacherId = t2.id;
            book(ctx, b);
            done = true;
            break;
          }
          unbook(ctx, a);
          a.teacherId = null;
        }
        b.teacherId = t.id;
        book(ctx, b);
      }
    }
  }

  // ---- notes for what is left --------------------------------------------
  for (const a of assignments) {
    if (!hasTime(a)) {
      a.note = 'This subject has no days or time set. Add them in the Subjects tab.';
      continue;
    }
    const notes: string[] = [];
    if (!a.roomId) {
      const named = subjectById.get(a.subjectId)?.room;
      notes.push(
        named && !roomByName.has(norm(named))
          ? `Room "${named}" is not in the room list.`
          : `No ${roomTypeLabel(a)} room is free on ${formatDaysShort(a.days)} ${formatRange(a.start, a.end)}.`,
      );
    }
    if (!a.teacherId) {
      const q = qualifiedTeachers(teachers, a.subjectCode);
      if (q.length === 0) notes.push(`No teacher is listed as able to teach ${a.subjectCode}.`);
      else
        notes.push(
          `No qualified teacher is free (${q
            .map((t) => {
              const v = evaluate(ctx, t, a);
              return `${t.name}: ${v.ok ? 'available' : v.reason}`;
            })
            .join('; ')}).`,
        );
    }
    if (notes.length) a.note = notes.join(' ');
  }

  return { generatedAt: new Date().toISOString(), assignments };
}

// ---------------------------------------------------------------------------
// Validation: conflicts the chair must resolve, and warnings worth a look.
// ---------------------------------------------------------------------------

export function validate(data: AppData): Issue[] {
  const { subjects, teachers, rooms, settings, schedule } = data;
  const issues: Issue[] = [];
  const codes = new Set(subjects.map((s) => norm(s.code)));
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  // --- input checks -------------------------------------------------------
  const seen = new Map<string, number>();
  for (const s of subjects) {
    const k = classLabel({ subjectCode: s.code.toUpperCase(), section: s.section.toUpperCase(), component: s.component });
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  for (const [k, n] of seen) if (n > 1) issues.push({ severity: 'warning', message: `${k} is listed ${n} times.` });
  for (const s of subjects) {
    if (!hasTime(s)) continue;
    const h = scheduledHours(s);
    if (Math.abs(h - s.units) > 0.01)
      issues.push({
        severity: 'warning',
        subjectCode: s.code,
        message: `${classLabel({ subjectCode: s.code, section: s.section, component: s.component })}: ${fmtNum(s.units)} units, but its schedule (${formatDaysShort(s.days)} ${formatRange(s.start, s.end)}) is ${fmtNum(h)} hours a week.`,
      });
  }
  if (sortedPeriods(settings).length)
    for (const s of subjects)
      if (hasTime(s) && !spanFor(settings, s.start, s.end))
        issues.push({
          severity: 'warning',
          subjectCode: s.code,
          message: `${classLabel({ subjectCode: s.code, section: s.section, component: s.component })}: ${formatRange(s.start, s.end)} does not match the time periods in Settings.`,
        });
  for (const t of teachers) {
    const unknown = t.subjects.filter((c) => !codes.has(norm(c)));
    if (unknown.length)
      issues.push({
        severity: 'warning',
        teacherId: t.id,
        message: `${t.name} lists subject(s) not in the subject list: ${unknown.join(', ')}.`,
      });
  }
  if (!schedule) {
    for (const s of subjects)
      if (!hasTime(s))
        issues.push({
          severity: 'conflict',
          subjectCode: s.code,
          message: `${classLabel({ subjectCode: s.code, section: s.section, component: s.component })} has no days or time.`,
        });
    for (const code of codes)
      if (qualifiedTeachers(teachers, code).length === 0)
        issues.push({ severity: 'conflict', subjectCode: code, message: `${code.toUpperCase()}: no teacher can teach this subject.` });
    return issues;
  }

  // --- schedule checks ----------------------------------------------------
  for (const a of schedule.assignments) {
    if (!isPlaced(a)) {
      const what = !hasTime(a)
        ? 'has no time'
        : !a.teacherId && !a.roomId
          ? 'has no teacher or room'
          : !a.teacherId
            ? 'has no teacher'
            : 'has no room';
      issues.push({
        severity: 'conflict',
        assignmentId: a.id,
        subjectCode: a.subjectCode,
        message: `${classLabel(a)} ${what}.${a.note ? ' ' + a.note : ''}`,
      });
    }
  }

  const timed = schedule.assignments.filter(hasTime);
  const pairCheck = (keyOf: (a: Assignment) => string | null, label: (a: Assignment, b: Assignment) => string) => {
    const byKey = new Map<string, Assignment[]>();
    for (const a of timed) {
      const k = keyOf(a);
      if (k) byKey.set(k, [...(byKey.get(k) ?? []), a]);
    }
    for (const list of byKey.values())
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          if (a.days.some((d) => b.days.includes(d)) && overlaps(a.start!, a.end!, b.start!, b.end!)) {
            issues.push({ severity: 'conflict', assignmentId: a.id, message: label(a, b) });
            issues.push({ severity: 'conflict', assignmentId: b.id, message: label(b, a) });
          }
        }
  };
  const when = (a: Assignment) => `${formatDaysShort(a.days)} ${formatRange(a.start, a.end)}`;
  pairCheck(
    (a) => a.teacherId,
    (a, b) => `${teacherById.get(a.teacherId!)?.name ?? 'Teacher'} is double-booked: ${classLabel(a)} and ${classLabel(b)} (${when(b)}).`,
  );
  pairCheck(
    (a) => a.roomId,
    (a, b) => `Room ${roomById.get(a.roomId!)?.name ?? '?'} is double-booked: ${classLabel(a)} and ${classLabel(b)} (${when(b)}).`,
  );
  pairCheck(
    (a) => {
      const g = subjectById.get(a.subjectId)?.group;
      return g ? `${norm(g)}|${norm(a.section)}` : null;
    },
    (a, b) =>
      `Students of ${subjectById.get(a.subjectId)?.group}-${a.section} have overlapping classes: ${classLabel(a)} and ${classLabel(b)}.`,
  );

  for (const a of timed) {
    const tag = classLabel(a);
    const r = a.roomId ? roomById.get(a.roomId) : undefined;
    if (a.roomId && !r) issues.push({ severity: 'conflict', assignmentId: a.id, message: `${tag}: assigned room no longer exists.` });
    if (r) {
      const unavailable = a.days.filter((d) => !roomAvailable(r, d, a.start!, a.end!, settings));
      if (unavailable.length)
        issues.push({
          severity: 'conflict',
          assignmentId: a.id,
          message: `${tag}: room ${r.name} is not available on ${unavailable.join(', ')} at ${formatRange(a.start, a.end)}.`,
        });
      if (isLabRoom(r) !== needsLab(a))
        issues.push({
          severity: 'warning',
          assignmentId: a.id,
          message: `${tag}: needs a ${roomTypeLabel(a)} room but ${r.name} is ${r.type}.`,
        });
    }
    if (!a.teacherId) continue;
    const t = teacherById.get(a.teacherId);
    if (!t) {
      issues.push({ severity: 'conflict', assignmentId: a.id, message: `${tag}: assigned teacher no longer exists.` });
      continue;
    }
    if (!teacherCanTeach(t, a.subjectCode))
      issues.push({ severity: 'warning', assignmentId: a.id, message: `${tag}: ${t.name} is not listed for ${a.subjectCode}.` });
    const badDays = a.days.filter((d) => t.unavailableDays.includes(d));
    if (badDays.length)
      issues.push({ severity: 'conflict', assignmentId: a.id, message: `${tag}: ${t.name} is unavailable on ${badDays.join(', ')}.` });
    if (!withinPreferred(t, a.days, a.start!, a.end!))
      issues.push({
        severity: 'warning',
        assignmentId: a.id,
        teacherId: t.id,
        message: `${tag} (${when(a)}): outside ${t.name}'s preferred times.`,
      });
    const pref = a.component ? componentPref(t, a.subjectCode) : undefined;
    if (pref && pref !== a.component)
      issues.push({
        severity: 'warning',
        assignmentId: a.id,
        teacherId: t.id,
        message: `${tag}: ${t.name} prefers the ${pref === 'Lab' ? 'laboratory' : 'lecture'} part of ${a.subjectCode}.`,
      });
  }

  for (const t of teachers) {
    const mine = timed.filter((a) => a.teacherId === t.id);
    const units = mine.reduce((n, a) => n + a.units, 0);
    // The generator never goes past the target, but the chair may assign more by hand.
    if (units > t.targetUnits + 1e-9)
      issues.push({
        severity: 'warning',
        teacherId: t.id,
        message: `${t.name} is overloaded: ${fmtNum(units)} units against a target of ${fmtNum(t.targetUnits)}.`,
      });
    else if (units < t.targetUnits - 1e-9)
      issues.push({
        severity: 'warning',
        teacherId: t.id,
        message:
          units === 0
            ? `${t.name} has no classes yet (target ${fmtNum(t.targetUnits)} units).`
            : `${t.name} is underloaded: ${fmtNum(units)} of ${fmtNum(t.targetUnits)} target units.`,
      });
    if (settings.maxHoursPerDay > 0)
      for (const d of settings.days) {
        const daily = mine.filter((a) => a.days.includes(d)).reduce((n, a) => n + (a.end! - a.start!), 0);
        if (daily > settings.maxHoursPerDay * 60)
          issues.push({
            severity: 'warning',
            teacherId: t.id,
            message: `${t.name} teaches ${fmtNum(daily / 60)} h on ${d}, more than the ${settings.maxHoursPerDay} h daily limit.`,
          });
      }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Options for staffing one class by hand
// ---------------------------------------------------------------------------

export interface TeacherOption {
  teacher: Teacher;
  qualified: boolean;
  free: boolean;
  reason: string;
  preferred: boolean;
  prefersOther: boolean;
  units: number;
}

/** Every teacher, with whether they could take this class while everything else stays put. */
export function teacherOptions(data: AppData, a: Assignment): TeacherOption[] {
  const schedule = data.schedule;
  if (!schedule || !hasTime(a)) return [];
  const ctx: Ctx = { data, teacherOcc: new Occupancy(), load: new Map(), byId: new Map() };
  for (const x of schedule.assignments) if (x.id !== a.id && x.teacherId && hasTime(x)) book(ctx, x);
  return data.teachers
    .map((t) => {
      const v = evaluate(ctx, t, a);
      const pref = a.component ? componentPref(t, a.subjectCode) : undefined;
      return {
        teacher: t,
        qualified: teacherCanTeach(t, a.subjectCode),
        free: v.ok,
        reason: v.ok ? '' : v.reason,
        preferred: withinPreferred(t, a.days, a.start!, a.end!),
        prefersOther: !!pref && pref !== a.component,
        units: ctx.load.get(t.id) ?? 0,
        score: v.ok ? v.score : 1e9,
      };
    })
    .sort(
      (x, y) =>
        Number(y.qualified) - Number(x.qualified) || x.score - y.score || x.teacher.name.localeCompare(y.teacher.name),
    )
    .map(({ score, ...rest }) => (void score, rest));
}

/** Rooms of the right type that are open and free for this class. */
export function freeRooms(data: AppData, a: Assignment): Room[] {
  if (!data.schedule || !hasTime(a)) return [];
  const others = data.schedule.assignments.filter((x) => x.id !== a.id && x.roomId && hasTime(x));
  return roomsFor(data.rooms, a).filter(
    (r) =>
      a.days.every((d) => roomAvailable(r, d, a.start!, a.end!, data.settings)) &&
      !others.some(
        (x) => x.roomId === r.id && x.days.some((d) => a.days.includes(d)) && overlaps(x.start!, x.end!, a.start!, a.end!),
      ),
  );
}
