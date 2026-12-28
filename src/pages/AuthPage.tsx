import { Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Logo } from '../components/ui/Logo';
import { api, errorMessage } from '../services/api';
import type { AuthSessionState } from '../types/map';

interface AuthPageProps {
  needsSetup: boolean;
  setupTokenRequired: boolean;
  isLight: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (session: AuthSessionState) => void;
}

function PlanIllustration() {
  return (
    <svg viewBox="0 0 360 190" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Strefy */}
      <rect
        x="16"
        y="16"
        width="195"
        height="158"
        rx="8"
        fill="rgba(74, 120, 166, 0.06)"
        stroke="#4f8a64"
        strokeOpacity="0.45"
        strokeDasharray="5 4"
      />
      <rect
        x="224"
        y="16"
        width="120"
        height="158"
        rx="8"
        fill="rgba(74, 120, 166, 0.06)"
        stroke="#4a78a6"
        strokeOpacity="0.45"
        strokeDasharray="5 4"
      />
      {/* Ściany */}
      <path d="M12 12H348V178H12V12Z" stroke="currentColor" strokeOpacity="0.35" strokeWidth="4" />
      <line x1="218" y1="12" x2="218" y2="112" stroke="currentColor" strokeOpacity="0.35" strokeWidth="4" />
      <line x1="218" y1="146" x2="218" y2="178" stroke="currentColor" strokeOpacity="0.35" strokeWidth="4" />
      {/* Łuk drzwi */}
      <path d="M218 112A34 34 0 0 0 184 146" stroke="#b7853a" strokeWidth="1.5" strokeDasharray="3 3" />
      <line x1="218" y1="146" x2="184" y2="146" stroke="#b7853a" strokeWidth="2.5" strokeLinecap="round" />
      {/* Trasy kablowe 90° */}
      <path d="M284 56H152V66" stroke="#4a78a6" strokeWidth="2" strokeLinecap="round" />
      <path d="M284 56H72V66" stroke="#4a78a6" strokeWidth="2" strokeLinecap="round" />
      <path d="M284 56V132" stroke="#8a5a9e" strokeWidth="2" strokeDasharray="4 3" />
      {/* Węzły sprzętu */}
      <rect
        x="264"
        y="38"
        width="40"
        height="36"
        rx="6"
        fill="var(--surface)"
        stroke="#4f8a64"
        strokeWidth="2"
      />
      <circle cx="284" cy="56" r="4" fill="#4f8a64" />
      <rect
        x="264"
        y="118"
        width="40"
        height="32"
        rx="6"
        fill="var(--surface)"
        stroke="#8a5a9e"
        strokeWidth="2"
      />
      <rect
        x="50"
        y="66"
        width="44"
        height="28"
        rx="5"
        fill="var(--surface)"
        stroke="#4a78a6"
        strokeWidth="1.8"
      />
      <rect
        x="130"
        y="66"
        width="44"
        height="28"
        rx="5"
        fill="var(--surface)"
        stroke="#4a78a6"
        strokeWidth="1.8"
      />
      <rect
        x="50"
        y="120"
        width="44"
        height="28"
        rx="5"
        fill="var(--surface)"
        stroke="#4f8a64"
        strokeWidth="1.8"
      />
      <circle cx="88" cy="72" r="2.5" fill="#4f8a64" />
      <circle cx="168" cy="72" r="2.5" fill="#4f8a64" />
      <circle cx="88" cy="126" r="2.5" fill="#b7853a" />
    </svg>
  );
}

export function AuthPage({
  needsSetup,
  setupTokenRequired,
  isLight,
  onToggleTheme,
  onAuthenticated
}: AuthPageProps) {
  const [username, setUsername] = useState(needsSetup ? 'admin' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (needsSetup && password !== confirmPassword) {
      setError('Hasła nie są takie same.');
      return;
    }
    setLoading(true);
    try {
      onAuthenticated(
        needsSetup
          ? await api.setupAdmin(username, password, setupToken)
          : await api.login(username, password)
      );
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  const passwordType = showPassword ? 'text' : 'password';
  return (
    <div className="auth-page">
      <div className="auth-shell">
        <div className="auth-showcase">
          <Logo />
          <PlanIllustration />
          <p>Rzuty pięter · Okablowanie · Ewidencja IT</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-form-header">
            <h1>{needsSetup ? 'Nowe konto admina' : 'Logowanie'}</h1>
            <button
              type="button"
              className="btn-icon"
              onClick={onToggleTheme}
              aria-label={isLight ? 'Ciemny motyw' : 'Jasny motyw'}
            >
              {isLight ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>

          <label className="field">
            Login
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              autoFocus
              required
              maxLength={32}
            />
          </label>

          <div className="field">
            <label htmlFor="password">Hasło</label>
            <div className="input-with-button">
              <input
                id="password"
                className="input"
                type={passwordType}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? 'Min. 8 znaków' : ''}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                required
                minLength={needsSetup ? 8 : 1}
                maxLength={128}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ukryj hasło' : 'Pokaż hasło'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {needsSetup && (
            <label className="field">
              Powtórz hasło
              <input
                className="input"
                type={passwordType}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
          )}

          {setupTokenRequired && (
            <label className="field">
              Token instalacyjny
              <input
                className="input"
                type="password"
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                placeholder="Wartość SETUP_TOKEN z serwera"
                autoComplete="off"
                required
              />
            </label>
          )}

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-large" disabled={loading}>
            {loading ? 'Sprawdzanie…' : needsSetup ? 'Utwórz konto' : 'Zaloguj'}
          </button>

          {!needsSetup && <p className="auth-note">Nie pamiętasz hasła? Nowe ustawi administrator.</p>}
        </form>
      </div>
    </div>
  );
}
