import type { AppData, Period, Settings } from './types';

export const DATA_VERSION = 2;

const P = (n: number, sh: number, eh: number): Period => ({ id: `p${n}`, name: `Period ${n}`, start: sh * 60, end: eh * 60 });

/** Two-hour periods from 7:00 AM to 9:00 PM. Edit them in Settings. */
export const DEFAULT_PERIODS: Period[] = [P(1, 7, 9), P(2, 9, 11), P(3, 11, 13), P(4, 13, 15), P(5, 15, 17), P(6, 17, 19), P(7, 19, 21)];

export const DEFAULT_SETTINGS: Settings = {
  institution: '',
  department: '',
  term: '',
  preparedBy: '',
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  periods: DEFAULT_PERIODS,
  dayStart: 7 * 60,
  dayEnd: 21 * 60,
  maxHoursPerDay: 8,
  allowOutsidePreference: true,
};

export function emptyData(): AppData {
  return {
    subjects: [],
    rooms: [],
    teachers: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    schedule: null,
  };
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** True when a saved object looks like this version's data (subjects with sections and times). */
export function isCurrentShape(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as { subjects?: unknown[]; teachers?: unknown[] };
  const s = r.subjects?.[0] as Record<string, unknown> | undefined;
  const t = r.teachers?.[0] as Record<string, unknown> | undefined;
  if (s && !('units' in s && 'section' in s)) return false;
  if (t && !('targetUnits' in t)) return false;
  return true;
}

/** Merge a possibly-partial saved object into a complete AppData. */
export function normalizeData(raw: unknown): AppData {
  const base = emptyData();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AppData>;
  return {
    subjects: Array.isArray(r.subjects)
      ? r.subjects.map((s) => ({
          ...s,
          component: s.component ?? '',
          days: s.days ?? [],
          room: s.room ?? '',
          group: s.group ?? '',
          id: s.id || newId(),
        }))
      : [],
    rooms: Array.isArray(r.rooms)
      ? r.rooms.map((x) => ({ ...x, capacity: x.capacity ?? null, availability: x.availability ?? [], id: x.id || newId() }))
      : [],
    teachers: Array.isArray(r.teachers)
      ? r.teachers.map((t) => ({
          ...t,
          unavailableDays: t.unavailableDays ?? [],
          preferredTimes: t.preferredTimes ?? [],
          componentPrefs: t.componentPrefs ?? {},
          subjects: t.subjects ?? [],
          id: t.id || newId(),
        }))
      : [],
    settings: {
      ...base.settings,
      ...(r.settings ?? {}),
      periods: Array.isArray(r.settings?.periods) ? r.settings.periods : base.settings.periods,
    },
    schedule: r.schedule && Array.isArray(r.schedule.assignments) ? r.schedule : null,
  };
}
