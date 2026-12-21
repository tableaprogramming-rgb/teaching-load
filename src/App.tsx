import { useEffect, useMemo, useRef, useState } from 'react';
import { demoData, DEMO_COUNTS } from './demo';
import { emptyData } from './defaults';
import { APP_VERSION, FEEDBACK_URL } from './version';
import { clearStorage, configFromJson, configToJson, downloadText, loadFromStorage, pickTextFile, saveToStorage, slug } from './files';
import { syncSchedule, validate } from './scheduler';
import type { AppData } from './types';
import { ask, tell } from './dialog';
import { RoomsTab } from './components/RoomsTab';
import { ScheduleTab } from './components/ScheduleTab';
import { SettingsTab } from './components/SettingsTab';
import { SubjectsTab } from './components/SubjectsTab';
import { TeachersTab } from './components/TeachersTab';
import { WelcomeTab } from './components/WelcomeTab';

type Tab = 'welcome' | 'subjects' | 'rooms' | 'teachers' | 'settings' | 'schedule';

export default function App() {
  const [data, setData] = useState<AppData>(() => loadFromStorage() ?? emptyData());
  const [tab, setTab] = useState<Tab>(() =>
    data.schedule ? 'schedule' : data.subjects.length || data.teachers.length ? 'subjects' : 'welcome',
  );
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const first = useRef(true);

  // Autosave to this browser (debounced).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      saveToStorage(data);
      setSavedAt(new Date());
    }, 400);
    return () => clearTimeout(t);
  }, [data]);

  // Subjects own the days and times, so keep the schedule's copies in step after every change.
  const update = (fn: (d: AppData) => AppData) => setData((d) => syncSchedule(fn(d)));
  const issues = useMemo(() => validate(data), [data]);
  const conflictCount = issues.filter((i) => i.severity === 'conflict').length;
  const isEmpty = !data.subjects.length && !data.rooms.length && !data.teachers.length;

  const replaceAll = async (next: AppData, message?: string) => {
    if (!isEmpty && !(await ask(message ?? 'Replace everything currently loaded?', 'Replace'))) return;
    setData(next);
    setTab(next.schedule ? 'schedule' : 'subjects');
  };

  const loadDemo = () => replaceAll(demoData(), 'Load the demo data (100 records)? This replaces everything currently loaded.');

  const saveConfig = () => {
    const name = slug([data.settings.department, data.settings.term].filter(Boolean).join(' ') || 'teaching-load');
    downloadText(configToJson(data), `${name}-config.json`, 'application/json');
  };

  const loadConfig = async () => {
    const file = await pickTextFile('.json,application/json');
    if (!file) return;
    try {
      await replaceAll(configFromJson(file.text), `Load "${file.name}"? This replaces everything currently loaded.`);
    } catch (e) {
      await tell((e as Error).message || 'Could not read that file.');
    }
  };

  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: 'welcome', label: 'Welcome' },
    { id: 'subjects', label: 'Subjects', count: data.subjects.length },
    { id: 'rooms', label: 'Rooms', count: data.rooms.length },
    { id: 'teachers', label: 'Teachers', count: data.teachers.length },
    { id: 'settings', label: 'Settings' },
    { id: 'schedule', label: 'Schedule' },
  ];

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">TL</span>
          <div>
            <h1>Teaching Load Scheduler</h1>
            <span className="muted small">
              {[data.settings.department, data.settings.term].filter(Boolean).join(' · ') || 'Set the department and term in Settings'}
            </span>
          </div>
        </div>
        <div className="toolbar">
          <span className="muted small autosave" title="Your work is kept in this browser. Save a config file to keep a copy or move to another computer.">
            {savedAt ? `Saved in this browser only, ${savedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Saved in this browser only'}
          </span>
          <a
            className="button-link"
            href={FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="Share feedback or report a problem on GitHub (needs a GitHub account)"
          >
            Send feedback
          </a>
          <button
            className="demo"
            title={`${DEMO_COUNTS.subjects} subjects, ${DEMO_COUNTS.rooms} rooms and ${DEMO_COUNTS.teachers} teachers for a quick demo`}
            onClick={loadDemo}
          >
            Load demo data
          </button>
          <button onClick={loadConfig}>Open config…</button>
          <button className="primary" onClick={saveConfig}>
            Save config
          </button>
          <button
            className="danger-ghost"
            onClick={async () => {
              if (!(await ask('Start over? This clears everything in this browser. Save a config first if you want to keep it.', 'Start over'))) return;
              clearStorage();
              setData(emptyData());
              setTab('welcome');
            }}
          >
            New
          </button>
        </div>
      </header>

      <nav className="tabs">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            {t.label}
            {t.count !== undefined && <span className="count">{t.count}</span>}
            {t.id === 'schedule' && data.schedule && conflictCount > 0 && <span className="count count-bad">{conflictCount}</span>}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'welcome' && <WelcomeTab onDemo={loadDemo} onGo={setTab} />}
        {tab === 'subjects' && <SubjectsTab data={data} update={update} />}
        {tab === 'rooms' && <RoomsTab data={data} update={update} />}
        {tab === 'teachers' && <TeachersTab data={data} update={update} />}
        {tab === 'settings' && <SettingsTab data={data} update={update} />}
        {tab === 'schedule' && <ScheduleTab data={data} issues={issues} update={update} />}
      </main>
      <footer className="muted small">
        Saved only in this browser. There is no cloud storage, so use <strong>Save config</strong> to download a copy of your work.
        <span className="version">
          {' '}
          · Version {APP_VERSION} (early preview) ·{' '}
          <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
            Send feedback or report an issue on GitHub
          </a>
        </span>
      </footer>
    </div>
  );
}
