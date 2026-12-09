import type { ForcedState } from './types';

/** Frontend-first data layer. Every feature exposes typed functions in its own api.ts that call `mock()` today and
 *  the real backend later; screens never touch fixtures directly. */

export class ApiError extends Error {
  constructor(public kind: 'denied' | 'error' | 'offline' | 'not_found' | 'conflict', message: string = kind) { super(message); }
}

/** ?state=loading|empty|error|denied|stale|partial|offline|first_use forces a state on every request (QA). */
export function forcedState(): ForcedState | null {
  const s = new URLSearchParams(window.location.search).get('state');
  return (s as ForcedState) || null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Resolves fixtures after a realistic delay and honours forced states. `empty` returns the provided empty value. */
export async function mock<T>(value: T | (() => T), opts: { empty?: T; ms?: number } = {}): Promise<T> {
  const st = forcedState();
  if (st === 'loading') await new Promise(() => {});
  await wait(opts.ms ?? 250 + Math.random() * 250);
  if (st === 'error') throw new ApiError('error', 'Could not load. The service did not respond.');
  if (st === 'denied') throw new ApiError('denied');
  if (st === 'offline') throw new ApiError('offline');
  if ((st === 'empty' || st === 'first_use') && 'empty' in opts) return opts.empty as T;
  return typeof value === 'function' ? (value as () => T)() : structuredClone(value);
}

/** Mutations: same delay, fail only under ?state=error. Return the updated value. */
export async function mutate<T>(fn: () => T, ms = 400): Promise<T> {
  await wait(ms);
  if (forcedState() === 'error') throw new ApiError('error', 'Could not save. Nothing changed.');
  return fn();
}

/** Ids for new mock records. */
export const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
