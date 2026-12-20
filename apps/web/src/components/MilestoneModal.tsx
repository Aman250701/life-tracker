import { useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import { getIsoWeekKey, type DatePrecision } from '@life-tracker/contracts';
import type { DecryptedLifeMilestone } from '../context/DataContext';
import { COLOR_PALETTE } from './color-palette';

interface MilestoneModalProps {
  initial?: DecryptedLifeMilestone | null;
  defaultDate?: string;
  defaultPeriodKey?: string;
  onClose: () => void;
  onSave: (input: {
    id?: string;
    expectedVersion?: number;
    periodKey: string;
    occurredYear: number;
    datePrecision: DatePrecision;
    payload: {
      title: string;
      description?: string;
      exactDate: string | null;
      category: string;
      importance: number;
      color: string;
      tags?: string[];
    };
  }) => Promise<void>;
  onDelete?: (milestone: DecryptedLifeMilestone) => Promise<void>;
}

const CATEGORIES = [
  'Personal',
  'Education',
  'Career',
  'Family',
  'Health',
  'Travel',
  'Finance',
  'Achievement',
] as const;

export function MilestoneModal({
  initial,
  defaultDate,
  defaultPeriodKey,
  onClose,
  onSave,
  onDelete,
}: MilestoneModalProps) {
  const [title, setTitle] = useState(initial?.payload.title ?? '');
  const [description, setDescription] = useState(initial?.payload.description ?? '');
  const [exactDate, setExactDate] = useState(
    initial?.payload.exactDate ?? defaultDate ?? '',
  );
  const [periodKey, setPeriodKey] = useState(
    initial?.periodKey ?? defaultPeriodKey ?? '',
  );
  const [datePrecision, setDatePrecision] = useState<DatePrecision>(
    initial?.datePrecision ?? 'EXACT',
  );
  const [category, setCategory] = useState(initial?.payload.category ?? 'Personal');
  const [importance, setImportance] = useState(initial?.payload.importance ?? 3);
  const [color, setColor] = useState(initial?.payload.color ?? COLOR_PALETTE[3]!.hex);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const cleanDate = exactDate.trim();
    let derivedPeriod = periodKey.trim();
    let occurredYear = new Date().getFullYear();

    if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      derivedPeriod = getIsoWeekKey(cleanDate);
      occurredYear = Number(cleanDate.slice(0, 4));
    } else if (/^\d{4}-\d{2}$/.test(cleanDate)) {
      derivedPeriod = cleanDate;
      occurredYear = Number(cleanDate.slice(0, 4));
    } else if (/^\d{4}$/.test(cleanDate)) {
      derivedPeriod = cleanDate;
      occurredYear = Number(cleanDate);
    } else if (/^\d{4}/.test(derivedPeriod)) {
      occurredYear = Number(derivedPeriod.slice(0, 4));
    } else {
      setError('Enter a valid date (YYYY-MM-DD, YYYY-MM, or YYYY).');
      return;
    }

    setBusy(true);
    try {
      await onSave({
        id: initial?.id,
        expectedVersion: initial?.version,
        periodKey: derivedPeriod,
        occurredYear,
        datePrecision,
        payload: {
          title: title.trim(),
          description: description.trim() || undefined,
          exactDate: cleanDate || null,
          category,
          importance,
          color,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save milestone');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!initial || !onDelete) return;
    setBusy(true);
    try {
      await onDelete(initial);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete milestone');
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="milestone-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-stone-800 bg-stone-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="milestone-modal-title" className="text-base font-semibold text-stone-100">
            {initial ? 'Edit Milestone' : 'New Life Milestone'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="ms-title" className="text-xs text-stone-300">Milestone title</label>
            <input
              id="ms-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Graduated, Moved to new city, First marathon"
              className="input-base"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="ms-date" className="text-xs text-stone-300">Date (YYYY-MM-DD / MM / YYYY)</label>
              <input
                id="ms-date"
                value={exactDate}
                onChange={(e) => {
                  setExactDate(e.target.value);
                  if (!e.target.value.trim()) return;
                  if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value.trim())) {
                    setPeriodKey(getIsoWeekKey(e.target.value.trim()));
                  }
                }}
                placeholder="2024-06-15"
                className="input-base font-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="ms-precision" className="text-xs text-stone-300">Precision</label>
              <select
                id="ms-precision"
                value={datePrecision}
                onChange={(e) => setDatePrecision(e.target.value as DatePrecision)}
                className="input-base"
              >
                <option value="EXACT">Exact day</option>
                <option value="MONTH">Month</option>
                <option value="YEAR">Year</option>
                <option value="DECADE">Decade</option>
                <option value="UNKNOWN">Approximate</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="ms-category" className="text-xs text-stone-300">Category</label>
              <select
                id="ms-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="input-base"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="ms-importance" className="text-xs text-stone-300">Importance (1–5)</label>
              <input
                id="ms-importance"
                type="number"
                min={1}
                max={5}
                value={importance}
                onChange={(e) => setImportance(Number(e.target.value))}
                className="input-base"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-stone-300">Marker color</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((option) => (
                <button
                  key={option.hex}
                  type="button"
                  title={option.label}
                  onClick={() => setColor(option.hex)}
                  className={`h-7 w-7 rounded-full ${option.swatchClass} transition ${
                    color.toLowerCase() === option.hex
                      ? 'ring-2 ring-stone-100 ring-offset-2 ring-offset-stone-900'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-stone-300">Details (encrypted)</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Why did this moment matter?"
              className="input-base"
            />
          </div>

          {error && <p className="text-xs text-rose-300">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-2">
            {initial && onDelete ? (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-300 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-stone-700 px-3.5 py-2 text-xs text-stone-300 hover:border-stone-500"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                {busy ? 'Encrypting…' : initial ? 'Update milestone' : 'Save milestone'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
