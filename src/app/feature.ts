import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ForcedState, Role } from '../api/types';
import type { Bi } from '../lib/i18n';

/** Each area of the product is a folder in src/features/<area>/ with an index.ts exporting `feature`.
 *  The shell collects them, so areas never edit a shared routes or nav file. */

export type NavSection = 'work' | 'customer' | 'build' | 'govern' | 'access' | 'settings';
export const NAV_SECTIONS: { id: NavSection; label: Bi }[] = [
  { id: 'work', label: { en: 'Work', ar: 'العمل' } },
  { id: 'customer', label: { en: 'Customer', ar: 'العميل' } },
  { id: 'build', label: { en: 'Build', ar: 'البناء' } },
  { id: 'govern', label: { en: 'Govern', ar: 'الحوكمة' } },
  { id: 'access', label: { en: 'Access', ar: 'الوصول' } },
  { id: 'settings', label: { en: 'Settings', ar: 'الإعدادات' } },
];

export type NavItem = {
  id: string; section: NavSection; label: Bi; icon: LucideIcon; path: string; order: number;
  /** Who sees it; omit for everyone signed in. */
  roles?: Role[];
  /** Live count (e.g. waiting decisions); read with countLabel. */
  useCount?: () => { count?: number; label?: Bi } | undefined;
};

export type FeatureRoute = {
  path: string;
  element: ReactNode;
  /** Who may open it; others get the permission-denied state. Omit for everyone signed in. */
  roles?: Role[];
  /** Routes outside the console frame (sign in, consent, error pages). */
  bare?: boolean;
  /** Public routes that do not need a session. */
  public?: boolean;
};

/** One screenshot for the review gallery: a requirement flow, a screen in it, and the states to capture. */
export type Screen = {
  flow: string;            // requirement flow id: M1, A2, P4, B12, F3, S1 ...
  title: Bi;               // screen name in the flow
  path: string;            // URL to open (may include query)
  as?: string;             // person id to view as (defaults to p_noura, admin)
  states?: ForcedState[];  // extra states to capture besides the default
  /** Optional: CSS selector to click before capturing (open a dialog or sheet). */
  click?: string | { en: string; ar: string };
  order?: number;
  /** Requirement segment when it differs from the feature's (M1 lives in auth but belongs to member). */
  segment?: Feature['segment'];
};

export type Feature = {
  id: string;
  /** Requirement segment: member, builder, admin, access, fde, system. */
  segment: 'member' | 'builder' | 'admin' | 'access' | 'fde' | 'system';
  nav?: NavItem[];
  routes: FeatureRoute[];
  screens: Screen[];
};

