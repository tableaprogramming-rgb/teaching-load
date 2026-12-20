import type { AppData, Settings } from './types';

export const DATA_VERSION = 2;

export const DEFAULT_SETTINGS: Settings = {
  institution: '',
  department: '',
  term: '',
  preparedBy: '',
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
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
    settings: { ...base.settings, ...(r.settings ?? {}) },
    schedule: r.schedule && Array.isArray(r.schedule.assignments) ? r.schedule : null,
  };
}
