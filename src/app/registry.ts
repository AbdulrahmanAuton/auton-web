import type { Feature } from './feature';

/** Collects every area. Read FEATURES at render time only (areas import the Shell, which reads this). */
const modules = import.meta.glob<{ feature: Feature }>('../features/*/index.ts', { eager: true });
export const FEATURES: Feature[] = Object.values(modules).map((m) => m.feature).filter(Boolean);
