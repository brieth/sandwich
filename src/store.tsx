import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  AppData,
  Calibration,
  Emphasis,
  Exercise,
  FoodEntry,
  FoodItem,
  FoodTargets,
  LoggedExercise,
  Routine,
  Session,
  SetEntry,
  Station,
} from './types';
import { AB_OPTION_IDS, LEG_OPTION_IDS, SEED } from './seed';
import {
  DEFAULT_FORMULA,
  isFormulaId,
  setActiveFormula,
  type OneRMFormulaId,
} from './lib/onerm';

import { BUILTIN_STATIONS, normalizeSessions, snapFit } from './lib/stations';
import { DEFAULT_TARGETS, SEED_FOODS } from './lib/food';

const STORAGE_KEY = 'lifts.data.v1';

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** Today as YYYY-MM-DD, in local time rather than UTC. */
export function todayISODate(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Stations originally carried a single undated slope/offset and assumed pounds.
 * Fold that into the calibration list as one undated record, which then applies
 * to everything logged before the next calibration is measured.
 */
function migrateStation(raw: unknown): Station {
  const s = raw as Partial<Station> & { slope?: number; offset?: number; samples?: unknown };
  const calibrations: Calibration[] = Array.isArray(s.calibrations)
    ? s.calibrations
    : typeof s.slope === 'number'
      ? [
          {
            id: uid(),
            date: '',
            slope: s.slope,
            offset: s.offset ?? 0,
            samples: s.samples as Calibration['samples'],
          },
        ]
      : [];
  return {
    id: s.id!,
    name: s.name ?? 'Station',
    unit: s.unit ?? 'lb',
    // Rounding to a clean pulley ratio is a property of how a fit is read, not
    // of when it was entered, so it applies to everything already on record.
    // Derived from the stored samples, so nothing measured is lost.
    calibrations: calibrations.map(applySnap),
  };
}

/** Re-derive a calibration's line from its samples under the current rule. */
function applySnap(cal: Calibration): Calibration {
  if (!cal.samples?.length) return cal;
  const fit = snapFit(cal.samples);
  if (!fit) return cal;
  return { ...cal, slope: fit.slope, offset: fit.offset, snapped: fit.snapped };
}

/**
 * The exercise list for a stored or imported payload. The seed's definition
 * wins for any id still in the routine, so a rename there propagates without
 * breaking history, and anything else is kept so its logged sessions still
 * resolve a name.
 */
function mergeExercises(stored: Exercise[] | undefined, logged: Set<string>): Exercise[] {
  const out: Exercise[] = [...SEED.exercises];
  for (const ex of stored ?? []) {
    if (out.some((e) => e.id === ex.id)) continue;
    // An id the seed has dropped is worth keeping only while a session still
    // points at it. One that was never logged is a leftover from a routine
    // edit, and leaving it in shows a second, empty entry in every picker
    // under a name the seed already uses.
    if (logged.has(ex.id)) out.push(ex);
  }
  return out;
}

function load(): AppData {
  const fresh: AppData = {
    exercises: SEED.exercises,
    routines: SEED.routines,
    sessions: [],
    activeSession: null,
    stations: [],
    foods: SEED_FOODS,
    foodLog: [],
    foodTargets: DEFAULT_TARGETS,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const stored = JSON.parse(raw) as Partial<AppData>;
    // Program structure (routines, and the exercise list via mergeExercises)
    // always comes from the seed; logged sessions are the user's and are kept.
    // Anything logged before stations existed carries no station, which means
    // its weights are taken as already normalized. Nothing to migrate.
    const sessions = stored.sessions ?? [];
    const logged = new Set([
      ...sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)),
      ...(stored.activeSession?.exercises ?? []).map((e) => e.exerciseId),
    ]);
    const exercises = mergeExercises(stored.exercises, logged);
    // Refresh menu slot options in an in-progress workout to the current lists,
    // keyed by menu type, and append the ab menu if the session predates it.
    let activeSession = stored.activeSession ?? null;
    if (activeSession) {
      const isAbSlot = (e: LoggedExercise) =>
        !!e.options && e.options.some((id) => AB_OPTION_IDS.includes(id));
      const exercises = activeSession.exercises.map((e) =>
        e.options ? { ...e, options: isAbSlot(e) ? AB_OPTION_IDS : LEG_OPTION_IDS } : e,
      );
      if (!exercises.some(isAbSlot)) {
        exercises.push({
          exerciseId: '',
          options: AB_OPTION_IDS,
          sets: [
            { weight: 0, reps: 0, done: false },
            { weight: 0, reps: 0, done: false },
            { weight: 0, reps: 0, done: false },
          ],
        });
      }
      activeSession = { ...activeSession, exercises };
    }
    return {
      exercises,
      routines: SEED.routines,
      sessions,
      activeSession,
      stations: (stored.stations ?? []).map(migrateStation),
      oneRMFormula: isFormulaId(stored.oneRMFormula) ? stored.oneRMFormula : DEFAULT_FORMULA,
      foods: stored.foods ?? SEED_FOODS,
      foodLog: stored.foodLog ?? [],
      foodTargets: stored.foodTargets ?? DEFAULT_TARGETS,
    };
  } catch {
    return fresh;
  }
}

interface Store {
  data: AppData;
  /**
   * The same sessions with every weight converted to real force via each
   * exercise's station calibration. All analytics read this so numbers from
   * different machines are comparable; display and editing use data.sessions.
   */
  forceSessions: Session[];
  /** The built-in barbells followed by the user's own, for pickers and lookups. */
  allStations: Station[];
  exerciseName: (id: string) => string;
  startSession: (routine: Routine, emphasis?: Emphasis) => void;
  cancelSession: () => void;
  finishSession: () => void;
  updateActive: (fn: (s: Session) => Session) => void;
  addExerciseToActive: (exerciseId: string) => void;
  deleteSession: (id: string) => void;
  updateSessionExercise: (sessionId: string, exIdx: number, exerciseId: string) => void;
  updateSessionDate: (sessionId: string, dateISO: string) => void;
  updateSessionSet: (
    sessionId: string,
    exIdx: number,
    setIdx: number,
    patch: Partial<SetEntry>,
  ) => void;
  deleteSessionSet: (sessionId: string, exIdx: number, setIdx: number) => void;
  upsertExercise: (name: string, id?: string) => Exercise;
  /** Sets which machine an exercise in the active session was performed on. */
  setActiveStation: (exIdx: number, stationId: string | undefined) => void;
  /** Same, for a finished session, so past logs can be tagged retroactively. */
  updateSessionStation: (sessionId: string, exIdx: number, stationId: string | undefined) => void;
  addStation: (station: Omit<Station, 'id' | 'calibrations'>) => Station;
  updateStation: (id: string, patch: Partial<Omit<Station, 'id'>>) => void;
  deleteStation: (id: string) => void;
  /** Records a new measurement session, or edits one already recorded. */
  saveCalibration: (stationId: string, cal: Omit<Calibration, 'id'> & { id?: string }) => void;
  deleteCalibration: (stationId: string, calibrationId: string) => void;
  setOneRMFormula: (id: OneRMFormulaId) => void;
  /** Adds a food, or edits one with the same id. */
  saveFood: (food: Omit<FoodItem, 'id'> & { id?: string }) => void;
  deleteFood: (id: string) => void;
  /** Logs servings of a saved food on a food day, copying its numbers. */
  logFood: (foodId: string, servings: number, day: string) => void;
  updateFoodEntry: (id: string, patch: Partial<Pick<FoodEntry, 'servings'>>) => void;
  deleteFoodEntry: (id: string) => void;
  setFoodTargets: (t: FoodTargets) => void;
  resetAll: () => void;
  exportData: () => string;
  importData: (json: string) => boolean;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(load);

  /*
   * Every strength figure in the app is derived through onerm.ts, which keeps
   * the chosen formula in module state rather than taking it as an argument.
   * Publishing it here, in the render body, means the first paint after a change
   * already uses it; an effect would leave one frame rendered with the old one.
   * Writing the same value repeatedly is harmless.
   */
  setActiveFormula(data.oneRMFormula ?? DEFAULT_FORMULA);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  // Ask the browser to keep this data and not auto-evict it under storage pressure.
  useEffect(() => {
    if (navigator.storage?.persist) {
      navigator.storage.persisted().then((already) => {
        if (!already) navigator.storage.persist().catch(() => {});
      });
    }
  }, []);

  // Built-ins first, then your own alphabetically, so a picker's order is
  // predictable rather than reflecting the order stations happened to be added.
  const allStations = useMemo(
    () => [
      ...BUILTIN_STATIONS,
      ...[...data.stations].sort((a, b) => a.name.localeCompare(b.name)),
    ],
    [data.stations],
  );

  // Weights converted to real force via each exercise's station calibration.
  const forceSessions = useMemo(
    () => normalizeSessions(data.sessions, allStations),
    [data.sessions, allStations],
  );

  const store = useMemo<Store>(() => {
    const exerciseName = (id: string) =>
      data.exercises.find((e) => e.id === id)?.name ?? id;

    function blankSets(count: number): SetEntry[] {
      return Array.from({ length: count }, () => ({ weight: 0, reps: 0, done: false }));
    }

    return {
      data,
      forceSessions,
      allStations,
      exerciseName,

      startSession(routine, emphasis) {
        setData((d) => {
          // Default each slot to whichever station it was last performed on, so
          // the common case (same machine every time) needs no interaction.
          const lastStation = (exerciseId: string): string | undefined => {
            for (const s of d.sessions) {
              const hit = s.exercises.find((e) => e.exerciseId === exerciseId);
              if (hit) return hit.stationId;
            }
            return undefined;
          };
          const exercises: LoggedExercise[] = routine.exercises.map((re) => ({
            // Menu slots (e.g. the leg slot) start with no selection — pick each time.
            exerciseId: re.options ? '' : re.exerciseId,
            options: re.options,
            stationId: re.options ? undefined : lastStation(re.exerciseId),
            sets: blankSets(re.targetSets),
          }));
          return {
            ...d,
            activeSession: {
              id: uid(),
              routineId: routine.id,
              name: routine.name,
              date: new Date().toISOString(),
              emphasis,
              exercises,
            },
          };
        });
      },

      cancelSession() {
        setData((d) => ({ ...d, activeSession: null }));
      },

      finishSession() {
        setData((d) => {
          if (!d.activeSession) return d;
          // keep only exercises that have at least one completed set
          const cleaned: Session = {
            ...d.activeSession,
            date: new Date().toISOString(),
            exercises: d.activeSession.exercises
              .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
              .filter((e) => e.exerciseId && e.sets.length > 0),
          };
          if (cleaned.exercises.length === 0) {
            return { ...d, activeSession: null };
          }
          return { ...d, sessions: [cleaned, ...d.sessions], activeSession: null };
        });
      },

      updateActive(fn) {
        setData((d) => (d.activeSession ? { ...d, activeSession: fn(d.activeSession) } : d));
      },

      addExerciseToActive(exerciseId) {
        setData((d) => {
          if (!d.activeSession) return d;
          const logged: LoggedExercise = {
            exerciseId,
            sets: blankSets(3),
          };
          return {
            ...d,
            activeSession: {
              ...d.activeSession,
              exercises: [...d.activeSession.exercises, logged],
            },
          };
        });
      },

      deleteSession(id) {
        setData((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }));
      },

      updateSessionExercise(sessionId, exIdx, exerciseId) {
        setData((d) => ({
          ...d,
          sessions: d.sessions.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  exercises: s.exercises.map((e, i) =>
                    i === exIdx ? { ...e, exerciseId } : e,
                  ),
                }
              : s,
          ),
        }));
      },

      updateSessionDate(sessionId, dateISO) {
        setData((d) => ({
          ...d,
          sessions: d.sessions.map((s) => (s.id === sessionId ? { ...s, date: dateISO } : s)),
        }));
      },

      updateSessionSet(sessionId, exIdx, setIdx, patch) {
        setData((d) => ({
          ...d,
          sessions: d.sessions.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  exercises: s.exercises.map((e, i) =>
                    i === exIdx
                      ? { ...e, sets: e.sets.map((st, j) => (j === setIdx ? { ...st, ...patch } : st)) }
                      : e,
                  ),
                }
              : s,
          ),
        }));
      },

      deleteSessionSet(sessionId, exIdx, setIdx) {
        setData((d) => {
          const sessions = d.sessions
            .map((s) => {
              if (s.id !== sessionId) return s;
              const exercises = s.exercises
                .map((e, i) =>
                  i === exIdx ? { ...e, sets: e.sets.filter((_, j) => j !== setIdx) } : e,
                )
                // an exercise with no sets left is removed entirely
                .filter((e) => e.sets.length > 0);
              return { ...s, exercises };
            })
            // a session with no exercises left is removed entirely
            .filter((s) => s.exercises.length > 0);
          return { ...d, sessions };
        });
      },

      upsertExercise(name, id) {
        const exId = id ?? name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        const ex: Exercise = { id: exId, name };
        setData((d) => {
          if (d.exercises.some((e) => e.id === exId)) {
            return { ...d, exercises: d.exercises.map((e) => (e.id === exId ? ex : e)) };
          }
          return { ...d, exercises: [...d.exercises, ex] };
        });
        return ex;
      },

      setActiveStation(exIdx, stationId) {
        setData((d) =>
          d.activeSession
            ? {
                ...d,
                activeSession: {
                  ...d.activeSession,
                  exercises: d.activeSession.exercises.map((e, i) =>
                    i === exIdx ? { ...e, stationId } : e,
                  ),
                },
              }
            : d,
        );
      },

      updateSessionStation(sessionId, exIdx, stationId) {
        setData((d) => ({
          ...d,
          sessions: d.sessions.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  exercises: s.exercises.map((e, i) => (i === exIdx ? { ...e, stationId } : e)),
                }
              : s,
          ),
        }));
      },

      addStation(station) {
        const s: Station = {
          ...station,
          id: uid(),
          name: station.name.trim() || 'Station',
          calibrations: [],
        };
        setData((d) => ({ ...d, stations: [...d.stations, s] }));
        return s;
      },

      updateStation(id, patch) {
        setData((d) => ({
          ...d,
          stations: d.stations.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        }));
      },

      saveCalibration(stationId, cal) {
        setData((d) => ({
          ...d,
          stations: d.stations.map((s) => {
            if (s.id !== stationId) return s;
            const exists = cal.id && s.calibrations.some((c) => c.id === cal.id);
            const calibrations = exists
              ? s.calibrations.map((c) => (c.id === cal.id ? { ...c, ...cal, id: c.id } : c))
              : [...s.calibrations, { ...cal, id: uid() }];
            return { ...s, calibrations };
          }),
        }));
      },

      deleteCalibration(stationId, calibrationId) {
        setData((d) => ({
          ...d,
          stations: d.stations.map((s) =>
            s.id === stationId
              ? { ...s, calibrations: s.calibrations.filter((c) => c.id !== calibrationId) }
              : s,
          ),
        }));
      },

      deleteStation(id) {
        setData((d) => {
          // Sets logged there fall back to being treated as already normalized.
          const strip = (s: Session) => ({
            ...s,
            exercises: s.exercises.map((e) =>
              e.stationId === id ? { ...e, stationId: undefined } : e,
            ),
          });
          return {
            ...d,
            stations: d.stations.filter((s) => s.id !== id),
            sessions: d.sessions.map(strip),
            activeSession: d.activeSession ? strip(d.activeSession) : null,
          };
        });
      },

      setOneRMFormula(id) {
        setData((d) => ({ ...d, oneRMFormula: id }));
      },

      resetAll() {
        setData({
          exercises: SEED.exercises,
          routines: SEED.routines,
          sessions: [],
          activeSession: null,
          stations: [],
          oneRMFormula: DEFAULT_FORMULA,
          foods: SEED_FOODS,
          foodLog: [],
          foodTargets: DEFAULT_TARGETS,
        });
      },

      saveFood(food) {
        setData((d) => {
          const foods = d.foods ?? [];
          if (food.id && foods.some((f) => f.id === food.id)) {
            return { ...d, foods: foods.map((f) => (f.id === food.id ? { ...f, ...food, id: f.id } : f)) };
          }
          return { ...d, foods: [...foods, { ...food, id: uid() }] };
        });
      },

      deleteFood(id) {
        setData((d) => ({ ...d, foods: (d.foods ?? []).filter((f) => f.id !== id) }));
      },

      logFood(foodId, servings, day) {
        setData((d) => {
          const f = (d.foods ?? []).find((x) => x.id === foodId);
          if (!f || !(servings > 0)) return d;
          const entry: FoodEntry = {
            id: uid(),
            day,
            foodId: f.id,
            name: f.name,
            serving: f.serving,
            kcal: f.kcal,
            protein: f.protein,
            carbs: f.carbs,
            fat: f.fat,
            servings,
          };
          return { ...d, foodLog: [...(d.foodLog ?? []), entry] };
        });
      },

      updateFoodEntry(id, patch) {
        setData((d) => ({
          ...d,
          foodLog: (d.foodLog ?? []).map((e) => (e.id === id ? { ...e, ...patch } : e)),
        }));
      },

      deleteFoodEntry(id) {
        setData((d) => ({ ...d, foodLog: (d.foodLog ?? []).filter((e) => e.id !== id) }));
      },

      setFoodTargets(t) {
        setData((d) => ({ ...d, foodTargets: t }));
      },

      exportData() {
        return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
      },

      importData(json) {
        try {
          const parsed = JSON.parse(json);
          const incoming: AppData = parsed?.data ?? parsed;
          if (!incoming || !Array.isArray(incoming.sessions) || !Array.isArray(incoming.exercises)) {
            return false;
          }
          setData({
            exercises: mergeExercises(
              incoming.exercises,
              new Set(incoming.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId))),
            ),
            routines: Array.isArray(incoming.routines) ? incoming.routines : SEED.routines,
            sessions: incoming.sessions,
            activeSession: null,
            stations: (incoming.stations ?? []).map(migrateStation),
            oneRMFormula: isFormulaId(incoming.oneRMFormula)
              ? incoming.oneRMFormula
              : DEFAULT_FORMULA,
            foods: Array.isArray(incoming.foods) ? incoming.foods : SEED_FOODS,
            foodLog: Array.isArray(incoming.foodLog) ? incoming.foodLog : [],
            foodTargets: incoming.foodTargets ?? DEFAULT_TARGETS,
          });
          return true;
        } catch {
          return false;
        }
      },
    };
  }, [data, forceSessions, allStations]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
