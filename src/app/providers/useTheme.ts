import { useEffect, useState } from 'react';
import { repos, saveSetting } from './data';
import { themeSchema, type Theme } from '../../shared/validation/theme';

function initialTheme(): Theme {
  try {
    const saved = themeSchema.safeParse(localStorage.getItem('theme'));
    if (saved.success) return saved.data;
  } catch {
    /* storage unavailable */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);
  useEffect(() => {
    repos.settings.getById('theme').then(
      (s) => {
        const v = themeSchema.safeParse(s?.value);
        if (v.success) setTheme(v.data);
      },
      () => {},
    );
  }, []);
  const toggle = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    saveSetting('theme', next).catch(() => {});
  };
  return { theme, toggle };
}
