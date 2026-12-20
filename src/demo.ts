import { emptyData, newId } from './defaults';
import type { AppData, AvailabilityBlock, Day, Period, Room, Subject, Teacher } from './types';

/**
 * Demo dataset for presentations: exactly 100 records in total
 * (scheduled subject offerings + rooms + teachers).
 *
 * It is built the same way every time (no randomness), so every demo looks the
 * same. It uses its own 1.5-hour time periods (7:30 AM to 7:30 PM) and every
 * class takes one period, twice a week (MTh, TF, WS), so 3 units each.
 * Subjects with a lab are split into a lecture period (mornings first) and a lab in
 * an afternoon period on the same days, which can go to different teachers. One
 * subject (CS403) has no qualified teacher on purpose, so the conflict list has
 * an example.
 */

type Kind = 'lec' | 'split';
// group, sections, subjects [code, title, kind]
const CURRICULUM: Array<[string, string[], Array<[string, string, Kind]>]> = [
  ['BSIT-1', ['A', 'B', 'C'], [
    ['IT101', 'Introduction to Computing', 'lec'],
    ['IT102', 'Computer Programming 1', 'split'],
    ['GE101', 'Understanding the Self', 'lec'],
    ['GE102', 'Mathematics in the Modern World', 'lec'],
  ]],
  ['BSIT-2', ['A', 'B'], [
    ['IT201', 'Data Structures and Algorithms', 'split'],
    ['IT202', 'Database Management Systems', 'split'],
    ['IT203', 'Object-Oriented Programming', 'lec'],
  ]],
  ['BSIT-3', ['A', 'B'], [
    ['IT301', 'Web Systems and Technologies', 'split'],
    ['IT302', 'Networking 1', 'split'],
    ['IT303', 'Information Assurance and Security', 'lec'],
  ]],
  ['BSIT-4', ['A', 'B'], [
    ['IT401', 'Capstone Project 1', 'lec'],
    ['IT402', 'Systems Administration and Maintenance', 'lec'],
    ['IT403', 'Social and Professional Issues', 'lec'],
  ]],
  ['BSCS-1', ['A', 'B'], [
    ['CS101', 'Discrete Structures 1', 'lec'],
    ['CS102', 'Fundamentals of Programming', 'split'],
    ['GE103', 'Purposive Communication', 'lec'],
  ]],
  ['BSCS-2', ['A', 'B'], [
    ['CS201', 'Discrete Structures 2', 'lec'],
    ['CS202', 'Computer Organization and Architecture', 'lec'],
    ['CS203', 'Algorithms and Complexity', 'split'],
  ]],
  ['BSCS-3', ['A', 'B'], [
    ['CS301', 'Automata Theory and Formal Languages', 'lec'],
    ['CS302', 'Operating Systems', 'split'],
    ['CS303', 'Software Engineering 1', 'lec'],
  ]],
  ['BSCS-4', ['A'], [
    ['CS401', 'Thesis 1', 'lec'],
    ['CS403', 'CS Elective: Quantum Computing', 'lec'],
  ]],
  ['BSIS-1', ['A', 'B'], [
    ['IS101', 'Fundamentals of Information Systems', 'lec'],
    ['IS102', 'Computer Programming for IS', 'split'],
  ]],
  ['BSIS-2', ['A'], [
    ['IS201', 'Organization and Management Concepts', 'lec'],
    ['IS202', 'Business Process Management', 'lec'],
    ['IS203', 'Systems Analysis and Design', 'lec'],
  ]],
];

const PATTERNS: Day[][] = [
  ['Mon', 'Thu'],
  ['Tue', 'Fri'],
  ['Wed', 'Sat'],
];
const h = (x: number) => Math.round(x * 60);

/** The demo's time periods: eight 1.5-hour periods from 7:30 AM to 7:30 PM. */
export const DEMO_PERIODS: Period[] = Array.from({ length: 8 }, (_, i) => ({
  id: `dp${i + 1}`,
  name: `Period ${i + 1}`,
  start: h(7.5) + i * 90,
  end: h(7.5) + (i + 1) * 90,
}));
const LEN = 90;
const MORNING = DEMO_PERIODS.filter((p) => p.end <= h(12)).map((p) => p.start);
const AFTERNOON = DEMO_PERIODS.filter((p) => p.start >= h(13.5)).map((p) => p.start);
const ANY = DEMO_PERIODS.map((p) => p.start);

// Rooms: name, type, capacity, open blocks (empty = all school hours)
const ROOMS: Array<[string, string, number, Array<[Day[], number, number]>]> = [
  ['Rm 301', 'Lecture', 45, []],
  ['Rm 302', 'Lecture', 45, []],
  ['Rm 303', 'Lecture', 40, []],
  ['Rm 304', 'Lecture', 40, [[['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], h(7.5), h(16.5)]]],
  ['Rm 401', 'Lecture', 50, []],
  ['Rm 402', 'Lecture', 50, [[['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], h(7.5), h(12)]]],
  ['AVR', 'Lecture', 80, [[['Mon', 'Wed', 'Fri'], h(9), h(16.5)]]],
  ['Lab A', 'Lab', 35, []],
  ['Lab B', 'Lab', 35, []],
  ['Lab C', 'Lab', 30, []],
  ['Net Lab', 'Lab', 25, [[['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], h(9), h(19.5)]]],
];

const NAMES = [
  'Santos, Maria', 'Reyes, Jose', 'Cruz, Ana', 'Garcia, Paolo', 'Lim, Grace', 'Torres, Mark',
  'Bautista, Carmela', 'Villanueva, Ramon', 'Mendoza, Liza', 'Aquino, Dennis', 'Fernandez, Joy',
  'Ramos, Christian', 'Navarro, Patricia', 'Castillo, Miguel', 'Dela Cruz, Rosa', 'Gonzales, Albert',
];

/**
 * Lay out each block's week: lectures from the morning on, labs in the afternoon,
 * never more classes at once than there are always-open rooms of that type.
 */
function buildOfferings(): Subject[] {
  const out: Subject[] = [];
  const roomCount = {
    lec: ROOMS.filter(([, t, , a]) => t === 'Lecture' && a.length === 0).length,
    lab: ROOMS.filter(([, t, , a]) => t === 'Lab' && a.length === 0).length,
  };
  // Classes already placed, per pattern and room kind, to respect room capacity.
  const used: Record<'lec' | 'lab', Array<Array<[number, number]>>> = {
    lec: PATTERNS.map(() => []),
    lab: PATTERNS.map(() => []),
  };
  const roomFree = (kind: 'lec' | 'lab', p: number, s: number, e: number) =>
    used[kind][p].filter(([a, b]) => s < b && a < e).length < roomCount[kind] &&
    // check every half hour, since overlapping intervals may not all overlap each other
    Array.from({ length: (e - s) / 30 }, (_, k) => s + k * 30).every(
      (t) => used[kind][p].filter(([a, b]) => t < b && a < t + 30).length < roomCount[kind],
    );
  let blockIdx = 0;
  for (const [group, sections, subjects] of CURRICULUM) {
    for (const section of sections) {
      const busy: Array<Array<[number, number]>> = PATTERNS.map(() => []);
      const blockFree = (p: number, s: number, e: number) => busy[p].every(([a, b]) => e <= a || s >= b);
      // First free period from the list, starting at a given offset to spread the load.
      const take = (kind: 'lec' | 'lab', p: number, starts: number[], from = 0): number | null => {
        for (let k = 0; k < starts.length; k++) {
          const s = starts[(from + k) % starts.length];
          if (blockFree(p, s, s + LEN) && roomFree(kind, p, s, s + LEN)) return s;
        }
        return null;
      };
      const shift = blockIdx % 3;
      // Blocks start their day at different periods to spread the load.
      const dayFrom = blockIdx % 4;
      let n = 0;
      for (const [code, title, kind] of subjects) {
        let placed = false;
        for (let k = 0; k < 3 && !placed; k++) {
          const p = (shift + n + k) % 3;
          if (kind === 'split') {
            const lab = take('lab', p, AFTERNOON, dayFrom);
            if (lab == null) continue;
            busy[p].push([lab, lab + LEN]);
            const lec = take('lec', p, MORNING, dayFrom) ?? take('lec', p, ANY, dayFrom);
            if (lec == null) {
              busy[p].pop();
              continue;
            }
            busy[p].push([lec, lec + LEN]);
            used.lec[p].push([lec, lec + LEN]);
            used.lab[p].push([lab, lab + LEN]);
            const base = { code, title, section, room: '', group };
            out.push({ ...base, id: newId(), component: 'Lec', units: 3, days: PATTERNS[p], start: lec, end: lec + LEN });
            out.push({ ...base, id: newId(), component: 'Lab', units: 3, days: PATTERNS[p], start: lab, end: lab + LEN });
          } else {
            const s = take('lec', p, ANY, dayFrom);
            if (s == null) continue;
            busy[p].push([s, s + LEN]);
            used.lec[p].push([s, s + LEN]);
            out.push({ id: newId(), code, title, section, component: '', units: 3, days: PATTERNS[p], start: s, end: s + LEN, room: '', group });
          }
          placed = true;
        }
        if (!placed) throw new Error(`demo layout: could not place ${code}-${section}`);
        n++;
      }
      blockIdx++;
    }
  }
  return out;
}

/**
 * Build teachers that can actually cover the offerings: pack the offerings into
 * teachers without overlaps, then give each teacher a few extra subjects and
 * preferred times around what they were packed with, so the app has choices.
 */
function buildTeachers(offerings: Subject[], count: number): Teacher[] {
  const target = [24, 21, 21, 24, 18, 21, 24, 21, 18, 24, 21, 21, 18, 24, 21, 21];
  const packs: Array<{ items: Subject[]; units: number }> = Array.from({ length: count }, () => ({ items: [], units: 0 }));
  const clash = (a: Subject, b: Subject) =>
    a.days.some((d) => b.days.includes(d)) && a.start! < b.end! && b.start! < a.end!;
  const staffable = offerings.filter((o) => o.code !== 'CS403');
  // Labs first (longest), then by code so related subjects cluster.
  const order = [...staffable].sort((a, b) => b.units - a.units || a.code.localeCompare(b.code));
  for (const o of order) {
    const options = packs
      .map((p, i) => ({ p, i }))
      .filter(({ p, i }) => p.units + o.units <= target[i] && !p.items.some((x) => clash(x, o)))
      .sort(
        (x, y) =>
          Number(y.p.items.some((s) => s.code === o.code)) - Number(x.p.items.some((s) => s.code === o.code)) ||
          x.p.units / target[x.i] - y.p.units / target[y.i],
      );
    const pick = options[0];
    if (pick) {
      pick.p.items.push(o);
      pick.p.units += o.units;
    }
  }
  const allCodes = [...new Set(offerings.map((o) => o.code))].filter((c) => c !== 'CS403');
  return packs.map((p, i) => {
    const own = [...new Set(p.items.map((o) => o.code))];
    // One or two related extra subjects (same program prefix) for flexibility.
    const prefix = own[0]?.slice(0, 2) ?? 'IT';
    const extra = allCodes.filter((c) => c.startsWith(prefix) && !own.includes(c)).slice(i % 3, (i % 3) + 2);
    // Preferred times: the halves of the day they were packed into, on those days.
    const blocks: AvailabilityBlock[] = [];
    for (const o of p.items)
      for (const d of o.days) {
        const am = o.start! < h(12);
        const [s, e] = am ? [h(7.5), h(12)] : [h(12), h(19.5)];
        if (!blocks.some((b) => b.day === d && b.start === s)) blocks.push({ day: d, start: s, end: e });
      }
    // Join a day's morning and afternoon into one block when both are preferred.
    blocks.sort((x, y) => x.day.localeCompare(y.day) || x.start - y.start);
    for (let k = blocks.length - 1; k > 0; k--)
      if (blocks[k - 1].day === blocks[k].day && blocks[k - 1].end === blocks[k].start) {
        blocks[k - 1] = { ...blocks[k - 1], end: blocks[k].end };
        blocks.splice(k, 1);
      }
    // A few teachers state a lec/lab preference for subjects they handle.
    const prefs: Record<string, 'Lec' | 'Lab'> = {};
    for (const o of p.items) if (o.component && i % 3 === 0) prefs[o.code] = o.component;
    return {
      id: newId(),
      name: NAMES[i],
      subjects: [...own, ...extra],
      // Teacher 3 prefers mornings only, which the generator will have to bend on.
      preferredTimes: i === 3 ? blocks.filter((b) => b.start < h(12)).map((b) => ({ ...b, end: Math.min(b.end, h(12)) })) : blocks,
      targetUnits: target[i],
      componentPrefs: prefs,
      unavailableDays: i === 5 ? (['Sat'] as Day[]).filter((d) => !p.items.some((o) => o.days.includes(d))) : [],
    };
  });
}

const OFFERINGS_CACHE = buildOfferings();
export const DEMO_TEACHER_COUNT = 100 - OFFERINGS_CACHE.length - ROOMS.length;

export function demoData(): AppData {
  const d = emptyData();
  d.settings.institution = 'Sample University';
  d.settings.department = 'College of Computer Studies';
  d.settings.term = '2nd Semester, SY 2026-2027';
  d.settings.periods = DEMO_PERIODS.map((p) => ({ ...p }));
  d.subjects = buildOfferings();
  d.rooms = ROOMS.map(
    ([name, type, capacity, avail]): Room => ({
      id: newId(),
      name,
      type,
      capacity,
      availability: avail.flatMap(([days, start, end]) => days.map((day) => ({ day, start, end }))),
    }),
  );
  d.teachers = buildTeachers(d.subjects, DEMO_TEACHER_COUNT);
  return d;
}

export const DEMO_COUNTS = {
  subjects: OFFERINGS_CACHE.length,
  rooms: ROOMS.length,
  teachers: DEMO_TEACHER_COUNT,
};
