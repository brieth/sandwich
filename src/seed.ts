import type { Exercise, Routine, RoutineExercise } from './types';

/**
 * [stable id, display name].
 *
 * The id is PERMANENT — all logged history, PRs, and weight suggestions key off
 * it, so it must never change. The name is just a label: edit it freely (here or
 * later) and the rename propagates without breaking history, because load()
 * prefers the seed's name for any known id.
 */
type ExRef = [id: string, name: string];

interface RoutineDef {
  id: string;
  name: string;
  exercises: ExRef[];
}

/**
 * The 200 lb Minimalist routine, exercises only.
 *  - Barbell instead of Smith machine.
 *  - A leg-menu slot in the middle of every workout, an ab-menu slot at the end.
 */
/*
 * Every day pairs a compound press or fly with a pulldown or row, the two
 * varied the same way through the cycle: the bench angle and the fly height,
 * the pulldown and row grip width. The rows' order runs opposite to the
 * pulldowns', so the lats and upper back alternate from day to day.
 *
 * The arm slot repeats three two-arm pairs twice per cycle, each pair on one
 * attachment and one pulley position: the curl and upright row on the bar at
 * the bottom, the overhead extension and hammer curl on the rope at the
 * bottom, the pushdown and face pull on the rope at the top. Each tricep pair
 * lands once on a press day and once on a fly day, so the press's tricep work
 * is spread across the cycle.
 */
const ROUTINE_DEFS: RoutineDef[] = [
  {
    id: '1a',
    name: '1A',
    exercises: [
      ['barbell-incline-bench-press', 'Barbell Incline Bench Press'],
      ['close-grip-lat-pulldown', 'Close Grip Lat Pulldown'],
      ['machine-leg-press', 'Machine Leg Press'],
      ['cable-bicep-curl', 'Cable Bicep Curl'],
      ['cable-upright-row', 'Cable Upright Row'],
    ],
  },
  {
    id: '1b',
    name: '1B',
    exercises: [
      ['cable-high-crossover-fly', 'Cable High Crossover Fly'],
      ['cable-wide-grip-row', 'Cable Wide Grip Row'],
      ['machine-leg-curl', 'Machine Leg Curl'],
      ['cable-low-overhead-tricep-extension', 'Cable Overhead Tricep Extension'],
      ['cable-hammer-curl', 'Cable Hammer Curl'],
    ],
  },
  {
    id: '2a',
    name: '2A',
    exercises: [
      ['barbell-bench-press', 'Barbell Bench Press'],
      ['lat-pulldown', 'Lat Pulldown'],
      ['machine-leg-press', 'Machine Leg Press'],
      ['cable-tricep-pushdown', 'Cable Tricep Pushdown'],
      ['cable-face-pull', 'Cable Face Pull'],
    ],
  },
  {
    id: '2b',
    name: '2B',
    exercises: [
      ['cable-mid-crossover-fly', 'Cable Mid Crossover Fly'],
      ['cable-mid-grip-row', 'Cable Mid Grip Row'],
      ['machine-leg-curl', 'Machine Leg Curl'],
      ['cable-bicep-curl', 'Cable Bicep Curl'],
      ['cable-upright-row', 'Cable Upright Row'],
    ],
  },
  {
    id: '3a',
    name: '3A',
    exercises: [
      ['barbell-decline-bench-press', 'Barbell Decline Bench Press'],
      ['wide-grip-lat-pulldown', 'Wide Grip Lat Pulldown'],
      ['machine-leg-press', 'Machine Leg Press'],
      ['cable-low-overhead-tricep-extension', 'Cable Overhead Tricep Extension'],
      ['cable-hammer-curl', 'Cable Hammer Curl'],
    ],
  },
  {
    id: '3b',
    name: '3B',
    exercises: [
      ['cable-low-crossover-fly', 'Cable Low Crossover Fly'],
      // Renamed, not re-ided, so the "Cable Row" sessions already logged on
      // the row station carry over as this row's history.
      ['cable-row', 'Cable Close Grip Row'],
      ['machine-leg-curl', 'Machine Leg Curl'],
      ['cable-tricep-pushdown', 'Cable Tricep Pushdown'],
      ['cable-face-pull', 'Cable Face Pull'],
    ],
  },
];

const DEFAULT_SETS = 3;
const DEFAULT_REPS = 10;

/**
 * The center "leg slot" is a menu the user picks from each workout. Listed
 * alphabetically by name.
 *
 * The id a workout carries in ROUTINE_DEFS is only what marks that slot as a
 * menu; it is never used as a selection, since startSession() blanks menu slots
 * so one gets picked fresh each session. So it must always be an id in this
 * list, or the slot silently becomes a fixed exercise.
 */
const LEG_OPTIONS: ExRef[] = [
  ['machine-hip-abductor', 'Machine Hip Abductor'],
  ['machine-hip-adductor', 'Machine Hip Adductor'],
  ['machine-leg-curl', 'Machine Leg Curl'],
  ['machine-leg-extension', 'Machine Leg Extension'],
  ['machine-leg-press', 'Machine Leg Press'],
];
export const LEG_OPTION_IDS = LEG_OPTIONS.map(([id]) => id);

/**
 * The trailing "ab slot" is a cable-ab menu appended to the END of every
 * workout (the leg slot sits in the middle). Listed alphabetically by name.
 * Pick one (or several) each session, or none.
 */
const AB_OPTIONS: ExRef[] = [
  ['cable-crunch', 'Cable Crunch'],
  ['cable-high-woodchopper', 'Cable High Woodchopper'],
  ['cable-low-woodchopper', 'Cable Low Woodchopper'],
  ['cable-oblique-crunch', 'Cable Oblique Crunch'],
];
export const AB_OPTION_IDS = AB_OPTIONS.map(([id]) => id);

function buildSeed(): { exercises: Exercise[]; routines: Routine[] } {
  const exerciseMap = new Map<string, Exercise>();
  const routines: Routine[] = [];

  // Register every leg- and ab-menu option so each has a name and its own history.
  for (const [id, name] of [...LEG_OPTIONS, ...AB_OPTIONS]) {
    if (!exerciseMap.has(id)) exerciseMap.set(id, { id, name });
  }

  for (const def of ROUTINE_DEFS) {
    const exercises: RoutineExercise[] = def.exercises.map(([id, name]) => {
      if (!exerciseMap.has(id)) exerciseMap.set(id, { id, name });
      const re: RoutineExercise = {
        exerciseId: id,
        targetSets: DEFAULT_SETS,
        targetReps: DEFAULT_REPS,
      };
      // The leg slot (its default is one of the leg options) becomes a menu.
      if (LEG_OPTION_IDS.includes(id)) re.options = LEG_OPTION_IDS;
      return re;
    });
    // Append the cable-ab menu to the end of every workout (starts unpicked).
    exercises.push({
      exerciseId: AB_OPTION_IDS[0],
      targetSets: DEFAULT_SETS,
      targetReps: DEFAULT_REPS,
      options: AB_OPTION_IDS,
    });
    routines.push({ id: def.id, name: def.name, exercises });
  }

  return { exercises: [...exerciseMap.values()], routines };
}

export const SEED = buildSeed();

/**
 * Every exercise id reachable in the current program, including every leg- and
 * ab-menu option.
 *
 * Exercises from earlier versions of the routine still sit in logged history,
 * and they are deliberately excluded from every derived metric so the numbers
 * describe the program as it stands. History still shows what was actually
 * performed; it just doesn't feed the totals.
 */
export const CURRENT_EXERCISE_IDS: ReadonlySet<string> = new Set(
  SEED.routines
    .flatMap((r) => r.exercises.flatMap((e) => [e.exerciseId, ...(e.options ?? [])]))
    .filter(Boolean),
);

export function isCurrentExercise(id: string): boolean {
  return CURRENT_EXERCISE_IDS.has(id);
}

/**
 * Free-weight barbell movements. Ids are permanent and every barbell lift is
 * prefixed, so the prefix is the test.
 *
 * These are the only exercises the built-in barbell stations apply to, and the
 * only ones a cable calibration can't apply to.
 */
export function isBarbellExercise(id: string): boolean {
  return id.startsWith('barbell-');
}

/**
 * The subset that feeds the Upper Body index: the chest, back, delt, bicep, and
 * tricep lifts.
 *
 * Legs are out because leg machines are levers and cams with no inline clip
 * point, so they can't be force-calibrated the way a cable stack can. Their
 * stack numbers are arbitrary machine units, and mixing those into an index
 * built on normalized pounds makes the total mean nothing. Leg press also
 * carries load an order of magnitude above a lateral raise, so it dominates the
 * sum on scale alone.
 *
 * Abs are out because the ab slot is an accessory menu, not a driver of the
 * development the index is meant to track. They're core rather than upper body,
 * so removing them is what makes the name exact.
 *
 * Per-exercise charts are unaffected; legs and abs still chart individually and
 * still count toward volume, weekly sets, and every other total.
 */
export const UPPER_BODY_EXERCISE_IDS: ReadonlySet<string> = new Set(
  [...CURRENT_EXERCISE_IDS].filter(
    (id) => !LEG_OPTION_IDS.includes(id) && !AB_OPTION_IDS.includes(id),
  ),
);
