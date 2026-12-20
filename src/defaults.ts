import type { AppData, Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  institution: '',
  department: '',
  term: '',
  preparedBy: '',
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  periods: {
    morning: { start: 7 * 60, end: 12 * 60 },
    afternoon: { start: 12 * 60, end: 17 * 60 },
    evening: { start: 17 * 60, end: 21 * 60 },
  },
  slotMinutes: 30,
  maxHoursPerDay: 6,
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

/** Merge a possibly-partial or older saved object into a complete AppData. */
export function normalizeData(raw: unknown): AppData {
  const base = emptyData();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AppData>;
  return {
    subjects: Array.isArray(r.subjects) ? r.subjects.map((s) => ({ ...s, group: s.group ?? '', id: s.id || newId() })) : [],
    rooms: Array.isArray(r.rooms)
      ? r.rooms.map((x) => ({ ...x, capacity: x.capacity ?? null, availability: x.availability ?? [], id: x.id || newId() }))
      : [],
    teachers: Array.isArray(r.teachers)
      ? r.teachers.map((t) => ({
          ...t,
          unavailableDays: t.unavailableDays ?? [],
          preferred: t.preferred ?? [],
          subjects: t.subjects ?? [],
          id: t.id || newId(),
        }))
      : [],
    settings: {
      ...base.settings,
      ...(r.settings ?? {}),
      periods: { ...base.settings.periods, ...(r.settings?.periods ?? {}) },
    },
    schedule: r.schedule && Array.isArray(r.schedule.assignments) ? r.schedule : null,
  };
}
