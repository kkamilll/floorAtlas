import { useCallback, useEffect, useState } from 'react';
import { HelpModal } from './components/HelpModal';
import { UsersModal } from './components/UsersModal';
import { useFeedback } from './components/ui/Feedback';
import { openDashboard, useRoute } from './hooks/useRoute';
import { useTheme } from './hooks/useTheme';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { EditorPage } from './pages/EditorPage';
import { Autosaver } from './services/Autosaver';
import { api, errorMessage, setSessionExpiredHandler } from './services/api';
import type { AuthSessionState, AuthUser } from './types/map';

const SIGNED_OUT: AuthSessionState = { authenticated: false, needsSetup: false, user: null, csrfToken: null };

/** Akcje dostępne z menu użytkownika na każdej stronie. */
export interface AppShell {
  user: AuthUser;
  isLight: boolean;
  toggleTheme: () => void;
  openAccounts: () => void;
  openHelp: () => void;
  logout: () => void;
  resetDemo: () => void;
}

export function App() {
  const { confirm, toast } = useFeedback();
  const { isLight, toggleTheme } = useTheme();
  const route = useRoute();
  const [session, setSession] = useState<AuthSessionState | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'accounts' | 'help' | null>(null);

  const loadSession = useCallback(() => {
    setStartError(null);
    api
      .getSession()
      .then(setSession)
      .catch((err) => setStartError(errorMessage(err)));
  }, []);

  useEffect(() => {
    loadSession();
    setSessionExpiredHandler(() => {
      Autosaver.discardAll();
      setDialog(null);
      setSession(SIGNED_OUT);
      toast('Sesja wygasła. Zaloguj się ponownie.', 'error');
    });

    const warnAboutUnsaved = (e: BeforeUnloadEvent) => {
      if (Autosaver.hasUnsavedChanges) e.preventDefault();
    };
    window.addEventListener('beforeunload', warnAboutUnsaved);
    return () => window.removeEventListener('beforeunload', warnAboutUnsaved);
  }, [loadSession, toast]);

  if (startError) {
    return (
      <div className="splash">
        <p>{startError}</p>
        <button className="btn btn-primary" onClick={loadSession}>
          Spróbuj ponownie
        </button>
      </div>
    );
  }
  if (!session) return <div className="splash">Ładowanie…</div>;
  if (!session.user) {
    return (
      <AuthPage
        needsSetup={session.needsSetup}
        setupTokenRequired={session.setupTokenRequired ?? false}
        isLight={isLight}
        onToggleTheme={toggleTheme}
        onAuthenticated={setSession}
      />
    );
  }

  const shell: AppShell = {
    user: session.user,
    isLight,
    toggleTheme,
    openAccounts: () => setDialog('accounts'),
    openHelp: () => setDialog('help'),
    resetDemo: async () => {
      const ok = await confirm({
        title: 'Przywrócić przykładowe plany?',
        message: 'Twoje zmiany w tej wersji demo znikną. Tego nie da się cofnąć.',
        confirmLabel: 'Przywróć',
        danger: true
      });
      if (!ok) return;
      try {
        Autosaver.discardAll();
        await api.resetDemo();
        openDashboard();
        location.reload();
      } catch (err) {
        toast(errorMessage(err), 'error');
      }
    },
    logout: async () => {
      try {
        await Autosaver.whenIdle();
        if (Autosaver.hasUnsavedChanges) {
          const ok = await confirm({
            title: 'Wylogować mimo niezapisanych zmian?',
            message: 'Ostatnich zmian na planie nie udało się zapisać. Po wylogowaniu przepadną.',
            confirmLabel: 'Wyloguj',
            danger: true
          });
          if (!ok) return;
        }
        await api.logout();
        Autosaver.discardAll();
        openDashboard();
        setSession(SIGNED_OUT);
      } catch (err) {
        toast(errorMessage(err), 'error');
      }
    }
  };

  return (
    <>
      {route.page === 'editor' ? (
        <EditorPage shell={shell} floorId={route.floorId} focusId={route.focusId} />
      ) : (
        <DashboardPage shell={shell} />
      )}
      {dialog === 'accounts' && <UsersModal currentUser={session.user} onClose={() => setDialog(null)} />}
      {dialog === 'help' && <HelpModal onClose={() => setDialog(null)} />}
    </>
  );
}
