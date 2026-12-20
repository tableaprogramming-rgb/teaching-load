import { describe, expect, it } from 'vitest';
import { importRooms, importSubjects, importTeachers, TEMPLATES } from './csv';
import { emptyData } from './defaults';
import { dayPatterns, generateSchedule, isPlaced, validate } from './scheduler';
import { formatDaysShort, parseDays, parseTime } from './time';
import type { AppData } from './types';

function sampleData(): AppData {
  const data = emptyData();
  data.subjects = importSubjects(TEMPLATES.subjects).items;
  data.rooms = importRooms(TEMPLATES.rooms, data.settings).items;
  data.teachers = importTeachers(TEMPLATES.teachers, data.settings).items;
  return data;
}

describe('parsing', () => {
  it('reads times', () => {
    expect(parseTime('7:00 AM')).toBe(420);
    expect(parseTime('1:30pm')).toBe(810);
    expect(parseTime('13:30')).toBe(810);
    expect(parseTime('12:00 PM')).toBe(720);
    expect(parseTime('12:00 AM')).toBe(0);
    expect(parseTime('nonsense')).toBeNull();
  });
  it('reads days', () => {
    expect(parseDays('Mon-Fri')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    expect(parseDays('MWF')).toEqual(['Mon', 'Wed', 'Fri']);
    expect(parseDays('TTh')).toEqual(['Tue', 'Thu']);
    expect(parseDays('Mon;Sat')).toEqual(['Mon', 'Sat']);
    expect(parseDays('xyz')).toBeNull();
    expect(formatDaysShort(['Tue', 'Thu'])).toBe('TTh');
  });
  it('orders day patterns with even spacing first', () => {
    const days = emptyData().settings.days;
    expect(dayPatterns(days, 2).slice(0, 3)).toEqual([
      ['Mon', 'Thu'],
      ['Tue', 'Fri'],
      ['Wed', 'Sat'],
    ]);
    expect(dayPatterns(days, 3).slice(0, 2)).toEqual([
      ['Mon', 'Wed', 'Fri'],
      ['Tue', 'Thu', 'Sat'],
    ]);
  });
});

describe('scheduler', () => {
  it('imports the templates without errors', () => {
    const d = emptyData();
    expect(importSubjects(TEMPLATES.subjects).errors).toEqual([]);
    expect(importRooms(TEMPLATES.rooms, d.settings).errors).toEqual([]);
    expect(importTeachers(TEMPLATES.teachers, d.settings).errors).toEqual([]);
    expect(importRooms(TEMPLATES.rooms, d.settings).items).toHaveLength(5);
  });

  it('places every teachable section with no hard conflicts', () => {
    const data = sampleData();
    data.schedule = generateSchedule(data);
    const unplaced = data.schedule.assignments.filter((a) => !isPlaced(a));
    // IT402 has no qualified teacher in the sample on purpose.
    expect(unplaced.map((a) => a.subjectCode)).toEqual(['IT402']);
    const conflicts = validate(data).filter((i) => i.severity === 'conflict');
    expect(conflicts.every((c) => c.message.includes('IT402'))).toBe(true);
  });

  it('keeps locked assignments when regenerating', () => {
    const data = sampleData();
    data.schedule = generateSchedule(data);
    const first = data.schedule.assignments.find(isPlaced)!;
    first.locked = true;
    const again = generateSchedule(data);
    const kept = again.assignments.find((a) => a.id === first.id)!;
    expect(kept).toBeDefined();
    expect(kept.start).toBe(first.start);
    expect(validate({ ...data, schedule: again }).filter((i) => i.severity === 'conflict' && !i.message.includes('IT402'))).toEqual([]);
  });

  it('flags double-booking introduced by manual edits', () => {
    const data = sampleData();
    data.schedule = generateSchedule(data);
    const placed = data.schedule.assignments.filter(isPlaced);
    const [a, b] = placed.filter((x) => x.teacherId === placed[0].teacherId);
    b.days = [...a.days];
    b.start = a.start;
    b.end = a.end;
    const msgs = validate(data).map((i) => i.message);
    expect(msgs.some((m) => m.includes('double-booked'))).toBe(true);
  });

  it('explains when teachers are out of capacity', () => {
    const data = sampleData();
    data.teachers = data.teachers.map((t) => ({ ...t, maxHours: 3 }));
    data.schedule = generateSchedule(data);
    expect(data.schedule.assignments.some((a) => a.note?.includes('max load'))).toBe(true);
  });
});
