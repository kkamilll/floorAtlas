import { KeyRound, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import type { AuthUser, ManagedUser, UserRole } from '../types/map';
import { ROLE_NAMES } from './UserMenu';
import { useFeedback } from './ui/Feedback';
import { Modal } from './ui/Modal';

const ROLES: UserRole[] = ['admin', 'editor', 'viewer'];

interface Message {
  kind: 'ok' | 'error';
  text: string;
}

function RoleSelect({
  value,
  onChange,
  label
}: {
  value: UserRole;
  onChange: (r: UserRole) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as UserRole)}
    >
      {ROLES.map((role) => (
        <option key={role} value={role}>
          {ROLE_NAMES[role]}
        </option>
      ))}
    </select>
  );
}

function PasswordInput({
  value,
  onChange,
  isNew
}: {
  value: string;
  onChange: (v: string) => void;
  isNew?: boolean;
}) {
  return (
    <input
      type="password"
      className="input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={isNew ? 'Min. 8 znaków' : ''}
      autoComplete={isNew ? 'new-password' : 'current-password'}
      minLength={isNew ? 8 : 1}
      maxLength={128}
      required
    />
  );
}

export function UsersModal({ currentUser, onClose }: { currentUser: AuthUser; onClose: () => void }) {
  const isAdmin = currentUser.role === 'admin';
  const { confirm } = useFeedback();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [message, setMessage] = useState<Message | null>(null);
  const [draft, setDraft] = useState({ username: '', password: '', role: 'editor' as UserRole });
  const [own, setOwn] = useState({ current: '', next: '' });
  const [reset, setReset] = useState<{ userId: number; password: string } | null>(null);

  const loadUsers = useCallback(async () => {
    if (isAdmin) setUsers(await api.getUsers());
  }, [isAdmin]);

  /** Wykonuje akcję, pokazuje jej wynik i odświeża listę kont. */
  const run = async (action: () => Promise<unknown>, success: string): Promise<boolean> => {
    setMessage(null);
    try {
      await action();
      await loadUsers();
      setMessage({ kind: 'ok', text: success });
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: errorMessage(err) });
      return false;
    }
  };

  useEffect(() => {
    loadUsers().catch((err) => setMessage({ kind: 'error', text: errorMessage(err) }));
  }, [loadUsers]);

  const createUser = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api.createUser(draft), `Dodano konto ${draft.username}.`)) {
      setDraft({ username: '', password: '', role: 'editor' });
    }
  };

  const changeOwnPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api.changeOwnPassword(own.current, own.next), 'Hasło zostało zmienione.')) {
      setOwn({ current: '', next: '' });
    }
  };

  const resetPassword = async (e: FormEvent, user: ManagedUser) => {
    e.preventDefault();
    if (!reset) return;
    if (
      await run(
        () => api.updateUser(user.id, { password: reset.password }),
        `Nowe hasło dla ${user.username} zapisane.`
      )
    ) {
      setReset(null);
    }
  };

  const deleteUser = async (user: ManagedUser) => {
    const ok = await confirm({
      title: 'Usunąć konto?',
      message: `Konto ${user.username} straci dostęp od razu.`,
      confirmLabel: 'Usuń',
      danger: true
    });
    if (ok) await run(() => api.deleteUser(user.id), `Usunięto konto ${user.username}.`);
  };

  return (
    <Modal title={isAdmin ? 'Konta' : 'Zmiana hasła'} onClose={onClose}>
      <div className="modal-body">
        {message && (
          <div className={`alert alert-${message.kind}`} role="status">
            {message.text}
          </div>
        )}

        {isAdmin && (
          <>
            <section>
              <h3>Użytkownicy</h3>
              <ul className="user-list">
                {users.map((user) => (
                  <li key={user.id}>
                    <div className="user-row">
                      <strong>{user.username}</strong>
                      {user.id === currentUser.id && <span className="tag">Ty</span>}
                      <span className="spacer" />
                      <RoleSelect
                        label={`Rola: ${user.username}`}
                        value={user.role}
                        onChange={(role) =>
                          run(
                            () => api.updateUser(user.id, { role }),
                            `${user.username}: ${ROLE_NAMES[role]}.`
                          )
                        }
                      />
                      <button
                        type="button"
                        className="btn-icon"
                        title="Ustaw nowe hasło"
                        aria-label={`Ustaw nowe hasło: ${user.username}`}
                        onClick={() =>
                          setReset(reset?.userId === user.id ? null : { userId: user.id, password: '' })
                        }
                      >
                        <KeyRound size={16} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon danger"
                        title="Usuń konto"
                        aria-label={`Usuń konto: ${user.username}`}
                        disabled={user.id === currentUser.id}
                        onClick={() => deleteUser(user)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    {reset?.userId === user.id && (
                      <form className="inline-form" onSubmit={(e) => resetPassword(e, user)}>
                        <PasswordInput
                          isNew
                          value={reset.password}
                          onChange={(password) => setReset({ userId: user.id, password })}
                        />
                        <button type="submit" className="btn">
                          Zapisz hasło
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h3>Nowe konto</h3>
              <form className="inline-form" onSubmit={createUser}>
                <label className="field">
                  Login
                  <input
                    className="input"
                    value={draft.username}
                    onChange={(e) => setDraft({ ...draft, username: e.target.value })}
                    placeholder="np. jan.kowalski"
                    autoComplete="off"
                    minLength={3}
                    maxLength={32}
                    required
                  />
                </label>
                <label className="field">
                  Hasło
                  <PasswordInput
                    isNew
                    value={draft.password}
                    onChange={(password) => setDraft({ ...draft, password })}
                  />
                </label>
                <label className="field">
                  Rola
                  <RoleSelect
                    label="Rola"
                    value={draft.role}
                    onChange={(role) => setDraft({ ...draft, role })}
                  />
                </label>
                <button type="submit" className="btn btn-primary">
                  Dodaj
                </button>
              </form>
            </section>
          </>
        )}

        <section>
          {isAdmin && <h3>Twoje hasło</h3>}
          <form className="inline-form" onSubmit={changeOwnPassword}>
            <label className="field">
              Obecne hasło
              <PasswordInput value={own.current} onChange={(current) => setOwn({ ...own, current })} />
            </label>
            <label className="field">
              Nowe hasło
              <PasswordInput isNew value={own.next} onChange={(next) => setOwn({ ...own, next })} />
            </label>
            <button type="submit" className="btn">
              Zmień
            </button>
          </form>
        </section>
      </div>
    </Modal>
  );
}
