import { useEffect, useState } from 'react';

const STORAGE_KEY = 'flooratlas_theme';

function initialTheme(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return saved === 'light';
  } catch {
    // localStorage bywa zablokowany w trybie prywatnym
  }
  return true;
}

export function useTheme() {
  const [isLight, setIsLight] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
    try {
      localStorage.setItem(STORAGE_KEY, isLight ? 'light' : 'dark');
    } catch {
      // j.w.
    }
  }, [isLight]);

  return { isLight, toggleTheme: () => setIsLight((v) => !v) };
}
