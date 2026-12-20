import { expect, it } from 'vitest';
import { demoData, DEMO_COUNTS } from './demo';
import { generateSchedule, isPlaced, validate } from './scheduler';

it('demo data has 100 records and schedules with only the intended conflict', () => {
  expect(DEMO_COUNTS.subjects + DEMO_COUNTS.rooms + DEMO_COUNTS.teachers).toBe(100);
  const d = demoData();
  d.schedule = generateSchedule(d);
  const unplaced = d.schedule.assignments.filter((a) => !isPlaced(a));
  const issues = validate(d);
  expect(unplaced.map((a) => a.subjectCode)).toEqual(['CS403']);
  expect(issues.filter((i) => i.severity === 'conflict')).toHaveLength(1);
});
