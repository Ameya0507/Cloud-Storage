import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';

type Theme = 'system' | 'light' | 'dark';
export type View = 'list' | 'grid';

function stored(key: string) {
  try { return localStorage.getItem(`aether.${key}`); } catch { return null; }
}

function store(key: string, value: string) {
  try { localStorage.setItem(`aether.${key}`, value); } catch { /* Browser storage may be unavailable. */ }
}

const Preferences = createContext<{
  theme: Theme; view: View; opaque: boolean;
  setTheme: (theme: Theme) => void; setView: (view: View) => void; setOpaque: (opaque: boolean) => void;
} | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, changeTheme] = useState<Theme>(() => {
    const value = stored('theme');
    return value === 'light' || value === 'dark' ? value : 'system';
  });
  const [view, changeView] = useState<View>(() => stored('view') === 'grid' ? 'grid' : 'list');
  const [opaque, changeOpaque] = useState(() => stored('opaque') === 'true');
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.themeSwitching = 'true';
    dataset.theme = theme;
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => { delete dataset.themeSwitching; });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [theme]);
  useLayoutEffect(() => {
    document.documentElement.dataset.opaque = String(opaque);
  }, [opaque]);
  return <Preferences.Provider value={{
    theme, view, opaque,
    setTheme(value) { store('theme', value); changeTheme(value); },
    setView(value) { store('view', value); changeView(value); },
    setOpaque(value) { store('opaque', String(value)); changeOpaque(value); },
  }}>{children}</Preferences.Provider>;
}

export function usePreferences() { return useContext(Preferences)!; }
