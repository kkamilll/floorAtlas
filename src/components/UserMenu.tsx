import { CircleHelp, CircleUser, LogOut, Moon, Sun, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AppShell } from '../App';
import { Menu, MenuItem } from './ui/Menu';

export const ROLE_NAMES = { admin: 'Admin', editor: 'Edytor', viewer: 'Podgląd' } as const;

/** Menu konta; `children` to dodatkowe pozycje właściwe dla strony. */
export function UserMenu({ shell, children }: { shell: AppShell; children?: ReactNode }) {
  const { user, isLight } = shell;
  return (
    <Menu label={<CircleUser size={18} />} title="Menu" buttonClass="btn-icon">
      <div className="menu-heading">
        <strong>{user.username}</strong>
        <small>{ROLE_NAMES[user.role]}</small>
      </div>
      {children}
      <MenuItem icon={<Users size={16} />} onClick={shell.openAccounts}>
        {user.role === 'admin' ? 'Konta' : 'Zmiana hasła'}
      </MenuItem>
      <MenuItem icon={isLight ? <Moon size={16} /> : <Sun size={16} />} onClick={shell.toggleTheme}>
        {isLight ? 'Ciemny motyw' : 'Jasny motyw'}
      </MenuItem>
      <MenuItem icon={<CircleHelp size={16} />} onClick={shell.openHelp}>
        Legenda i skróty
      </MenuItem>
      <hr />
      <MenuItem icon={<LogOut size={16} />} onClick={shell.logout}>
        Wyloguj
      </MenuItem>
    </Menu>
  );
}
