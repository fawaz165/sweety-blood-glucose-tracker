import { useState } from 'react';
import { api } from '../api.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthForm({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // 'login' or 'register'
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (field) => (e) => {
    setForm({ ...form, [field]: e.target.value });
    if (error) setError('');
  };

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError('');

    const email = form.email.trim();
    if (mode === 'register') {
      if (!form.name.trim()) {
        setError('Please enter your name.');
        return;
      }
      if (!EMAIL_RE.test(email)) {
        setError('Please enter a valid email address.');
        return;
      }
      if (form.password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
    } else if (!email || !form.password) {
      setError('Please enter your email and password.');
      return;
    }

    setBusy(true);
    try {
      const body = mode === 'register'
        ? { ...form, email }
        : { email, password: form.password };
      const data = await api(`/auth/${mode}`, { method: 'POST', body });
      onAuthenticated({ token: data.token, user: data.user });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={submit} noValidate>
        <h1>Sweety</h1>
        <p className="muted">Track your blood glucose readings.</p>

        <div className="tabs">
          <button
            type="button"
            className={mode === 'login' ? 'tab active' : 'tab'}
            aria-pressed={mode === 'login'}
            onClick={() => switchMode('login')}
          >
            Log in
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'tab active' : 'tab'}
            aria-pressed={mode === 'register'}
            onClick={() => switchMode('register')}
          >
            Sign up
          </button>
        </div>

        {mode === 'register' && (
          <label>
            Name
            <input value={form.name} onChange={update('name')} autoComplete="name" required />
          </label>
        )}
        <label>
          Email
          <input type="email" value={form.email} onChange={update('email')} autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={update('password')}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            required
          />
        </label>

        {mode === 'register' && <p className="muted small">At least 8 characters.</p>}
        {error && <p role="alert" className="error">{error}</p>}

        <button type="submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
      </form>
    </div>
  );
}
