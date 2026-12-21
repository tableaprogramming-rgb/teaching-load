# Teaching Load Scheduler

A browser-only app for a department chair to build a faculty teaching-load schedule.

**Version 0.4.0-alpha** (early preview for feedback). See [CHANGELOG.md](CHANGELOG.md).

**Feedback and issues:** please [open an issue on GitHub](https://github.com/tableaprogramming-rgb/teaching-load/issues/new/choose) and pick *Feedback or idea* or *Bug report*. The app's **Send feedback** button opens the same page.

## How it works

0. **Time periods** are set in Settings (for example Period 1 = 7:00–9:00 AM, Period 2 = 9:00–11:00 AM). They apply to every school day and are the basis for subject times and teachers' preferred times.
1. **Subjects** are the classes you're offering, already scheduled: each row has a section, units (contact hours per week), days (2 meetings a week: MTh, TF or WS) and a time period (or consecutive periods, e.g. P1-P2). A custom time is still allowed but is flagged. A subject with a lecture and a laboratory has two rows with the same code and section, type `Lec` and `Lab`, each with its own time, and the two can go to different teachers.
2. **Teachers** have the subjects they can handle, preferred periods by day (ticked on a days × periods grid), target units and an optional lec/lab preference per subject.
3. **Assign teachers** gives every class a teacher (and a room, where none was given). It stays within each teacher's target units, prefers their preferred times and lec/lab choice, and never double-books a teacher or room.
4. Anything it can't settle is listed as a **conflict** with the reason. **Fix** shows which teachers are free. You can overload or underload a teacher by hand; it is flagged, not blocked.
5. **Download PDF** for the final document.

**Saving:** there is no cloud storage or database. Work is kept in the browser's local storage only. Use **Save config** to download a `.json` file and **Open config…** to load it again.

## CSV formats

Templates are in [`templates/`](templates) and on each tab's **Template** button. **Load demo data** fills the app with a fixed 100-record demo set (76 scheduled classes, 11 rooms, 13 teachers). One subject, CS403, has no teacher on purpose so the conflict list has an example.

**subjects.csv**: `code, title, section, type, units, days, period, start, end, room, group`
- `type`: `Lec`, `Lab` or blank (subject not split).
- `units`: contact hours per week; should match days × class length.
- `period`: a period from Settings: `P1`, `Period 1`, its name, or a range of consecutive periods `P1-P2`. Leave blank to use `start`/`end` instead.
- `days`: `MTh`, `TF`, `WS` (also `Mon;Thu`, `Mon-Fri`, …). Times (for custom `start`/`end`): `7:00 AM`, `13:30`, `1:30pm`.
- `room` (optional): leave blank to let the app pick a free Lecture or Lab room.
- `group` (optional, e.g. BSIT-1): flags overlapping classes for the same block of students.

**rooms.csv**: `room, type, capacity, days, start, end`
- One row per availability block; repeat the room for more blocks. Blank days/start/end = open during school hours.
- `type`: `Lecture` or `Lab`. Lab parts go to Lab rooms, everything else to Lecture rooms.

**teachers.csv**: `name, subjects, preferred_times, target_units, lec_lab_preference, unavailable_days`
- `subjects`: codes separated by semicolons, e.g. `IT101;IT102`.
- `preferred_times`: days and periods separated by commas, e.g. `"Mon/Thu P1-P3, Tue/Fri P4"`. Time ranges like `Mon 7:00 AM-12:00 PM` also work. Blank = no preference.
- `target_units`: what the app fills a teacher up to. Manual overload/underload is allowed and flagged.
- `lec_lab_preference` (optional): e.g. `IT102:Lab; IT201:Lec`.
- `unavailable_days` (optional): e.g. `Sat`.

Importing a CSV updates rows with the same key (code + section + type, room name, teacher name) and adds the rest.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # scheduler and parsing tests
npm run build    # static site in dist/
```

## Deploying to Vercel

Import the folder/repo in Vercel. It detects Vite automatically: build command `npm run build`, output directory `dist`. No environment variables are needed.
