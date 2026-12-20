import { expect, it } from 'vitest';
import { demoData, DEMO_COUNTS } from './demo';
import { classLabel, generateSchedule, isPlaced, validate } from './scheduler';

it('demo data has 100 records and staffs everything except the intended conflict', () => {
  expect(DEMO_COUNTS.subjects + DEMO_COUNTS.rooms + DEMO_COUNTS.teachers).toBe(100);
  const d = demoData();
  expect(d.subjects.length + d.rooms.length + d.teachers.length).toBe(100);
  d.schedule = generateSchedule(d);
  const unplaced = d.schedule.assignments.filter((a) => !isPlaced(a));
  if (process.env.DEBUG) {
    console.log(DEMO_COUNTS, unplaced.map((a) => `${classLabel(a)}: ${a.note}`));
    console.log(validate(d).map((i) => `${i.severity}: ${i.message}`).join('\n'));
  }
  expect(unplaced.map((a) => a.subjectCode)).toEqual(['CS403']);
  expect(validate(d).filter((i) => i.severity === 'conflict')).toHaveLength(1);
});
