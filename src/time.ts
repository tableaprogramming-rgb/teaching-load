import { ALL_DAYS, type Day, type Period } from './types';

/** Parse "7:00", "07:30", "1:30 PM", "13:30", "7am", "0730" into minutes from midnight. */
export function parseTime(raw: string | undefined | null): number | null {
  if (raw == null) return null;
  const s = String(raw).trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  const m = s.match(/^(\d{1,2})(?::?(\d{2}))?(am|pm|a|p|nn|noon)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const suffix = m[3];
  if (min > 59) return null;
  if (suffix === 'pm' || suffix === 'p') {
    if (h < 12) h += 12;
  } else if (suffix === 'am' || suffix === 'a') {
    if (h === 12) h = 0;
  }
  if (h > 24 || (h === 24 && min > 0)) return null;
  return h * 60 + min;
}

export function formatTime(minutes: number | null | undefined): string {
  if (minutes == null) return '';
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h24 >= 12 && h24 < 24 ? 'PM' : 'AM';
  let h = h24 % 12;
  if (h === 0) h = 12;
  return `${h}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** "HH:MM" for <input type="time"> */
export function toInputTime(minutes: number | null | undefined): string {
  if (minutes == null) return '';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function formatRange(start: number | null, end: number | null): string {
  if (start == null || end == null) return '';
  return `${formatTime(start)} – ${formatTime(end)}`;
}

const DAY_ALIASES: Record<string, Day> = {
  m: 'Mon', mo: 'Mon', mon: 'Mon', monday: 'Mon',
  t: 'Tue', tu: 'Tue', tue: 'Tue', tues: 'Tue', tuesday: 'Tue',
  w: 'Wed', we: 'Wed', wed: 'Wed', wednesday: 'Wed',
  th: 'Thu', thu: 'Thu', thur: 'Thu', thurs: 'Thu', thursday: 'Thu', r: 'Thu', h: 'Thu',
  f: 'Fri', fr: 'Fri', fri: 'Fri', friday: 'Fri',
  s: 'Sat', sa: 'Sat', sat: 'Sat', saturday: 'Sat',
  su: 'Sun', sun: 'Sun', sunday: 'Sun', u: 'Sun',
};

function dayFromToken(token: string): Day | null {
  return DAY_ALIASES[token.toLowerCase()] ?? null;
}

/** Expand compact day strings like "MWF", "TTh", "MTWThF". */
function parseCompactDays(s: string): Day[] | null {
  const re = /(th|su|sa|m|t|w|f|s|r|h|u)/gi;
  const parts = s.match(re);
  if (!parts || parts.join('').length !== s.length) return null;
  const out: Day[] = [];
  for (const p of parts) {
    const d = dayFromToken(p);
    if (!d) return null;
    out.push(d);
  }
  return out;
}

/**
 * Parse day lists: "Mon-Fri", "Mon;Wed;Fri", "MWF", "TTh", "M,T,W", "All", "Daily".
 * Returns days in week order without duplicates. Returns null if nothing could be parsed.
 */
export function parseDays(raw: string | undefined | null, allDays: Day[] = ALL_DAYS.slice(0, 6)): Day[] | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  if (/^(all|daily|everyday|any)$/i.test(s)) return [...allDays];
  const result = new Set<Day>();
  const tokens = s.split(/[;,/|\s]+/).filter(Boolean);
  for (const tok of tokens) {
    const range = tok.split(/[-–]/);
    if (range.length === 2) {
      const a = dayFromToken(range[0]);
      const b = dayFromToken(range[1]);
      if (!a || !b) return null;
      let i = ALL_DAYS.indexOf(a);
      const j = ALL_DAYS.indexOf(b);
      while (true) {
        result.add(ALL_DAYS[i]);
        if (i === j) break;
        i = (i + 1) % 7;
      }
      continue;
    }
    const single = dayFromToken(tok);
    if (single) {
      result.add(single);
      continue;
    }
    const compact = parseCompactDays(tok);
    if (!compact) return null;
    compact.forEach((d) => result.add(d));
  }
  return sortDays([...result]);
}

export function sortDays(days: Day[]): Day[] {
  return [...new Set(days)].sort((a, b) => ALL_DAYS.indexOf(a) - ALL_DAYS.indexOf(b));
}

const SHORT: Record<Day, string> = { Mon: 'M', Tue: 'T', Wed: 'W', Thu: 'Th', Fri: 'F', Sat: 'S', Sun: 'Su' };

/** "MTh", "TF", "MWF" */
export function formatDaysShort(days: Day[]): string {
  return sortDays(days).map((d) => SHORT[d]).join('');
}

export function parsePeriods(raw: string | undefined | null): Period[] {
  if (!raw) return [];
  const out = new Set<Period>();
  for (const tok of String(raw).toLowerCase().split(/[;,/|\s]+/).filter(Boolean)) {
    if (tok.startsWith('morn') || tok === 'am') out.add('morning');
    else if (tok.startsWith('after') || tok === 'pm' || tok === 'noon') out.add('afternoon');
    else if (tok.startsWith('even') || tok.startsWith('night')) out.add('evening');
    else if (tok === 'any' || tok === 'all' || tok === 'anytime') {
      out.add('morning');
      out.add('afternoon');
      out.add('evening');
    }
  }
  return (['morning', 'afternoon', 'evening'] as Period[]).filter((p) => out.has(p));
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
