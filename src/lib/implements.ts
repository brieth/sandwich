/**
 * What you pick up for an exercise, shown as a small icon beside its name.
 *
 * It's the part of a lift that isn't in the name and that you have to walk
 * across the gym for, so the Routine tab doubles as a "what do I need" list and
 * a workout card says it without spelling it out.
 *
 * Machines and barbells carry one too, so every row has an icon and the column
 * stays aligned rather than gapping where an exercise has no attachment.
 */
export type Implement =
  | 'barbell'
  | 'latbar' // wide pulldown bar, ends angled down
  | 'straight' // short straight cable bar
  | 'cambered' // the EZ curl bend
  | 'rope'
  | 'handle' // single D-handle / stirrup
  | 'handles' // two D-handles on one carabiner
  | 'vhandle' // close-grip V handle, two parallel grips
  // Bare carabiner, no attachment. Nothing is assigned to it. Kept because 3A
  // has gone back and forth between this and the D handle more than once.
  | 'clip'
  | 'machine'; // fixed grips, nothing to attach

const IMPLEMENT: Record<string, Implement> = {
  // Barbell
  'barbell-incline-bench-press': 'barbell',
  'barbell-bench-press': 'barbell',
  'barbell-decline-bench-press': 'barbell',
  // Pulldown bars
  'close-grip-lat-pulldown': 'latbar',
  'lat-pulldown': 'latbar',
  'wide-grip-lat-pulldown': 'latbar',
  // Seated rows: the lat bar, two D-handles on one clip, the V handle
  'cable-wide-grip-row': 'latbar',
  'cable-mid-grip-row': 'handles',
  'cable-row': 'vhandle', // the close grip row
  // Single D-handle
  'cable-single-arm-high-row': 'handle',
  'cable-single-arm-mid-row': 'handle',
  'cable-single-arm-low-row': 'handle',
  'cable-high-crossover-fly': 'handle',
  'cable-mid-crossover-fly': 'handle',
  'cable-low-crossover-fly': 'handle',
  'cable-behind-the-back-bicep-curl': 'handle',
  'cable-behind-the-back-lateral-raise': 'handle',
  'cable-high-woodchopper': 'handle',
  'cable-low-woodchopper': 'handle',
  'cable-oblique-crunch': 'handle',
  'cable-single-arm-underhand-tricep-pushdown': 'handle', // the cross-body extension
  'cable-single-arm-rear-delt-fly': 'handle',
  // Rope
  'cable-face-pull': 'rope',
  'cable-high-overhead-tricep-extension': 'rope',
  'cable-tricep-pushdown': 'rope',
  'cable-crunch': 'rope',
  'cable-hammer-curl': 'rope',
  // Cambered bar
  'cable-bicep-curl': 'cambered',
  'cable-upright-row': 'cambered',
  // Straight bar
  'cable-low-overhead-tricep-extension': 'straight',
  'cable-reverse-curl': 'straight',
  // Machines: fixed grips
  'machine-leg-press': 'machine',
  'machine-leg-curl': 'machine',
  'machine-leg-extension': 'machine',
  'machine-hip-abductor': 'machine',
  'machine-hip-adductor': 'machine',
  // Retired, so History still shows an icon
  'barbell-close-grip-bench-press': 'barbell',
  'cable-straight-arm-pulldown': 'straight',
  'cable-front-raise': 'straight',
  'cable-underhand-tricep-pushdown': 'straight',
  'cable-single-arm-low-overhead-tricep-extension': 'handle',
  'cable-single-arm-reverse-curl': 'handle',
  'cable-overhead-bicep-curl': 'handle',
  'cable-rear-delt-fly': 'handle',
  'v-bar-pulldown': 'latbar',
  'reverse-grip-pull-down': 'latbar',
  'shotgun-row': 'handle',
  'machine-glute-bridge': 'machine',
  'machine-lying-hamstring-curl': 'machine',
};

export const IMPLEMENT_LABELS: Record<Implement, string> = {
  barbell: 'Barbell',
  latbar: 'Pulldown bar',
  straight: 'Straight',
  cambered: 'Cambered',
  rope: 'Rope',
  handle: 'Handle',
  handles: 'Two handles',
  vhandle: 'V handle',
  clip: 'No attachment',
  machine: 'Machine',
};

export function implementFor(exerciseId: string): Implement | null {
  return IMPLEMENT[exerciseId] ?? null;
}
