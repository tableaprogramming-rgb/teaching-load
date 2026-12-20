import Papa from 'papaparse';
import { newId } from './defaults';
import { formatTime, parseDays, parsePeriods, parseTime } from './time';
import type { AvailabilityBlock, Day, Room, Settings, Subject, Teacher } from './types';

export interface ImportResult<T> {
  items: T[];
  errors: string[];
}

type Row = Record<string, string>;

function parseRows(text: string): { rows: Row[]; errors: string[] } {
  const res = Papa.parse<Row>(text.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) =>
      h
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, ''),
    transform: (v) => (typeof v === 'string' ? v.trim() : v),
  });
  const errors = res.errors.map((e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`);
  return { rows: res.data, errors };
}

function pick(row: Row, ...keys: string[]): string {
  for (const k of keys) if (row[k] != null && row[k] !== '') return row[k];
  return '';
}

function num(v: string, fallback: number): number {
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) && v !== '' ? n : fallback;
}

const listSplit = (v: string) =>
  v
    .split(/[;,|/]+/)
    .map((x) => x.trim())
    .filter(Boolean);

// ---------------------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------------------

export function importSubjects(text: string): ImportResult<Subject> {
  const { rows, errors } = parseRows(text);
  const items: Subject[] = [];
  rows.forEach((row, i) => {
    const line = i + 2;
    const code = pick(row, 'code', 'subject_code', 'subject');
    if (!code) {
      errors.push(`Row ${line}: missing subject code.`);
      return;
    }
    const hours = num(pick(row, 'hours_per_week', 'hours', 'contact_hours', 'units'), NaN);
    if (!Number.isFinite(hours) || hours <= 0) {
      errors.push(`Row ${line} (${code}): hours_per_week must be a positive number.`);
      return;
    }
    items.push({
      id: newId(),
      code,
      title: pick(row, 'title', 'description', 'name', 'subject_title'),
      hoursPerWeek: hours,
      meetingsPerWeek: Math.max(1, Math.round(num(pick(row, 'meetings_per_week', 'meetings', 'sessions_per_week', 'sessions'), 2))),
      roomType: pick(row, 'room_type', 'type') || 'Lecture',
      sections: Math.max(0, Math.round(num(pick(row, 'sections', 'no_of_sections', 'section_count'), 1))),
      group: pick(row, 'group', 'block', 'year_level', 'program'),
    });
  });
  return { items, errors };
}

export function exportSubjects(subjects: Subject[]): string {
  return Papa.unparse(
    subjects.map((s) => ({
      code: s.code,
      title: s.title,
      hours_per_week: s.hoursPerWeek,
      meetings_per_week: s.meetingsPerWeek,
      room_type: s.roomType,
      sections: s.sections,
      group: s.group,
    })),
    { columns: ['code', 'title', 'hours_per_week', 'meetings_per_week', 'room_type', 'sections', 'group'] },
  );
}

// ---------------------------------------------------------------------------
// Rooms (one row per availability block; repeat the room name for more blocks)
// ---------------------------------------------------------------------------

export function importRooms(text: string, settings: Settings): ImportResult<Room> {
  const { rows, errors } = parseRows(text);
  const byName = new Map<string, Room>();
  rows.forEach((row, i) => {
    const line = i + 2;
    const name = pick(row, 'room', 'name', 'room_name');
    if (!name) {
      errors.push(`Row ${line}: missing room name.`);
      return;
    }
    const key = name.toLowerCase();
    let room = byName.get(key);
    if (!room) {
      room = {
        id: newId(),
        name,
        type: pick(row, 'type', 'room_type') || 'Lecture',
        capacity: pick(row, 'capacity') ? num(pick(row, 'capacity'), 0) : null,
        availability: [],
      };
      byName.set(key, room);
    }
    const daysRaw = pick(row, 'days', 'day', 'available_days');
    const startRaw = pick(row, 'start', 'from', 'start_time', 'available_from');
    const endRaw = pick(row, 'end', 'to', 'end_time', 'available_to');
    if (!daysRaw && !startRaw && !endRaw) return; // no restriction: always available
    const days = daysRaw ? parseDays(daysRaw, settings.days) : [...settings.days];
    const start = startRaw ? parseTime(startRaw) : Math.min(...Object.values(settings.periods).map((p) => p.start));
    const end = endRaw ? parseTime(endRaw) : Math.max(...Object.values(settings.periods).map((p) => p.end));
    if (!days) {
      errors.push(`Row ${line} (${name}): could not read days "${daysRaw}".`);
      return;
    }
    if (start == null || end == null || end <= start) {
      errors.push(`Row ${line} (${name}): invalid time range "${startRaw}" to "${endRaw}".`);
      return;
    }
    for (const day of days) room.availability.push({ day, start, end });
  });
  return { items: [...byName.values()], errors };
}

export function exportRooms(rooms: Room[]): string {
  const rows: Record<string, string | number>[] = [];
  for (const r of rooms) {
    const base = { room: r.name, type: r.type, capacity: r.capacity ?? '' };
    const groups = groupBlocks(r.availability);
    if (groups.length === 0) rows.push({ ...base, days: '', start: '', end: '' });
    for (const g of groups)
      rows.push({ ...base, days: g.days.join(';'), start: formatTime(g.start), end: formatTime(g.end) });
  }
  return Papa.unparse(rows, { columns: ['room', 'type', 'capacity', 'days', 'start', 'end'] });
}

/** Group availability blocks that share the same time range: [{days:[Mon,Tue], start, end}] */
export function groupBlocks(blocks: AvailabilityBlock[]): Array<{ days: Day[]; start: number; end: number }> {
  const map = new Map<string, { days: Day[]; start: number; end: number }>();
  for (const b of blocks) {
    const k = `${b.start}-${b.end}`;
    const g = map.get(k) ?? { days: [], start: b.start, end: b.end };
    if (!g.days.includes(b.day)) g.days.push(b.day);
    map.set(k, g);
  }
  return [...map.values()].sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------------------
// Teachers
// ---------------------------------------------------------------------------

export function importTeachers(text: string, settings: Settings): ImportResult<Teacher> {
  const { rows, errors } = parseRows(text);
  const items: Teacher[] = [];
  rows.forEach((row, i) => {
    const line = i + 2;
    const name = pick(row, 'name', 'teacher', 'teacher_name', 'faculty');
    if (!name) {
      errors.push(`Row ${line}: missing teacher name.`);
      return;
    }
    const prefRaw = pick(row, 'preferred_time', 'preferred', 'preference', 'schedule', 'preferred_schedule');
    const preferred = parsePeriods(prefRaw);
    if (prefRaw && preferred.length === 0)
      errors.push(`Row ${line} (${name}): preferred time "${prefRaw}" not recognized; treating as no preference.`);
    const unavailRaw = pick(row, 'unavailable_days', 'unavailable', 'days_off');
    const unavailableDays = unavailRaw ? parseDays(unavailRaw, settings.days) : [];
    if (unavailableDays === null)
      errors.push(`Row ${line} (${name}): could not read unavailable days "${unavailRaw}"; ignored.`);
    items.push({
      id: newId(),
      name,
      subjects: listSplit(pick(row, 'subjects', 'subject_codes', 'can_teach')),
      preferred,
      maxHours: num(pick(row, 'max_hours', 'max_load', 'max_hours_per_week', 'load'), 24),
      unavailableDays: unavailableDays ?? [],
    });
  });
  return { items, errors };
}

export function exportTeachers(teachers: Teacher[]): string {
  return Papa.unparse(
    teachers.map((t) => ({
      name: t.name,
      subjects: t.subjects.join(';'),
      preferred_time: t.preferred.join(';'),
      max_hours: t.maxHours,
      unavailable_days: t.unavailableDays.join(';'),
    })),
    { columns: ['name', 'subjects', 'preferred_time', 'max_hours', 'unavailable_days'] },
  );
}

// ---------------------------------------------------------------------------
// Merging imported rows into existing data (match by code / name)
// ---------------------------------------------------------------------------

export function mergeByKey<T extends { id: string }>(existing: T[], incoming: T[], key: (t: T) => string): T[] {
  const out = [...existing];
  for (const item of incoming) {
    const k = key(item).trim().toLowerCase();
    const idx = out.findIndex((e) => key(e).trim().toLowerCase() === k);
    if (idx >= 0) out[idx] = { ...item, id: out[idx].id };
    else out.push(item);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Templates (also used as sample data)
// ---------------------------------------------------------------------------

export const TEMPLATES = {
  subjects: `code,title,hours_per_week,meetings_per_week,room_type,sections,group
IT101,Introduction to Computing,3,2,Lecture,3,BSIT-1
IT102,Computer Programming 1,3,2,Lecture,3,BSIT-1
IT102L,Computer Programming 1 Lab,3,1,Lab,3,BSIT-1
GE101,Understanding the Self,3,2,Lecture,3,BSIT-1
IT201,Data Structures and Algorithms,3,2,Lecture,2,BSIT-2
IT201L,Data Structures Lab,3,1,Lab,2,BSIT-2
IT202,Database Management Systems,3,2,Lecture,2,BSIT-2
IT202L,Database Management Systems Lab,3,1,Lab,2,BSIT-2
IT301,Web Systems and Technologies,3,2,Lecture,2,BSIT-3
IT301L,Web Systems Lab,3,1,Lab,2,BSIT-3
IT302,Networking 1,3,2,Lecture,2,BSIT-3
IT401,Capstone Project 1,3,1,Lecture,1,BSIT-4
IT402,IT Elective: Cloud Computing,3,2,Lecture,1,BSIT-4
`,
  rooms: `room,type,capacity,days,start,end
Rm 301,Lecture,40,Mon-Sat,7:00 AM,9:00 PM
Rm 302,Lecture,40,Mon-Fri,7:00 AM,5:00 PM
Rm 303,Lecture,35,Mon-Sat,7:00 AM,12:00 PM
Rm 303,Lecture,35,Mon-Sat,5:00 PM,9:00 PM
Lab A,Lab,30,Mon-Sat,7:00 AM,9:00 PM
Lab B,Lab,30,Mon-Fri,8:00 AM,5:00 PM
`,
  teachers: `name,subjects,preferred_time,max_hours,unavailable_days
"Santos, Maria",IT101;IT102;IT102L,morning,24,
"Reyes, Jose",IT102;IT102L;IT201;IT201L,morning;afternoon,24,Sat
"Cruz, Ana",IT202;IT202L;IT301;IT301L,afternoon,21,
"Garcia, Paolo",IT301;IT301L;IT302;IT401,evening,18,
"Lim, Grace",GE101,morning;afternoon,24,
"Torres, Mark",IT101;IT302;IT202,evening,12,Wed
`,
};

// ---------------------------------------------------------------------------
// Availability as editable text: "Mon-Fri 7:00 AM-5:00 PM, Sat 7:00 AM-12:00 PM"
// ---------------------------------------------------------------------------

function compressDays(days: Day[]): string {
  const order: Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const idx = days.map((d) => order.indexOf(d)).sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    if (j - i >= 2) parts.push(`${order[idx[i]]}-${order[idx[j]]}`);
    else for (let k = i; k <= j; k++) parts.push(order[idx[k]]);
    i = j + 1;
  }
  return parts.join('/');
}

export function formatAvailability(blocks: AvailabilityBlock[]): string {
  return groupBlocks(blocks)
    .map((g) => `${compressDays(g.days)} ${formatTime(g.start)}-${formatTime(g.end)}`)
    .join(', ');
}

export function parseAvailability(
  text: string,
  settings: Settings,
): { blocks: AvailabilityBlock[]; error: string | null } {
  const blocks: AvailabilityBlock[] = [];
  const entries = text
    .split(/[,\n]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  for (const entry of entries) {
    const m = entry.match(/^(.*?)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm|a|p)?)\s*(?:-|–|to)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm|a|p)?)$/i);
    if (!m) return { blocks, error: `Could not read "${entry}". Use e.g. "Mon-Fri 7:00 AM-5:00 PM".` };
    const days = parseDays(m[1], settings.days);
    const start = parseTime(m[2]);
    const end = parseTime(m[3]);
    if (!days) return { blocks, error: `Could not read the days in "${entry}".` };
    if (start == null || end == null || end <= start) return { blocks, error: `Invalid time range in "${entry}".` };
    for (const day of days) blocks.push({ day, start, end });
  }
  return { blocks, error: null };
}
