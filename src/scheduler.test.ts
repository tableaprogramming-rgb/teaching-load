import { describe, expect, it } from 'vitest';
import { formatAvailability, importRooms, importSubjects, importTeachers, parseAvailability, parseComponentPrefs, TEMPLATES } from './csv';
import { blocksFromGrid, parsePeriodRef, periodsCovered, spanFor } from './periods';
import { emptyData } from './defaults';
import { generateSchedule, isPlaced, syncSchedule, teacherOptions, validate } from './scheduler';
import { formatDaysShort, parseDays, parseTime } from './time';
import type { AppData } from './types';

function templateData(): AppData {
  const data = emptyData();
  data.subjects = importSubjects(TEMPLATES.subjects, data.settings).items;
  data.rooms = importRooms(TEMPLATES.rooms, data.settings).items;
  data.teachers = importTeachers(TEMPLATES.teachers, data.settings).items;
  return data;
}

describe('parsing', () => {
  it('reads times and days', () => {
    expect(parseTime('7:00 AM')).toBe(420);
    expect(parseTime('1:30pm')).toBe(810);
    expect(parseTime('12:00 PM')).toBe(720);
    expect(parseDays('MTh')).toEqual(['Mon', 'Thu']);
    expect(parseDays('TF')).toEqual(['Tue', 'Fri']);
    expect(parseDays('WS')).toEqual(['Wed', 'Sat']);
    expect(formatDaysShort(['Tue', 'Thu'])).toBe('TTh');
  });
  it('reads preferred times and lec/lab preferences', () => {
    const { blocks, error } = parseAvailability('Mon/Thu 7:00 AM-12:00 PM, Tue 1:00 PM-5:00 PM', emptyData().settings);
    expect(error).toBeNull();
    expect(blocks).toHaveLength(3);
    expect(parseComponentPrefs('IT102:Lab; IT201 = lecture').prefs).toEqual({ IT102: 'Lab', IT201: 'Lec' });
  });
  it('imports the templates without errors', () => {
    const s = emptyData().settings;
    expect(importSubjects(TEMPLATES.subjects, s).errors).toEqual([]);
    expect(importRooms(TEMPLATES.rooms, s).errors).toEqual([]);
    expect(importTeachers(TEMPLATES.teachers, s).errors).toEqual([]);
    const subs = importSubjects(TEMPLATES.subjects, s).items;
    expect(subs.filter((x) => x.code === 'IT102' && x.section === 'A').map((x) => x.component)).toEqual(['Lec', 'Lab']);
  });
});

describe('scheduler', () => {
  it('staffs the template data with no conflicts and splits lec/lab by preference', () => {
    const data = templateData();
    data.schedule = generateSchedule(data);
    expect(data.schedule.assignments.every(isPlaced)).toBe(true);
    expect(validate(data).filter((i) => i.severity === 'conflict')).toEqual([]);
    const name = (id: string | null) => data.teachers.find((t) => t.id === id)?.name;
    const it102 = data.schedule.assignments.filter((a) => a.subjectCode === 'IT102' && a.section === 'A');
    expect(name(it102.find((a) => a.component === 'Lec')!.teacherId)).toBe('Santos, Maria');
    expect(name(it102.find((a) => a.component === 'Lab')!.teacherId)).toBe('Reyes, Jose');
  });

  it('never exceeds target units when assigning', () => {
    const data = templateData();
    data.teachers = data.teachers.map((t) => ({ ...t, targetUnits: 3 }));
    data.schedule = generateSchedule(data);
    for (const t of data.teachers) {
      const units = data.schedule.assignments.filter((a) => a.teacherId === t.id).reduce((n, a) => n + a.units, 0);
      expect(units).toBeLessThanOrEqual(3);
    }
    expect(data.schedule.assignments.some((a) => a.note?.includes('target units'))).toBe(true);
  });

  it('allows a manual overload but labels it', () => {
    const data = templateData();
    data.schedule = generateSchedule(data);
    const santos = data.teachers.find((t) => t.name.startsWith('Santos'))!;
    santos.targetUnits = 2;
    const msgs = validate(data).filter((i) => i.teacherId === santos.id);
    expect(msgs.some((m) => m.severity === 'warning' && m.message.includes('overloaded'))).toBe(true);
  });

  it('keeps locked assignments and flags double-booking', () => {
    const data = templateData();
    data.schedule = generateSchedule(data);
    const a = data.schedule.assignments.find((x) => x.subjectCode === 'IT101' && x.section === 'A')!;
    a.locked = true;
    const again = generateSchedule(data);
    expect(again.assignments.find((x) => x.id === a.id)!.teacherId).toBe(a.teacherId);
    // Put the same teacher on an overlapping class.
    const b = data.schedule.assignments.find((x) => x.subjectCode === 'IT102' && x.section === 'A' && x.component === 'Lec')!;
    const clash = data.schedule.assignments.find((x) => x.subjectCode === 'IT101' && x.section === 'A')!;
    const other = data.schedule.assignments.find((x) => x.days.join() === b.days.join() && x.id !== b.id && x.start! < b.end! && b.start! < x.end!);
    void other;
    clash.teacherId = b.teacherId;
    b.start = clash.start;
    b.end = clash.end;
    expect(validate(data).some((i) => i.message.includes('double-booked'))).toBe(true);
  });

  it('keeps the schedule in step when a subject changes', () => {
    const data = templateData();
    data.schedule = generateSchedule(data);
    const s = data.subjects[0];
    const changed = syncSchedule({ ...data, subjects: [{ ...s, start: 600, end: 690 }, ...data.subjects.slice(1)] });
    expect(changed.schedule!.assignments.find((a) => a.subjectId === s.id)!.start).toBe(600);
    const removed = syncSchedule({ ...data, subjects: data.subjects.slice(1) });
    expect(removed.schedule!.assignments).toHaveLength(data.subjects.length - 1);
  });

  it('lists teacher options for a class', () => {
    const data = templateData();
    data.schedule = generateSchedule(data);
    const a = data.schedule.assignments[0];
    const opts = teacherOptions(data, a);
    expect(opts.length).toBe(data.teachers.length);
    expect(opts[0].qualified).toBe(true);
  });
});

describe('time periods', () => {
  const settings = emptyData().settings;
  it('reads period names, codes and ranges', () => {
    expect(parsePeriodRef('P1', settings)).toEqual({ start: 420, end: 540 });
    expect(parsePeriodRef('Period 2', settings)).toEqual({ start: 540, end: 660 });
    expect(parsePeriodRef('P1-P3', settings)).toEqual({ start: 420, end: 780 });
    expect(parsePeriodRef('P99', settings)).toBeNull();
    expect(spanFor(settings, 540, 780)?.code).toBe('P2-P3');
    expect(spanFor(settings, 540, 600)).toBeNull();
  });
  it('turns a day x period grid into preferred times and back', () => {
    const grid = new Map([['Mon', new Set(['p1', 'p2', 'p4'])]] as const);
    const blocks = blocksFromGrid(grid as never, settings);
    expect(blocks).toEqual([
      { day: 'Mon', start: 420, end: 660 },
      { day: 'Mon', start: 780, end: 900 },
    ]);
    expect([...periodsCovered(blocks, 'Mon', settings)].sort()).toEqual(['p1', 'p2', 'p4']);
    expect(formatAvailability(blocks, settings)).toBe('Mon P1-P2, Mon P4');
  });
  it('imports subjects by period and warns on times outside the periods', () => {
    const csv = 'code,title,section,units,days,period\nIT1,One,A,4,MTh,P2\nIT2,Two,A,3,TF,';
    const { items, errors } = importSubjects(csv + '\n', settings);
    expect(errors).toEqual([]);
    expect(items[0]).toMatchObject({ start: 540, end: 660 });
    const data = emptyData();
    data.subjects = [{ ...items[0], start: 550, end: 670 }];
    expect(validate(data).some((i) => i.message.includes('does not match the time periods'))).toBe(true);
  });
});
