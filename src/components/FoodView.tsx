import { useState } from 'react';
import { useStore } from '../store';
import type { FoodItem, FoodTargets } from '../types';
import { DEFAULT_TARGETS, foodDay, shiftDay, targetKcal, totals } from '../lib/food';
import { useBackToClose } from '../lib/useBackToClose';
import { useToday } from '../lib/useToday';
import { CloseButton } from './CloseButton';
import { NumField } from './NumField';

const fmt = (n: number) => Math.round(n).toLocaleString();

/** "Dec 13", read in local time like every other date in the app. */
function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/**
 * Logging food against daily targets for gaining weight. A day runs to 4am
 * (see foodDay), so late eating counts toward the day it belongs to.
 */
export function FoodView() {
  const { data, logFood, updateFoodEntry, deleteFoodEntry, deleteFood, setFoodTargets } = useStore();
  // Re-renders at the day change, so "today" moves on without a reload.
  useToday();
  const today = foodDay();
  const [day, setDay] = useState(today);
  const [pick, setPick] = useState('');
  const [servings, setServings] = useState(1);
  const [editing, setEditing] = useState<FoodItem | 'new' | null>(null);
  useBackToClose(editing !== null, () => setEditing(null));

  const foods = [...(data.foods ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const log = data.foodLog ?? [];
  const entries = log.filter((e) => e.day === day);
  const t = data.foodTargets ?? DEFAULT_TARGETS;
  const eaten = totals(entries);

  // The 7 days ending on the shown day, counting only days with food logged,
  // so a day you didn't log doesn't read as a day you didn't eat.
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(day, -i));
  const weekDays = week.filter((d) => log.some((e) => e.day === d));
  const weekAvg = weekDays.length
    ? weekDays.reduce((a, d) => a + totals(log.filter((e) => e.day === d)).kcal, 0) / weekDays.length
    : 0;

  const rows: { label: string; got: number; want: number; unit: string }[] = [
    { label: 'Calories', got: eaten.kcal, want: targetKcal(t), unit: 'kcal' },
    { label: 'Protein', got: eaten.protein, want: t.protein, unit: 'g' },
    { label: 'Carbs', got: eaten.carbs, want: t.carbs, unit: 'g' },
    { label: 'Fat', got: eaten.fat, want: t.fat, unit: 'g' },
  ];

  const setTarget = (k: keyof FoodTargets, v: number) => setFoodTargets({ ...t, [k]: v });

  return (
    <div className="view">
      <h1>Food</h1>

      <div className="weekly">
        <div className="week-nav">
          <button className="week-arrow" onClick={() => setDay((d) => shiftDay(d, -1))} aria-label="Previous day">
            ‹
          </button>
          <div className="week-range">
            <span className="week-dates">{dayLabel(day)}</span>
            {day === today && <span className="week-tag">Today</span>}
          </div>
          <button
            className="week-arrow"
            onClick={() => setDay((d) => shiftDay(d, 1))}
            disabled={day >= today}
            aria-label="Next day"
          >
            ›
          </button>
        </div>
        <div className="food-totals">
          {rows.map((r) => (
            <div key={r.label} className="food-row">
              <span className="muscle-name">{r.label}</span>
              <div className="muscle-bar-track">
                <div
                  className="muscle-bar-fill"
                  style={{ width: `${Math.min(100, r.want ? (r.got / r.want) * 100 : 0)}%`, borderRadius: '5px' }}
                />
              </div>
              <span className="food-amount">
                {fmt(r.got)} of {fmt(r.want)} {r.unit}
              </span>
            </div>
          ))}
        </div>
        <p className="muted small weekly-note">
          {weekDays.length
            ? `Average calories over the ${weekDays.length} logged ${weekDays.length === 1 ? 'day' : 'days'} in the last 7: ${fmt(weekAvg)} kcal.`
            : 'No food logged in the last 7 days.'}
        </p>
      </div>

      <h2 className="section">Eaten</h2>
      {entries.length === 0 && <p className="muted small">Nothing logged for this day.</p>}
      <div className="gym-manage">
        {entries.map((e) => (
          <div key={e.id} className="station-row">
            <div className="station-info">
              <span className="station-name">{e.name}</span>
              <span className="muted small">
                {fmt(e.kcal * e.servings)} kcal, protein {fmt(e.protein * e.servings)} g, carbs{' '}
                {fmt(e.carbs * e.servings)} g, fat {fmt(e.fat * e.servings)} g
              </span>
            </div>
            <div className="gym-row-actions food-servings">
              <NumField inputMode="decimal" value={e.servings} onValue={(n) => n > 0 && updateFoodEntry(e.id, { servings: n })} />
              <span className="muted small">× {e.serving}</span>
              <button className="set-remove" onClick={() => deleteFoodEntry(e.id)} aria-label={`Remove ${e.name}`}>
                ×
              </button>
            </div>
          </div>
        ))}
        {foods.length > 0 && (
          <div className="food-add">
            <select className="select" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Choose a food…</option>
              {foods.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.serving})
                </option>
              ))}
            </select>
            <div className="food-add-row">
              <span className="set-edit-label">Servings</span>
              <NumField inputMode="decimal" value={servings} onValue={setServings} />
              <button
                className="btn primary"
                disabled={!pick || !(servings > 0)}
                onClick={() => {
                  logFood(pick, servings, day);
                  setPick('');
                  setServings(1);
                }}
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      <h2 className="section">Foods</h2>
      <div className="gym-manage">
        {foods.map((f) => (
          <div key={f.id} className="station-row">
            <div className="station-info">
              <span className="station-name">{f.name}</span>
              <span className="muted small">
                Per {f.serving}: {fmt(f.kcal)} kcal, protein {fmt(f.protein)} g, carbs {fmt(f.carbs)} g, fat{' '}
                {fmt(f.fat)} g
              </span>
            </div>
            <div className="gym-row-actions">
              <button className="btn ghost small" onClick={() => setEditing(f)}>
                Edit
              </button>
              <button
                className="btn ghost small danger"
                onClick={() => {
                  if (confirm(`Delete "${f.name}"? Days it was logged on keep it.`)) deleteFood(f.id);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        <button className="btn ghost block" onClick={() => setEditing('new')}>
          + Add food
        </button>
      </div>

      <h2 className="section">Daily targets</h2>
      <div className="food-targets">
        {(['protein', 'carbs', 'fat'] as const).map((k) => (
          <label key={k} className="station-field">
            <span className="set-edit-label">{k === 'protein' ? 'Protein, g' : k === 'carbs' ? 'Carbs, g' : 'Fat, g'}</span>
            <NumField value={t[k]} onValue={(n) => setTarget(k, n)} />
          </label>
        ))}
      </div>
      <p className="muted small">
        Calories follow from the grams: 4 kcal per gram of protein and carbs, 9 per gram of fat. These targets come to{' '}
        {fmt(targetKcal(t))} kcal a day.
      </p>

      {editing && <FoodForm food={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Add or edit a food, with its numbers as the label gives them per serving. */
function FoodForm({ food, onClose }: { food: FoodItem | null; onClose: () => void }) {
  const { saveFood } = useStore();
  const [name, setName] = useState(food?.name ?? '');
  const [serving, setServing] = useState(food?.serving ?? '');
  const [kcal, setKcal] = useState(food?.kcal ?? 0);
  const [protein, setProtein] = useState(food?.protein ?? 0);
  const [carbs, setCarbs] = useState(food?.carbs ?? 0);
  const [fat, setFat] = useState(food?.fat ?? 0);
  const ok = name.trim() && serving.trim();

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal station-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-title">{food ? 'Edit food' : 'Add food'}</span>
          <CloseButton onClick={onClose} label="Close" />
        </div>
        <label className="station-field">
          <span className="set-edit-label">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="station-field">
          <span className="set-edit-label">Serving, as on the label</span>
          <input value={serving} placeholder="1 cup" onChange={(e) => setServing(e.target.value)} />
        </label>
        <div className="food-macros">
          <label className="station-field">
            <span className="set-edit-label">Calories</span>
            <NumField value={kcal} onValue={setKcal} />
          </label>
          <label className="station-field">
            <span className="set-edit-label">Protein, g</span>
            <NumField inputMode="decimal" value={protein} onValue={setProtein} />
          </label>
          <label className="station-field">
            <span className="set-edit-label">Carbs, g</span>
            <NumField inputMode="decimal" value={carbs} onValue={setCarbs} />
          </label>
          <label className="station-field">
            <span className="set-edit-label">Fat, g</span>
            <NumField inputMode="decimal" value={fat} onValue={setFat} />
          </label>
        </div>
        <button
          className="btn primary block"
          disabled={!ok}
          onClick={() => {
            saveFood({ id: food?.id, name: name.trim(), serving: serving.trim(), kcal, protein, carbs, fat });
            onClose();
          }}
        >
          {food ? 'Save changes' : 'Add food'}
        </button>
      </div>
    </div>
  );
}
