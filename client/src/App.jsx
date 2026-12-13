import { useEffect, useState } from 'react';
import { api, todayString } from './api.js';
import AuthForm from './components/AuthForm.jsx';
import ReadingsPage from './components/ReadingsPage.jsx';
import ReportsPage from './components/ReportsPage.jsx';

const STORAGE_KEY = 'sweety_session';

function loadSession() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return null;

  try {
    const session = JSON.parse(saved);
    if (typeof session?.token === 'string' && typeof session.user?.name === 'string') return session;
  } catch {
    // Discard malformed local session data and return to the login form.
  }
  localStorage.removeItem(STORAGE_KEY);
  return null;
}

export default function App() {
  const [session, setSession] = useState(loadSession);

  function saveSession(next) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
  }

  function logout() {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  }

  // If the saved token has expired or been rejected, go back to the login screen.
  useEffect(() => {
    if (!session) return;
    api('/auth/me', { token: session.token }).catch(() => logout());
    // Only check once, when the app loads with a saved session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!session) return <AuthForm onAuthenticated={saveSession} />;
  return <Dashboard user={session.user} token={session.token} onLogout={logout} />;
}

function Dashboard({ user, token, onLogout }) {
  const [date, setDate] = useState(todayString());
  const [tab, setTab] = useState('readings');

  return (
    <div className="app">
      <header className="topbar">
        <h1>Sweety</h1>
        <div className="topbar-right">
          <span>Hi, {user.name}</span>
          <button type="button" className="secondary" onClick={onLogout}>Log out</button>
        </div>
      </header>

      <main>
        <div className="toolbar">
          <label>
            Date{' '}
            <input
              type="date"
              value={date}
              max={todayString()}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </label>
          <nav className="tabs" aria-label="Primary">
            <button
              type="button"
              className={tab === 'readings' ? 'tab active' : 'tab'}
              aria-current={tab === 'readings' ? 'page' : undefined}
              onClick={() => setTab('readings')}
            >
              Readings
            </button>
            <button
              type="button"
              className={tab === 'reports' ? 'tab active' : 'tab'}
              aria-current={tab === 'reports' ? 'page' : undefined}
              onClick={() => setTab('reports')}
            >
              Reports
            </button>
          </nav>
        </div>

        {tab === 'readings'
          ? <ReadingsPage token={token} date={date} onDateChange={setDate} />
          : <ReportsPage token={token} date={date} />}
      </main>
    </div>
  );
}
