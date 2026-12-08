import type { Emphasis } from '../types';

/**
 * Per-exercise hypertrophy rep target (a single fixed number).
 *
 * Expert consensus (Schoenfeld, Israetel/RP, Helms): growth happens across a
 * broad range near failure, but the practical sweet spot depends on the lift:
 *  - heavy compounds load well and fatigue a lot -> lower reps
 *  - vertical/horizontal pulls -> moderate reps
 *  - isolations / cables -> higher reps (metabolic stress, safer loaded light)
 *
 * The session-wide Low/Medium/High pick shifts every exercise's target while
 * keeping it appropriate for the exercise type.
 */
type Category = 'compound' | 'pull' | 'isolation';

const REPS: Record<Category, Record<Emphasis, number>> = {
  compound: { low: 6, medium: 8, high: 10 },
  pull: { low: 8, medium: 10, high: 12 },
  isolation: { low: 10, medium: 12, high: 14 },
};

// Exercise id (slug) -> category. Anything unlisted defaults to isolation.
const CATEGORY: Record<string, Category> = {
  // heavy compounds
  'barbell-incline-bench-press': 'compound',
  'barbell-bench-press': 'compound',
  'barbell-decline-bench-press': 'compound',
  'machine-leg-press': 'compound',
  // pulls — pulldowns and seated cable rows, each in three grip widths
  'close-grip-lat-pulldown': 'pull',
  'lat-pulldown': 'pull',
  'wide-grip-lat-pulldown': 'pull',
  'cable-wide-grip-row': 'pull',
  'cable-mid-grip-row': 'pull',
  'cable-row': 'pull', // the close grip row
  // retired, kept so older history keeps sensible rep targets
  'cable-single-arm-high-row': 'pull',
  'cable-single-arm-mid-row': 'pull',
  'cable-single-arm-low-row': 'pull',
  'barbell-close-grip-bench-press': 'compound',
  'v-bar-pulldown': 'pull',
  'reverse-grip-pull-down': 'pull',
  'shotgun-row': 'pull',
};

function categoryFor(exerciseId: string): Category {
  return CATEGORY[exerciseId] ?? 'isolation';
}

export function repsFor(exerciseId: string, emphasis: Emphasis): number {
  return REPS[categoryFor(exerciseId)][emphasis];
}

// Rough 1RM-equivalents (lb) used only until there's logged history. These run
// through the same inverse-Epley as real history, so the no-history suggestion
// also scales with the target rep count. Tuned so Mid emphasis ~= sensible loads.
const DEFAULT_1RM: Record<Category, number> = {
  compound: 120,
  pull: 105,
  isolation: 28,
};

export function defaultOneRMFor(exerciseId: string): number {
  return DEFAULT_1RM[categoryFor(exerciseId)];
}

export const EMPHASES: { id: Emphasis; label: string; hint: string }[] = [
  { id: 'low', label: 'Low', hint: 'heavier' },
  { id: 'medium', label: 'Mid', hint: 'moderate' },
  { id: 'high', label: 'High', hint: 'lighter' },
];

export function emphasisLabel(e: Emphasis): string {
  return EMPHASES.find((x) => x.id === e)?.label ?? 'Med';
}
