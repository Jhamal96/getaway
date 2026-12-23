import { createContext, use, useMemo, useState, type ReactNode } from 'react';

/** The colour mode is chosen in the web app's Profile page; the native bars follow it. */
type Appearance = { dark: boolean; setDark: (dark: boolean) => void };

const AppearanceContext = createContext<Appearance>({ dark: true, setDark: () => {} });

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(true);
  const value = useMemo(() => ({ dark, setDark }), [dark]);
  return <AppearanceContext value={value}>{children}</AppearanceContext>;
}

export const useAppearance = () => use(AppearanceContext);

export const colors = {
  dark: { background: '#101426', bar: '#1c2037', text: '#fff5eb', soft: '#c1bbd2', tint: '#25d9d0', onTint: '#102329', pill: '#343047' },
  light: { background: '#fff5eb', bar: '#fffaf5', text: '#20243b', soft: '#62596c', tint: '#126b71', onTint: '#ffffff', pill: '#e0f2ef' },
};
