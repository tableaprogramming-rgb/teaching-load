export type Period = 'morning' | 'afternoon' | 'evening';
export const PERIODS: Period[] = ['morning', 'afternoon', 'evening'];

export type Day = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
export const ALL_DAYS: Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface Subject {
  id: string;
  code: string;
  title: string;
  /** Contact hours per week for one section. */
  hoursPerWeek: number;
  /** How many times a section meets each week (e.g. 2 for MTh / TF). */
  meetingsPerWeek: number;
  /** Must match a room type, e.g. "Lecture" or "Lab". */
  roomType: string;
  /** Number of sections to schedule. */
  sections: number;
  /**
   * Optional student group (e.g. "BSIT-1"). Section A of every subject in the
   * same group is taken by the same students, so those must not overlap.
   */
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
  type: string;
  capacity: number | null;
  /** Empty means: available during every scheduling period on every school day. */
  availability: AvailabilityBlock[];
}

export interface Teacher {
  id: string;
  name: string;
  /** Subject codes this teacher can handle. */
  subjects: string[];
  preferred: Period[];
  maxHours: number;
  unavailableDays: Day[];
}

export interface PeriodWindow {
  start: number;
  end: number;
}

export interface Settings {
  institution: string;
  department: string;
  term: string;
  preparedBy: string;
  days: Day[];
  periods: Record<Period, PeriodWindow>;
  slotMinutes: number;
  /** 0 = no limit */
  maxHoursPerDay: number;
  /** If no slot fits the teacher's preferred time, may the app use another time (flagged as a warning)? */
  allowOutsidePreference: boolean;
}

export interface Assignment {
  id: string;
  subjectCode: string;
  section: string;
  teacherId: string | null;
  roomId: string | null;
  days: Day[];
  /** minutes from midnight; null when not placed */
  start: number | null;
  end: number | null;
  /** Locked assignments are kept as-is when the schedule is regenerated. */
  locked: boolean;
  /** Why the generator could not place it. */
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
