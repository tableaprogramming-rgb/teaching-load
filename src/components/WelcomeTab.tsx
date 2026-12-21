import { APP_VERSION, FEEDBACK_URL, ISSUES_URL } from '../version';

interface Props {
  onDemo: () => void;
  onGo: (tab: 'subjects' | 'rooms' | 'teachers' | 'settings' | 'schedule') => void;
}

const STEPS: Array<{ title: string; body: string; tab: Parameters<Props['onGo']>[0] }> = [
  {
    title: 'Set up the term',
    body: 'In Settings, enter your school, department, term and who prepared the schedule. Set your school days and the time periods of the day (for example Period 1: 7:00 to 9:00 AM). Subject times and teacher preferred times are picked from these periods.',
    tab: 'settings',
  },
  {
    title: 'Add your subjects',
    body: 'List the classes you are offering, each with its section, units (contact hours a week), days (MTh, TF or WS) and time period. A subject with lecture and laboratory gets one row for each part. Upload a CSV or type them in.',
    tab: 'subjects',
  },
  {
    title: 'Add your rooms',
    body: 'Give each room a type and the days and hours it can be used. Leave availability blank for a room that is free all day.',
    tab: 'rooms',
  },
  {
    title: 'Add your teachers',
    body: 'For each teacher, list the subjects they can handle, the periods they prefer on each day (ticked on a simple grid), their target units, and whether they prefer the lecture or lab part of a subject.',
    tab: 'teachers',
  },
  {
    title: 'Assign teachers',
    body: 'One click gives every class a teacher, and a room where you left it blank. It follows preferred times and lec/lab preferences, fills teachers up to their target units, and never double-books a teacher or room.',
    tab: 'schedule',
  },
  {
    title: 'Resolve what is left, then download',
    body: 'Anything the app could not settle is listed as a conflict with the reason. Click Fix to see which teachers are free. You can also overload or underload a teacher by hand. When you are happy, download the PDF to print or route for approval.',
    tab: 'schedule',
  },
];

const LINKS = [
  { label: 'GitHub', href: 'https://github.com/tableaprogramming-rgb' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/eric-magto/' },
  { label: 'CV', href: 'https://tableaprogramming-rgb.github.io/eric-cv/' },
  { label: 'Website', href: 'https://eric-magto.vercel.app/' },
];

const AFFILIATIONS = [
  { label: 'USJR School of Computer Studies', href: 'https://usjr.edu.ph/programs/scs/about' },
  { label: 'Raykan Technologies', href: 'https://www.raykan.co/about' },
];

export function WelcomeTab({ onDemo, onGo }: Props) {
  return (
    <section className="welcome">
      <div className="hero">
        <div className="hero-text">
          <span className="version-badge" title="Early preview: features may still change based on feedback">
            Version {APP_VERSION}
          </span>
          <h2>Build your faculty teaching load in minutes, not weeks.</h2>
          <p>
            Preparing teaching loads by hand means matching every scheduled class with a teacher who can handle it, is
            free at that time, prefers it, and still has room in their load. This tool does the matching for you. It
            proposes a complete load for every teacher, points out only the problems that need your judgment, and gives
            you a ready-to-print PDF.
          </p>
          <div className="toolbar">
            <button className="primary big" onClick={onDemo}>
              Try it with demo data
            </button>
            <button className="big" onClick={() => onGo('subjects')}>
              Start with my own data
            </button>
          </div>
        </div>
      </div>

      <div className="save-note" role="note">
        <strong>Your work is saved only in this browser.</strong>
        <p>
          This app has no cloud storage or online database. What you enter is kept in this browser's local storage on
          this computer only. It is lost if you clear your browsing data, use a private window, or switch to another
          browser or computer, and no one else can see it.
        </p>
        <p>
          <strong>To keep your work, click Save config</strong> (top right) to download a configuration file. Keep that
          file somewhere safe and use <strong>Open config</strong> to load it again later or on another computer.
        </p>
      </div>

      <h3 className="welcome-h">How to use</h3>
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={i} className="step">
            <span className="step-num">{i + 1}</span>
            <div>
              <strong>{s.title}</strong>
              <p>{s.body}</p>
              <button className="link" onClick={() => onGo(s.tab)}>
                Go to {s.tab.charAt(0).toUpperCase() + s.tab.slice(1)}
              </button>
            </div>
          </li>
        ))}
      </ol>

      <div className="tips card">
        <h3>Good to know</h3>
        <ul>
          <li>
            Each data tab has a <strong>Template</strong> button with a sample CSV you can fill in using Excel or Google
            Sheets.
          </li>
          <li>
            Use the subject <strong>group</strong> (for example BSIT-1) to get a warning when classes for the same block of
            students overlap.
          </li>
          <li>
            Classes you change by hand are locked. <strong>Regenerate</strong> keeps them and rebuilds the rest.
          </li>
          <li>
            The target units guide the automatic assignment only. A teacher can end up overloaded or underloaded, and
            both are flagged so you can decide.
          </li>
        </ul>
      </div>

      <div className="feedback card">
        <div>
          <h3>Help shape this app</h3>
          <p>
            This is an early preview, and your feedback decides what comes next. Tell us what works, what is missing, or
            what went wrong by opening an issue on GitHub. Pick <strong>Feedback or idea</strong> or{' '}
            <strong>Bug report</strong> and fill in the short form. You need a free GitHub account to post.
          </p>
        </div>
        <div className="toolbar">
          <a className="button-link primary" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
            Send feedback on GitHub
          </a>
          <a className="button-link" href={ISSUES_URL} target="_blank" rel="noopener noreferrer">
            See open issues
          </a>
        </div>
      </div>

      <div className="credits card">
        <div>
          <span className="muted small">Developed by</span>
          <h3>Eric Magto</h3>
          <div className="link-row">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
                {l.label}
              </a>
            ))}
          </div>
        </div>
        <div>
          <span className="muted small">Affiliated with</span>
          <div className="link-row col">
            {AFFILIATIONS.map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
                {l.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
