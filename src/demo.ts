import { emptyData, newId } from './defaults';
import type { AppData, Day, Period, Room, Subject, Teacher } from './types';

/**
 * Demo dataset for presentations: 100 records in total
 * (45 subjects, 15 rooms, 40 teachers). It is fixed (not random) so every
 * demo looks the same, and it includes one subject nobody can teach so the
 * conflict list has something to show.
 */

// code, title, hours/wk, meetings/wk, room type, sections, group
type S = [string, string, number, number, 'Lecture' | 'Lab', number, string];
const SUBJECTS: S[] = [
  // BSIT
  ['IT101', 'Introduction to Computing', 3, 2, 'Lecture', 3, 'BSIT-1'],
  ['IT102', 'Computer Programming 1', 3, 2, 'Lecture', 3, 'BSIT-1'],
  ['IT102L', 'Computer Programming 1 Lab', 3, 1, 'Lab', 3, 'BSIT-1'],
  ['GE101', 'Understanding the Self', 3, 2, 'Lecture', 3, 'BSIT-1'],
  ['GE102', 'Mathematics in the Modern World', 3, 2, 'Lecture', 3, 'BSIT-1'],
  ['IT201', 'Data Structures and Algorithms', 3, 2, 'Lecture', 2, 'BSIT-2'],
  ['IT201L', 'Data Structures Lab', 3, 1, 'Lab', 2, 'BSIT-2'],
  ['IT202', 'Database Management Systems', 3, 2, 'Lecture', 2, 'BSIT-2'],
  ['IT202L', 'Database Management Systems Lab', 3, 1, 'Lab', 2, 'BSIT-2'],
  ['IT203', 'Object-Oriented Programming', 3, 2, 'Lecture', 2, 'BSIT-2'],
  ['IT301', 'Web Systems and Technologies', 3, 2, 'Lecture', 2, 'BSIT-3'],
  ['IT301L', 'Web Systems Lab', 3, 1, 'Lab', 2, 'BSIT-3'],
  ['IT302', 'Networking 1', 3, 2, 'Lecture', 2, 'BSIT-3'],
  ['IT302L', 'Networking 1 Lab', 3, 1, 'Lab', 2, 'BSIT-3'],
  ['IT303', 'Information Assurance and Security', 3, 2, 'Lecture', 2, 'BSIT-3'],
  ['IT401', 'Capstone Project 1', 3, 1, 'Lecture', 2, 'BSIT-4'],
  ['IT402', 'Systems Administration and Maintenance', 3, 2, 'Lecture', 2, 'BSIT-4'],
  ['IT403', 'Social and Professional Issues', 3, 2, 'Lecture', 2, 'BSIT-4'],
  // BSCS
  ['CS101', 'Discrete Structures 1', 3, 2, 'Lecture', 2, 'BSCS-1'],
  ['CS102', 'Fundamentals of Programming', 3, 2, 'Lecture', 2, 'BSCS-1'],
  ['CS102L', 'Fundamentals of Programming Lab', 3, 1, 'Lab', 2, 'BSCS-1'],
  ['GE103', 'Purposive Communication', 3, 2, 'Lecture', 2, 'BSCS-1'],
  ['CS201', 'Discrete Structures 2', 3, 2, 'Lecture', 2, 'BSCS-2'],
  ['CS202', 'Computer Organization and Architecture', 3, 2, 'Lecture', 2, 'BSCS-2'],
  ['CS203', 'Algorithms and Complexity', 3, 2, 'Lecture', 2, 'BSCS-2'],
  ['CS203L', 'Algorithms Lab', 3, 1, 'Lab', 2, 'BSCS-2'],
  ['CS301', 'Automata Theory and Formal Languages', 3, 2, 'Lecture', 1, 'BSCS-3'],
  ['CS302', 'Operating Systems', 3, 2, 'Lecture', 1, 'BSCS-3'],
  ['CS302L', 'Operating Systems Lab', 3, 1, 'Lab', 1, 'BSCS-3'],
  ['CS303', 'Software Engineering 1', 3, 2, 'Lecture', 1, 'BSCS-3'],
  ['CS304', 'Intelligent Systems', 3, 2, 'Lecture', 1, 'BSCS-3'],
  ['CS401', 'Thesis 1', 3, 1, 'Lecture', 1, 'BSCS-4'],
  ['CS402', 'Programming Languages', 3, 2, 'Lecture', 1, 'BSCS-4'],
  ['CS403', 'CS Elective: Quantum Computing', 3, 2, 'Lecture', 1, 'BSCS-4'],
  // BSIS
  ['IS101', 'Fundamentals of Information Systems', 3, 2, 'Lecture', 2, 'BSIS-1'],
  ['IS102', 'Computer Programming for IS', 3, 2, 'Lecture', 2, 'BSIS-1'],
  ['IS102L', 'Computer Programming for IS Lab', 3, 1, 'Lab', 2, 'BSIS-1'],
  ['IS201', 'Organization and Management Concepts', 3, 2, 'Lecture', 1, 'BSIS-2'],
  ['IS202', 'Business Process Management', 3, 2, 'Lecture', 1, 'BSIS-2'],
  ['IS203', 'Systems Analysis and Design', 3, 2, 'Lecture', 1, 'BSIS-2'],
  ['IS301', 'Enterprise Architecture', 3, 2, 'Lecture', 1, 'BSIS-3'],
  ['IS302', 'IS Project Management', 3, 2, 'Lecture', 1, 'BSIS-3'],
  ['IS303', 'Data Analytics', 3, 2, 'Lecture', 1, 'BSIS-3'],
  ['IS303L', 'Data Analytics Lab', 3, 1, 'Lab', 1, 'BSIS-3'],
  ['IS401', 'IS Capstone Project', 3, 1, 'Lecture', 1, 'BSIS-4'],
];

// name, type, capacity, availability ("" = always available)
type R = [string, 'Lecture' | 'Lab', number, Array<[Day[], number, number]>];
const WEEK: Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS: Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const h = (x: number) => x * 60;
const ROOMS: R[] = [
  ['Rm 301', 'Lecture', 45, []],
  ['Rm 302', 'Lecture', 45, []],
  ['Rm 303', 'Lecture', 40, []],
  ['Rm 304', 'Lecture', 40, [[WEEKDAYS, h(7), h(17)]]],
  ['Rm 305', 'Lecture', 40, [[WEEK, h(7), h(12)], [WEEK, h(17), h(21)]]],
  ['Rm 401', 'Lecture', 50, []],
  ['Rm 402', 'Lecture', 50, [[WEEKDAYS, h(7), h(21)]]],
  ['Rm 403', 'Lecture', 35, [[WEEK, h(12), h(21)]]],
  ['AVR', 'Lecture', 80, [[['Mon', 'Wed', 'Fri'], h(8), h(17)]]],
  ['Lab A', 'Lab', 35, []],
  ['Lab B', 'Lab', 35, []],
  ['Lab C', 'Lab', 30, [[WEEKDAYS, h(7), h(21)]]],
  ['Lab D', 'Lab', 30, [[WEEK, h(7), h(17)]]],
  ['Net Lab', 'Lab', 25, [[WEEKDAYS, h(8), h(20)]]],
  ['Mac Lab', 'Lab', 25, [[['Tue', 'Thu', 'Sat'], h(7), h(19)]]],
];

// name, subjects, preferred times, max hours, unavailable days
type T = [string, string, Period[], number, Day[]];
const M: Period[] = ['morning'];
const A: Period[] = ['afternoon'];
const E: Period[] = ['evening'];
const MA: Period[] = ['morning', 'afternoon'];
const AE: Period[] = ['afternoon', 'evening'];
const ANY: Period[] = [];
const TEACHERS: T[] = [
  ['Santos, Maria', 'IT101;IT102;IT102L', M, 24, []],
  ['Reyes, Jose', 'IT102;IT102L;IT201;IT201L', MA, 24, ['Sat']],
  ['Cruz, Ana', 'IT202;IT202L;IT301;IT301L', A, 21, []],
  ['Garcia, Paolo', 'IT301;IT301L;IT302;IT401', E, 18, []],
  ['Lim, Grace', 'GE101;GE103', MA, 24, []],
  ['Torres, Mark', 'IT101;IT302;IT202', E, 12, ['Wed']],
  ['Bautista, Carmela', 'GE102;CS101;CS201', M, 24, []],
  ['Villanueva, Ramon', 'IT203;CS102;CS102L', MA, 24, ['Sat']],
  ['Mendoza, Liza', 'IT302;IT302L;IT402', A, 21, []],
  ['Aquino, Dennis', 'IT303;IT402;CS302', AE, 18, []],
  ['Fernandez, Joy', 'IT403;IS201;IS302', M, 18, []],
  ['Ramos, Christian', 'CS202;CS302;CS302L', MA, 24, []],
  ['Navarro, Patricia', 'CS203;CS203L;CS301', A, 21, ['Sat']],
  ['Castillo, Miguel', 'CS303;IT401;IS203', E, 15, []],
  ['Dela Cruz, Rosa', 'IS101;IS102;IS102L', M, 24, []],
  ['Gonzales, Albert', 'IS202;IS203;IS301', A, 21, []],
  ['Flores, Angelica', 'IS303;IS303L;CS304', MA, 18, []],
  ['Rivera, Noel', 'CS401;CS402;CS304', AE, 15, []],
  ['Pascual, Teresa', 'GE101;GE102;GE103', M, 24, ['Sat']],
  ['Salazar, Eric', 'IT102L;IT201L;CS102L;IS102L', ANY, 24, []],
  ['Morales, Kristine', 'IT201;IT203;CS102', A, 21, []],
  ['Domingo, Arnel', 'IT202;IT202L;IS303', E, 18, []],
  ['Tan, Michelle', 'IT301;IT301L;IS102', MA, 24, []],
  ['Ocampo, Raymond', 'IT302L;IT402;IT303', AE, 21, []],
  ['Javier, Lourdes', 'CS101;CS201;GE102', A, 18, []],
  ['Manalo, Vincent', 'CS202;CS203;CS203L', E, 15, ['Mon']],
  ['Santiago, Bea', 'IS101;IS201;IS202', MA, 21, []],
  ['Valdez, Ronaldo', 'IS301;IS302;IS401', A, 18, []],
  ['Lopez, Camille', 'IT101;GE101;IT403', M, 21, []],
  ['Gutierrez, Paul', 'IT102;IT203;IT102L', E, 18, []],
  ['Del Rosario, Alma', 'GE103;IT403;IS201', AE, 15, []],
  ['Soriano, Jerome', 'CS301;CS402;CS401', M, 15, []],
  ['Padilla, Hazel', 'IS303L;IS102L;IT202L', ANY, 21, []],
  ['Esguerra, Ryan', 'IT303;IT302;IT302L', MA, 24, ['Sat']],
  ['Velasco, Diana', 'CS303;IS203;IS301', A, 18, []],
  ['Agustin, Mark Anthony', 'IT401;CS401;IS401', AE, 12, []],
  ['Rosales, Nina', 'GE102;CS101', E, 12, []],
  ['Cabrera, Leo', 'IT201;IT201L;CS203', M, 21, []],
  ['Marquez, Ivy', 'IS102;IS102L;IS101', AE, 18, []],
  ['Peña, Luz', 'IT202;IT301;IS303', E, 9, ['Mon']],
];

export function demoData(): AppData {
  const d = emptyData();
  d.settings.institution = 'Sample University';
  d.settings.department = 'College of Computer Studies';
  d.settings.term = '2nd Semester, SY 2026-2027';
  d.settings.preparedBy = '';
  d.subjects = SUBJECTS.map(
    ([code, title, hoursPerWeek, meetingsPerWeek, roomType, sections, group]): Subject => ({
      id: newId(),
      code,
      title,
      hoursPerWeek,
      meetingsPerWeek,
      roomType,
      sections,
      group,
    }),
  );
  d.rooms = ROOMS.map(
    ([name, type, capacity, avail]): Room => ({
      id: newId(),
      name,
      type,
      capacity,
      availability: avail.flatMap(([days, start, end]) => days.map((day) => ({ day, start, end }))),
    }),
  );
  d.teachers = TEACHERS.map(
    ([name, subjects, preferred, maxHours, unavailableDays]): Teacher => ({
      id: newId(),
      name,
      subjects: subjects.split(';'),
      preferred,
      maxHours,
      unavailableDays,
    }),
  );
  return d;
}

export const DEMO_COUNTS = { subjects: SUBJECTS.length, rooms: ROOMS.length, teachers: TEACHERS.length };
