import Papa from 'papaparse';
import { newId } from './defaults';
import { formatDaysShort, formatTime, parseDays, parseTime } from './time';
import type { AvailabilityBlock, Component, Day, Room, Settings, Subject, Teacher } from './types';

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
// Subjects: one row per scheduled offering. A subject with lecture and lab
// parts has two rows with the same code and section (type Lec and Lab).
// ---------------------------------------------------------------------------

export function parseComponent(v: string): Component | null {
  const x = v.trim().toLowerCase();
  if (!x || x === '-' || x === 'none' || x === 'both') return '';
  if (x.startsWith('lec')) return 'Lec';
  if (x.startsWith('lab')) return 'Lab';
  return null;
}

export const SUBJECT_COLUMNS = ['code', 'title', 'section', 'type', 'units', 'days', 'start', 'end', 'room', 'group'];

export function importSubjects(text: string, settings: Settings): ImportResult<Subject> {
  const { rows, errors } = parseRows(text);
  const items: Subject[] = [];
  rows.forEach((row, i) => {
    const line = i + 2;
    const code = pick(row, 'code', 'subject_code', 'subject');
    if (!code) {
      errors.push(`Row ${line}: missing subject code.`);
      return;
    }
    const units = num(pick(row, 'units', 'unit', 'contact_hours', 'hours'), NaN);
    if (!Number.isFinite(units) || units <= 0) {
      errors.push(`Row ${line} (${code}): units must be a positive number.`);
      return;
    }
    const compRaw = pick(row, 'type', 'component', 'lec_lab', 'lecture_lab');
    const component = parseComponent(compRaw);
    if (component === null) errors.push(`Row ${line} (${code}): type "${compRaw}" should be Lec, Lab or blank; left blank.`);
    const daysRaw = pick(row, 'days', 'day', 'schedule_days');
    const days = daysRaw ? parseDays(daysRaw, settings.days) : [];
    if (days === null) errors.push(`Row ${line} (${code}): could not read days "${daysRaw}".`);
    const startRaw = pick(row, 'start', 'start_time', 'from', 'time_start');
    const endRaw = pick(row, 'end', 'end_time', 'to', 'time_end');
    const start = startRaw ? parseTime(startRaw) : null;
    const end = endRaw ? parseTime(endRaw) : null;
    if ((startRaw && start == null) || (endRaw && end == null) || (start != null && end != null && end <= start))
      errors.push(`Row ${line} (${code}): invalid time "${startRaw}" to "${endRaw}".`);
    items.push({
      id: newId(),
      code,
      title: pick(row, 'title', 'description', 'name', 'subject_title'),
      section: pick(row, 'section', 'sec', 'block_section') || 'A',
      component: component ?? '',
      units,
      days: days ?? [],
      start: start != null && end != null && end > start ? start : null,
      end: start != null && end != null && end > start ? end : null,
      room: pick(row, 'room', 'room_name'),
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
      section: s.section,
      type: s.component,
      units: s.units,
      days: formatDaysShort(s.days),
      start: formatTime(s.start),
      end: formatTime(s.end),
      room: s.room,
      group: s.group,
    })),
    { columns: SUBJECT_COLUMNS },
  );
}

/** Subjects match on code + section + type. */
export const subjectKey = (s: Subject) => `${s.code}|${s.section}|${s.component}`;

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
    const start = startRaw ? parseTime(startRaw) : settings.dayStart;
    const end = endRaw ? parseTime(endRaw) : settings.dayEnd;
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

/** "IT102:Lab; IT201:Lec" */
export function parseComponentPrefs(v: string): { prefs: Record<string, 'Lec' | 'Lab'>; bad: string[] } {
  const prefs: Record<string, 'Lec' | 'Lab'> = {};
  const bad: string[] = [];
  for (const part of v.split(/[;,]+/).map((x) => x.trim()).filter(Boolean)) {
    const m = part.match(/^(.+?)\s*[:=]\s*(.+)$/);
    const comp = m ? parseComponent(m[2]) : null;
    if (!m || !comp) bad.push(part);
    else prefs[m[1].trim()] = comp;
  }
  return { prefs, bad };
}

export function formatComponentPrefs(prefs: Record<string, 'Lec' | 'Lab'>): string {
  return Object.entries(prefs)
    .map(([k, v]) => `${k}:${v}`)
    .join('; ');
}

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
    const prefRaw = pick(row, 'preferred_times', 'preferred_time', 'preferred', 'preferred_schedule');
    const pref = prefRaw ? parseAvailability(prefRaw, settings) : { blocks: [], error: null };
    if (pref.error) errors.push(`Row ${line} (${name}): preferred times: ${pref.error} Treated as no preference.`);
    const compRaw = pick(row, 'lec_lab_preference', 'lec_lab', 'component_preference', 'prefers');
    const comp = parseComponentPrefs(compRaw);
    if (comp.bad.length) errors.push(`Row ${line} (${name}): could not read lec/lab preference "${comp.bad.join('; ')}". Use e.g. IT102:Lab.`);
    const unavailRaw = pick(row, 'unavailable_days', 'unavailable', 'days_off');
    const unavailableDays = unavailRaw ? parseDays(unavailRaw, settings.days) : [];
    if (unavailableDays === null)
      errors.push(`Row ${line} (${name}): could not read unavailable days "${unavailRaw}"; ignored.`);
    items.push({
      id: newId(),
      name,
      subjects: listSplit(pick(row, 'subjects', 'subject_codes', 'can_teach')),
      preferredTimes: pref.error ? [] : pref.blocks,
      targetUnits: num(pick(row, 'target_units', 'units', 'load', 'max_units'), 21),
      componentPrefs: comp.prefs,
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
      preferred_times: formatAvailability(t.preferredTimes),
      target_units: t.targetUnits,
      lec_lab_preference: formatComponentPrefs(t.componentPrefs),
      unavailable_days: t.unavailableDays.join(';'),
    })),
    { columns: ['name', 'subjects', 'preferred_times', 'target_units', 'lec_lab_preference', 'unavailable_days'] },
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
// Templates
// ---------------------------------------------------------------------------

export const TEMPLATES = {
  subjects: `code,title,section,type,units,days,start,end,room,group
IT101,Introduction to Computing,A,,3,MTh,7:30 AM,9:00 AM,,BSIT-1
IT102,Computer Programming 1,A,Lec,2,MTh,9:00 AM,10:00 AM,,BSIT-1
IT102,Computer Programming 1,A,Lab,4,MTh,1:00 PM,3:00 PM,Lab A,BSIT-1
GE101,Understanding the Self,A,,3,TF,7:30 AM,9:00 AM,,BSIT-1
IT101,Introduction to Computing,B,,3,TF,9:00 AM,10:30 AM,,BSIT-1
IT102,Computer Programming 1,B,Lec,2,TF,10:30 AM,11:30 AM,,BSIT-1
IT102,Computer Programming 1,B,Lab,4,TF,1:00 PM,3:00 PM,,BSIT-1
GE101,Understanding the Self,B,,3,WS,8:00 AM,9:30 AM,,BSIT-1
`,
  rooms: `room,type,capacity,days,start,end
Rm 301,Lecture,40,Mon-Sat,7:00 AM,9:00 PM
Rm 302,Lecture,40,Mon-Fri,7:00 AM,5:00 PM
Lab A,Lab,30,Mon-Sat,7:00 AM,9:00 PM
Lab B,Lab,30,Mon-Fri,8:00 AM,5:00 PM
`,
  teachers: `name,subjects,preferred_times,target_units,lec_lab_preference,unavailable_days
"Santos, Maria",IT101;IT102,"Mon/Thu 7:00 AM-12:00 PM, Tue/Fri 7:00 AM-12:00 PM",12,IT102:Lec,
"Reyes, Jose",IT102,"Mon/Thu 12:00 PM-5:00 PM, Tue/Fri 12:00 PM-5:00 PM",8,IT102:Lab,Sat
"Lim, Grace",GE101;IT101,"Tue/Fri 7:00 AM-11:00 AM, Wed/Sat 7:00 AM-12:00 PM",9,,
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
