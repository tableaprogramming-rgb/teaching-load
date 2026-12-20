export type Day = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
export const ALL_DAYS: Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Part of a subject. '' = the subject is not split into lecture and laboratory. */
export type Component = '' | 'Lec' | 'Lab';

/**
 * One scheduled class offering: a subject section (or its lecture or lab part)
 * whose days and time are already set by the department.
 */
export interface Subject {
  id: string;
  code: string;
  title: string;
  /** Section label, e.g. "A". */
  section: string;
  component: Component;
  /** Units = contact hours per week. */
  units: number;
  days: Day[];
  /** minutes from midnight */
  start: number | null;
  end: number | null;
  /** Room name. Blank = the app picks a free room of the right type. */
  room: string;
  /** Optional student block (e.g. "BSIT-1"). Classes of the same block and section must not overlap. */
  group: string;
}

export interface AvailabilityBlock {
  day: Day;
  /** minutes from midnight */
  start: number;
  end: number;
}

export interface Room {
  id: string;
  name: string;
  /** "Lecture" or "Lab" (any type starting with "lab" counts as a laboratory). */
  type: string;
  capacity: number | null;
  /** Empty means: available during school hours on every school day. */
  availability: AvailabilityBlock[];
}

export interface Teacher {
  id: string;
  name: string;
  /** Subject codes this teacher can handle. */
  subjects: string[];
  /** Preferred teaching times, by day. Empty = no preference. */
  preferredTimes: AvailabilityBlock[];
  /** Units (contact hours per week) the teacher should carry. Never exceeded. */
  targetUnits: number;
  /** For subjects split into lecture and lab: which part this teacher prefers, by subject code. */
  componentPrefs: Record<string, 'Lec' | 'Lab'>;
  unavailableDays: Day[];
}

/** A named block of the school day, e.g. Period 1, 7:00–9:00 AM. The same periods apply to every school day. */
export interface Period {
  id: string;
  name: string;
  /** minutes from midnight */
  start: number;
  end: number;
}

export interface Settings {
  institution: string;
  department: string;
  term: string;
  preparedBy: string;
  days: Day[];
  /** Time periods of the school day. Subject times and teachers' preferred times are picked from these. */
  periods: Period[];
  /** Fallback school hours, used only when no periods are defined. */
  dayStart: number;
  dayEnd: number;
  /** 0 = no limit */
  maxHoursPerDay: number;
  /** If no teacher is free within their preferred times, may the app assign one outside them (flagged as a warning)? */
  allowOutsidePreference: boolean;
}

export interface Assignment {
  id: string;
  /** The Subject (offering) this assignment staffs. */
  subjectId: string;
  // Copied from the offering so views and the PDF can read them directly.
  subjectCode: string;
  section: string;
  component: Component;
  days: Day[];
  start: number | null;
  end: number | null;
  units: number;
  teacherId: string | null;
  roomId: string | null;
  /** Locked assignments are kept as-is when the schedule is regenerated. */
  locked: boolean;
  /** Why the generator could not staff it. */
  note?: string;
}

export interface Schedule {
  generatedAt: string;
  assignments: Assignment[];
}

export interface AppData {
  subjects: Subject[];
  rooms: Room[];
  teachers: Teacher[];
  settings: Settings;
  schedule: Schedule | null;
}

export type Severity = 'conflict' | 'warning';

export interface Issue {
  severity: Severity;
  message: string;
  assignmentId?: string;
  teacherId?: string;
  subjectCode?: string;
}
