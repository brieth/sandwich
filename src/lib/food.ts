import type { FoodEntry, FoodItem, FoodTargets } from '../types';

/**
 * A food day ends at 4am, not midnight. Most eating happens late, and a meal
 * at 1am belongs to the day it finishes, not the next one.
 */
const DAY_START_HOUR = 4;

/** The food day a moment falls in, YYYY-MM-DD in local time. */
export function foodDay(at: Date = new Date()): string {
  const d = new Date(at.getTime() - DAY_START_HOUR * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A food day moved by whole days. */
export function shiftDay(day: string, by: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const x = new Date(y, m - 1, d + by, 12);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}

/*
 * Starting targets for gaining weight at about 170 lb (77 kg): protein about
 * 2 g per kg, carbs about 4.5 g per kg, inside the 3 to 5 g per kg range for
 * daily training, and fat for the rest. They come to 2,805 kcal, about 400
 * above the 2,390 a day logged in the summer, when weight was falling, and
 * about 200 above the 2,585 estimated then to hold 175 lb steady.
 */
export const DEFAULT_TARGETS: FoodTargets = { protein: 160, carbs: 350, fat: 85 };

/** Calories from the gram targets: 4 per gram of protein and carbs, 9 per gram of fat. */
export const targetKcal = (t: FoodTargets): number => 4 * t.protein + 4 * t.carbs + 9 * t.fat;

/** Foods available from the start, from labels already seen. */
export const SEED_FOODS: FoodItem[] = [
  {
    id: 'bens-roasted-chicken-rice',
    name: "Ben's Original Roasted Chicken Rice",
    serving: '1 pouch',
    kcal: 390,
    protein: 8,
    carbs: 77,
    fat: 6,
  },
];

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Sum of what was eaten, each entry times its servings. */
export function totals(entries: FoodEntry[]): Macros {
  return entries.reduce(
    (a, e) => ({
      kcal: a.kcal + e.kcal * e.servings,
      protein: a.protein + e.protein * e.servings,
      carbs: a.carbs + e.carbs * e.servings,
      fat: a.fat + e.fat * e.servings,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}
