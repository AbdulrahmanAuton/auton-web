import { useSyncExternalStore } from 'react';
import type { Locale } from '@auton/ui';

/** Language lives on <html lang dir>; every screen reads it from here. English first, Arabic written by meaning. */
const listeners = new Set<() => void>();
const read = (): Locale => (document.documentElement.lang === 'ar' ? 'ar' : 'en');

export function setLang(lang: Locale) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  try { localStorage.setItem('auton-lang', lang); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function useLang(): Locale {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, read, () => 'en');
}

/** t('Decisions', 'القرارات'). Both strings sit side by side in the code so they never drift. */
export function useT() {
  const lang = useLang();
  return (en: string, ar: string) => (lang === 'ar' ? ar : en);
}

/** Pick from a bilingual fixture value. */
export type Bi = { en: string; ar: string };
export function useBi() {
  const lang = useLang();
  return (v: Bi | string) => (typeof v === 'string' ? v : v[lang]);
}

export type Theme = 'light' | 'dark';
export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('auton-theme', theme); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}
export function useTheme(): Theme {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'), () => 'light');
}
