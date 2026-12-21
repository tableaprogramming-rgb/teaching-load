# Changelog

Versions follow `MAJOR.MINOR.PATCH`. While the app is in early preview (0.x, tagged `alpha`), the middle number goes up for new features and the last for fixes. 1.0.0 will mark the first version a school uses for real.

## 0.4.0-alpha — Feedback on GitHub

- Send feedback button in the header, a "Help shape this app" section on the Welcome tab and a footer link, all opening a new GitHub issue.
- GitHub issue forms for "Feedback or idea" and "Bug report", with guided questions (area of the app, steps, app version, browser).

## 0.3.0-alpha — Time periods

- Settings has a list of time periods for the school day (add, rename, edit, remove, sort). They are the basis for subject times and teachers' preferred times.
- Subjects pick a period, or back-to-back periods such as P1-P2, from a dropdown. Custom times still work but are flagged.
- Teachers' preferred times are ticked on a days × periods grid, with Select all and Clear all, and whole-row or whole-column toggles.
- CSV files accept periods (`P2`, `Period 2`, `P1-P3`) for subject times and preferred times. Templates updated.
- Demo data uses eight 1.5-hour periods (still 100 records).
- Version number shown on the Welcome tab and in the footer.

## 0.2.0 — Feedback revision

- Welcome tab stresses that data is saved in the browser only, with no cloud storage, and that Save config downloads a copy.
- Subjects are scheduled offerings: 2 meetings a week (MTh, TF, WS) with a fixed time. Lecture and lab share a code and can go to different teachers. Units (contact hours a week) replace hours and meetings a week.
- Teachers have preferred times on specific days, target units (instead of max hours) and a lec/lab preference per subject.
- The app fills teachers up to their target units; manual overload and underload are allowed and flagged.

## 0.1.0 — Proof of concept

- Browser-only app: subjects, rooms and teachers by CSV upload or manual entry.
- Suggests a schedule per teacher and lists conflicts it can't settle.
- PDF export, Save/Open config file, browser cache.
- Load demo data (100 records) and a Welcome / How to use tab with credits.
