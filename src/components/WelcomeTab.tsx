interface Props {
  onDemo: () => void;
  onGo: (tab: 'subjects' | 'rooms' | 'teachers' | 'settings' | 'schedule') => void;
}

const STEPS: Array<{ title: string; body: string; tab: Parameters<Props['onGo']>[0] }> = [
  {
    title: 'Set up the term',
    body: 'In Settings, enter your school, department, term and who prepared the schedule. Adjust school days and the morning, afternoon and evening hours if yours differ.',
    tab: 'settings',
  },
  {
    title: 'Add your subjects',
    body: 'List each subject with its weekly hours, how many times it meets per week, the room type it needs (Lecture or Lab) and how many sections to offer. Upload a CSV or type them in.',
    tab: 'subjects',
  },
  {
    title: 'Add your rooms',
    body: 'Give each room a type and the days and hours it can be used. Leave availability blank for a room that is free all day.',
    tab: 'rooms',
  },
  {
    title: 'Add your teachers',
    body: 'For each teacher, list the subject codes they can handle, their preferred time (morning, afternoon or evening), their maximum weekly hours and any days they are unavailable.',
    tab: 'teachers',
  },
  {
    title: 'Generate the schedule',
    body: 'One click assigns every section a teacher, days, time and room. It respects preferred times, loads and room availability, and never double-books a teacher, room or block of students.',
    tab: 'schedule',
  },
  {
    title: 'Resolve what is left, then download',
    body: 'Anything the app could not settle is listed as a conflict with the reason. Click Fix to see the free slots that would work. When you are happy, download the PDF to print or route for approval.',
    tab: 'schedule',
  },
];

const LINKS = [
  { label: 'GitHub', href: 'https://github.com/tableaprogramming-rgb' },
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
          <h2>Build your faculty teaching load in minutes, not weeks.</h2>
          <p>
            Preparing teaching loads by hand means juggling subjects, rooms, teacher preferences and limits, and then
            finding the clashes. This tool does the juggling for you. It proposes a complete schedule for every teacher,
            points out only the problems that need your judgment, and gives you a ready-to-print PDF.
          </p>
          <div className="toolbar">
            <button className="primary big" onClick={onDemo}>
              Try it with demo data
            </button>
            <button className="big" onClick={() => onGo('subjects')}>
              Start with my own data
            </button>
          </div>
          <p className="muted small">
            Everything stays in your browser. Nothing is uploaded to a server. Use <strong>Save config</strong> to keep a
            copy of your work as a file.
          </p>
        </div>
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
            Use the subject <strong>group</strong> (for example BSIT-1) so classes for the same block of students never
            overlap.
          </li>
          <li>
            Classes you change by hand are locked. <strong>Regenerate</strong> keeps them and rebuilds the rest.
          </li>
          <li>
            Your work autosaves in this browser. To move to another computer or keep a backup, use{' '}
            <strong>Save config</strong> and <strong>Open config</strong>.
          </li>
        </ul>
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
