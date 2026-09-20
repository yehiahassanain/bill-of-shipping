'use client';

import './LoginForm.css';
import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (res.ok) {
        router.push('/dashboard');
        router.refresh();
      } else {
        const data = await res.json();
        setError(data.error || 'Authentication failed.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="lf-page">
      {/* Corner markers */}
      <span className="lf-corner lf-corner--tl">+</span>
      <span className="lf-corner lf-corner--tr">+</span>
      <span className="lf-corner lf-corner--bl">+</span>
      <span className="lf-corner lf-corner--br">+</span>

      {/* System header */}
      <p className="lf-sys-header">ARCHIVE // SYS &nbsp;-&nbsp; DOCUMENT CONTROL TERMINAL</p>

      {/* Card */}
      <div className="lf-card">
        {/* Top: title section */}
        <div className="lf-card__top">
          <p className="lf-sheet-label">SHEET NO. 001 / ACCESS</p>
          <h1 className="lf-title">Sign in to Archive</h1>
          <p className="lf-desc">
            Enter your email address and password to access the document control system.
          </p>
        </div>

        {/* Divider */}
        <div className="lf-divider" />

        {/* Bottom: form section */}
        <div className="lf-card__bottom">
          <form onSubmit={handleSubmit} className="lf-form" noValidate>
            <div className="lf-field">
              <label htmlFor="login-email" className="lf-label">Enter your email address </label>
              <input
                id="login-email"
                type="email"
                className="lf-input"
                placeholder="e.g. admin@shipping.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                disabled={loading}
              />
            </div>

            <div className="lf-field">
              <label htmlFor="login-password" className="lf-label">Enter your password </label>
              <input
                id="login-password"
                type="password"
                className="lf-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                disabled={loading}
              />
            </div>

            {error && (
              <p className="lf-error" role="alert">{error}</p>
            )}

            <button
              id="btn-enter-archive"
              type="submit"
              className="lf-submit"
              disabled={loading}
            >
              {loading ? 'AUTHENTICATING…' : 'ENTER ARCHIVE'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
