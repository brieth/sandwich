import { useState } from 'react';
import { useStore, todayISODate } from '../store';
import { calibrationAt, fitCalibration, fitError, latestCalibration, snapFit } from '../lib/stations';
import { useBackToClose } from '../lib/useBackToClose';
import type { Calibration, Station, WeightUnit } from '../types';
import { CloseButton } from './CloseButton';

/** "Jun 4, 2026", or "Undated" for a calibration carried over from before dates. */
function calDate(date: string): string {
  if (!date) return 'Undated';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Force is always pounds; the stack is only annotated when it isn't.
 *
 * Slopes are rounded for display because a clean ratio need not be a clean
 * decimal: 3:1 is stored exactly as a third and would otherwise print every
 * digit of it.
 */
function equation(cal: { slope: number; offset: number }, unit: WeightUnit): string {
  const stack = unit === 'lb' ? 'stack' : `stack(${unit})`;
  const sign = cal.offset >= 0 ? ' + ' : ' − ';
  const slope = Number(cal.slope.toFixed(3));
  return `force = ${slope} × ${stack}${sign}${Math.abs(cal.offset)} lb`;
}

/**
 * Inline station picker: the current station reads as plain text with a dotted
 * underline, with a transparent native select laid over it (same treatment as
 * the editable date in workout history). Renders nothing when no stations
 * exist, since there'd be nothing to choose.
 */
export function StationPicker({
  stations,
  value,
  onChange,
}: {
  stations: Station[];
  value?: string;
  onChange: (id: string | undefined) => void;
}) {
  if (stations.length === 0) return null;
  const current = stations.find((s) => s.id === value);
  // A native option is plain text, so it can't carry the unit chip and spells
  // the unit out instead. This is also what tells the two barbells apart.
  const optionLabel = (s: Station) => `${s.name} (${s.unit})`;
  return (
    <span className={current ? 'station-pick' : 'station-pick none'}>
      <span className="station-pick-name">{current?.name ?? 'No station'}</span>
      {current && <span className="unit-chip">{current.unit}</span>}
      <select
        className="station-pick-native"
        value={value ?? ''}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChange(e.target.value || undefined)}
      >
        <option value="">No station</option>
        {stations.map((s) => (
          <option key={s.id} value={s.id}>
            {optionLabel(s)}
          </option>
        ))}
      </select>
    </span>
  );
}

type Sample = { stack: string; force: string };
const BLANK: Sample[] = [
  { stack: '', force: '' },
  { stack: '', force: '' },
  { stack: '', force: '' },
];

/**
 * Managing calibrated machines.
 *
 * A stack number is not pounds of resistance: pulley ratio scales it, the
 * carriage adds a constant, and the plates may be marked in kilos. Calibrating
 * one means measuring `force = slope * stack + offset` with a hanging scale,
 * after which every weight logged there converts to real force and history
 * stays comparable across machines.
 */
export function Stations() {
  const { data, deleteStation } = useStore();
  const [editing, setEditing] = useState<Station | 'new' | null>(null);
  useBackToClose(editing !== null, () => setEditing(null));

  /** What the muted second line under a station's name says. */
  const summary = (s: Station): string => {
    const latest = latestCalibration(s);
    const fit = latest
      ? equation(latest, s.unit)
      : s.unit === 'kg'
        ? 'Uncalibrated, converted as kilos'
        : 'Uncalibrated';
    return s.forBarbell ? `For barbell exercises. ${fit}` : fit;
  };

  // Re-read the station being edited from the store so calibration edits show
  // up immediately instead of against the snapshot the modal opened with.
  const active =
    editing && editing !== 'new' ? data.stations.find((s) => s.id === editing.id) ?? null : null;

  const stations = [...data.stations].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <h2 className="section">Stations</h2>
      <p className="muted small backup-note">
        The same number on two different cable stacks is not the same resistance. Calibrating a
        station converts every weight logged there into real force, so history stays comparable
        across machines. Exercises with no station are treated as already converted, so you only
        need to calibrate machines you want to compare. A station set for barbell exercises, such
        as a Smith machine, is offered on the bench presses in place of the cable ones.
      </p>

      {/* The built-in barbells aren't listed: nothing about them is editable,
          and they show up where they're used, in the picker. */}
      <div className="gym-manage">
        {stations.map((s) => (
          <div key={s.id} className="station-row">
            <div className="station-info">
              <span className="station-name">
                {s.name}
                <span className="unit-chip">{s.unit}</span>
              </span>
              <span className="muted small">{summary(s)}</span>
            </div>
            <div className="gym-row-actions">
              <button className="btn ghost small" onClick={() => setEditing(s)}>
                Edit
              </button>
              <button
                className="btn ghost small danger"
                onClick={() => {
                  if (confirm(`Delete "${s.name}"? Sets logged there revert to unconverted.`))
                    deleteStation(s.id);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        <button className="btn ghost block" onClick={() => setEditing('new')}>
          + Add station
        </button>
      </div>

      {editing && (
        <StationForm
          station={active}
          onClose={() => setEditing(null)}
          onCreated={(s) => setEditing(s)}
        />
      )}
    </>
  );
}

/**
 * Station editor: identity (name, stack units) plus the log of calibrations.
 *
 * Creating a station only needs a name and a unit. Measuring is a separate step
 * because it needs a scale in hand, and because it happens again every time the
 * machine is serviced or starts feeling different.
 */
function StationForm({
  station,
  onClose,
  onCreated,
}: {
  station: Station | null;
  onClose: () => void;
  onCreated: (s: Station) => void;
}) {
  const { addStation, updateStation, saveCalibration, deleteCalibration } = useStore();
  const [name, setName] = useState(station?.name ?? '');
  const [unit, setUnit] = useState<WeightUnit>(station?.unit ?? 'lb');
  const [forBarbell, setForBarbell] = useState(station?.forBarbell ?? false);
  const [measuring, setMeasuring] = useState<Calibration | 'new' | null>(null);
  useBackToClose(measuring !== null, () => setMeasuring(null));

  // Newest first for reading; the math sorts on its own.
  const calibrations = [...(station?.calibrations ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  function commit() {
    if (!name.trim()) return;
    // Stored only when set, so cable stations keep their original shape.
    const use = forBarbell ? { forBarbell: true } : { forBarbell: undefined };
    if (station) updateStation(station.id, { name: name.trim(), unit, ...use });
    else onCreated(addStation({ name: name.trim(), unit, ...use }));
  }

  if (measuring && station) {
    return (
      <CalibrationForm
        station={station}
        calibration={measuring === 'new' ? null : measuring}
        onBack={() => setMeasuring(null)}
        onSave={(cal) => {
          saveCalibration(station.id, cal);
          setMeasuring(null);
        }}
      />
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal station-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-title">{station ? 'Edit station' : 'Add station'}</span>
          <CloseButton onClick={onClose} label="Close" />
        </div>

        <label className="station-field">
          <span className="set-edit-label">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="station-field">
          <span className="set-edit-label">Unit</span>
          <div className="metric-toggle unit-toggle">
            {(['lb', 'kg'] as WeightUnit[]).map((u) => (
              <button key={u} className={u === unit ? 'active' : ''} onClick={() => setUnit(u)}>
                {u}
              </button>
            ))}
          </div>
        </div>

        <div className="station-field">
          <span className="set-edit-label">Used for</span>
          <div className="metric-toggle unit-toggle">
            <button className={forBarbell ? '' : 'active'} onClick={() => setForBarbell(false)}>
              Cable
            </button>
            <button className={forBarbell ? 'active' : ''} onClick={() => setForBarbell(true)}>
              Barbell
            </button>
          </div>
        </div>

        {station && (
          <div className="station-section">
            <h3 className="station-guide-title">Calibrations</h3>
            <p className="muted small">
              A fit describes the machine on the day you measured it. Add a new one when it changes,
              and past sessions keep using the calibration in effect at the time.
            </p>
            {calibrations.length === 0 && (
              <p className="muted small">
                {unit === 'kg'
                  ? 'Not measured, so the stack number is read as kilos.'
                  : 'Not measured, so the stack number is taken at face value.'}
              </p>
            )}
            {calibrations.map((c) => (
              <div key={c.id} className="cal-row">
                <div className="station-info">
                  <span className="station-name">{calDate(c.date)}</span>
                  <span className="muted small">{equation(c, unit)}</span>
                </div>
                <div className="gym-row-actions">
                  <button className="btn ghost small" onClick={() => setMeasuring(c)}>
                    Edit
                  </button>
                  <button
                    className="btn ghost small danger"
                    onClick={() => {
                      if (confirm(`Delete the ${calDate(c.date)} calibration?`))
                        deleteCalibration(station.id, c.id);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
            <button className="btn ghost block" onClick={() => setMeasuring('new')}>
              + Add calibration
            </button>
          </div>
        )}

        <button
          className="btn primary block"
          disabled={!name.trim()}
          onClick={() => {
            commit();
            if (station) onClose();
          }}
        >
          {station ? 'Save changes' : 'Add station'}
        </button>
      </div>
    </div>
  );
}

function CalibrationForm({
  station,
  calibration,
  onBack,
  onSave,
}: {
  station: Station;
  calibration: Calibration | null;
  onBack: () => void;
  onSave: (cal: Omit<Calibration, 'id'> & { id?: string }) => void;
}) {
  const [date, setDate] = useState(calibration?.date || todayISODate());
  const [samples, setSamples] = useState<Sample[]>(
    calibration?.samples?.length
      ? calibration.samples.map((s) => ({ stack: String(s.stack), force: String(s.force) }))
      : BLANK,
  );

  const parsed = samples
    .map((s) => ({ stack: Number(s.stack), force: Number(s.force) }))
    .filter((s) => s.stack > 0 && s.force > 0);
  const raw = fitCalibration(parsed);
  const err = raw ? fitError(parsed, raw) : 0;
  const lo = parsed.length ? Math.min(...parsed.map((s) => s.stack)) : 0;
  const hi = parsed.length ? Math.max(...parsed.map((s) => s.stack)) : 0;
  // Slopes near a clean pulley ratio are rounded to it automatically; the
  // decimals belong to the scale reading, not the machine.
  const fit = snapFit(parsed);

  // What this measurement replaces, so an unexpected shift is visible.
  const previous = calibrationAt(
    { ...station, calibrations: station.calibrations.filter((c) => c.id !== calibration?.id) },
    date,
  );
  const drift =
    fit && previous && previous.slope !== 0
      ? ((fit.slope - previous.slope) / previous.slope) * 100
      : null;

  return (
    <div className="modal-overlay" onClick={onBack}>
      <div className="modal station-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-title">{calibration ? 'Edit calibration' : 'New calibration'}</span>
          <button className="btn ghost small" onClick={onBack}>
            Back
          </button>
        </div>

        <label className="station-field">
          <span className="set-edit-label">Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>

        <div className="station-section">
          <h3 className="station-guide-title">How to measure</h3>
          <ol className="station-guide">
            <li>Zero the scale before hanging it on anything. Zeroing it under load subtracts that
              load from every reading.</li>
            <li>Clip it to the bare end of the cable with a rated carabiner, not an open hook. An
              attachment below it is optional and doesn&apos;t change the reading.</li>
            <li>Set the stack to a low number, pull steadily until the plates just lift, and read the
              locked value. Don&apos;t jerk it.</li>
            <li>Repeat at two more settings, spread out. Three points reveal whether the machine is
              linear; two only assume it.</li>
          </ol>
        </div>

        <div className="station-samples">
          <div className="station-sample head">
            <span>Stack ({station.unit})</span>
            <span>Measured lb</span>
            <span />
          </div>
          {samples.map((s, i) => (
            <div key={i} className="station-sample">
              <input
                type="number"
                inputMode="decimal"
                value={s.stack}
                placeholder="—"
                onChange={(e) =>
                  setSamples((v) => v.map((x, j) => (j === i ? { ...x, stack: e.target.value } : x)))
                }
              />
              <input
                type="number"
                inputMode="decimal"
                value={s.force}
                placeholder="—"
                onChange={(e) =>
                  setSamples((v) => v.map((x, j) => (j === i ? { ...x, force: e.target.value } : x)))
                }
              />
              <button
                className="set-remove"
                aria-label="Remove measurement"
                disabled={samples.length <= 2}
                onClick={() => setSamples((v) => v.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        {/* More points both widen the range the fit is verified across and
            average out the wiggle in any one reading. */}
        <button
          className="btn ghost small addset"
          onClick={() => setSamples((v) => [...v, { stack: '', force: '' }])}
        >
          + Add measurement
        </button>

        {fit ? (
          <div className="station-fit">
            <p className="station-fit-eq">{equation(fit, station.unit)}</p>
            <p className="muted small">
              {parsed.length < 3
                ? 'Two points always fit a line exactly, so this assumes the machine is linear instead of checking. Add a third measurement.'
                : err < 3
                  ? `Linear across ${lo} to ${hi}. Measure near your working weight so the line isn't stretched far past your samples.`
                  : `Points deviate up to ${err.toFixed(1)}% from the line, which is more curve than expected. Re-check your readings.`}
            </p>
            {drift != null && Math.abs(drift) >= 1 && (
              <p className="muted small">
                {Math.abs(drift).toFixed(1)}% {drift > 0 ? 'heavier' : 'lighter'} than the{' '}
                {calDate(previous!.date)} calibration. Sessions before this date keep using that one.
              </p>
            )}
            {fit.snapped && (
              <p className="muted small">
                Rounded to {fit.label}, with the offset to the nearest 5 lb. Anything finer is scale
                wobble rather than machine. Your readings are kept as recorded.
              </p>
            )}
          </div>
        ) : (
          <p className="muted small">Enter at least two measurements to compute the calibration.</p>
        )}

        <button
          className="btn primary block"
          disabled={!fit}
          onClick={() =>
            fit &&
            onSave({
              id: calibration?.id,
              date,
              slope: fit.slope,
              offset: fit.offset,
              snapped: fit.snapped,
              samples: parsed,
            })
          }
        >
          {calibration ? 'Save calibration' : 'Add calibration'}
        </button>
      </div>
    </div>
  );
}
