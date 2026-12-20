# Teaching Load Scheduler

A browser-only app for a department chair to build a faculty teaching-load schedule.

1. Enter **subjects**, **rooms** (with availability) and **teachers** (subjects they can teach, preferred time, max load) by CSV upload or by typing them in.
2. Click **Generate schedule**. The app assigns every section a teacher, days, time and room, favoring each teacher's preferred time and balancing loads.
3. Anything it can't settle is listed under **Conflicts** with the reason. Click **Fix** to see free slots that fit and pick one, or set it by hand. Manually edited classes are locked so regenerating keeps them.
4. **Download PDF** for the final document (summary, conflicts, signature block, one page per teacher with a weekly grid, optional room schedules).

There is no server or database. Work autosaves in the browser's local storage. Use **Save config** to download a `.json` file and **Open config…** to load it again on any computer.

## CSV formats

Sample files are in [`templates/`](templates) and can also be downloaded from each tab (**Template** button). **Load demo data** fills the app with a fixed 100-record demo set (45 subjects, 15 rooms, 40 teachers across BSIT, BSCS and BSIS) for presentations. One subject, CS403, has no teacher on purpose so the conflict list has an example.

**subjects.csv**: `code, title, hours_per_week, meetings_per_week, room_type, sections, group`
- `meetings_per_week`: 2 gives pairs like MTh / TF / WS, 3 gives MWF / TThS, 1 is a single long session (labs).
- `room_type` must match a room's `type` (e.g. Lecture, Lab).
- `group` (optional, e.g. BSIT-1): section A of every subject in the group is the same block of students, so those classes won't overlap.

**rooms.csv**: `room, type, capacity, days, start, end`
- One row per availability block. Repeat the room for more blocks (e.g. mornings and evenings only).
- Days accept `Mon-Sat`, `Mon;Wed;Fri`, `MWF`, `TTh`, `All`. Times accept `7:00 AM`, `13:30`, `1:30pm`.
- Leave days/start/end blank for a room that's always available.

**teachers.csv**: `name, subjects, preferred_time, max_hours, unavailable_days`
- `subjects`: codes separated by semicolons, e.g. `IT101;IT102`.
- `preferred_time`: `morning`, `afternoon`, `evening` or several, e.g. `morning;afternoon`. Blank means no preference.
- `unavailable_days` (optional): e.g. `Sat`.

Importing a CSV updates rows with the same subject code / room name / teacher name and adds the rest.

## Rules the scheduler follows

- A teacher, a room, and a student group+section are never double-booked.
- Teachers stay within their max weekly hours and the daily limit (Settings), and off their unavailable days.
- Rooms are only used within their availability and must match the subject's room type.
- Preferred time is tried first. If nothing fits, it may use another time (flagged as a warning) unless that's turned off in Settings.
- Period windows (morning 7–12, afternoon 12–5, evening 5–9 by default), school days and the time step are set in **Settings**.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # scheduler and parsing tests
npm run build    # static site in dist/
```

## Deploying to Vercel

Import the folder/repo in Vercel. It detects Vite automatically: build command `npm run build`, output directory `dist`. No environment variables are needed.
