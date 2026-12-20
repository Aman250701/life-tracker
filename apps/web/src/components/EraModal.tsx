import { useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import type { DatePrecision } from '@life-tracker/contracts';
import type { DecryptedLifeEra } from '../context/DataContext';
import { COLOR_PALETTE } from './color-palette';

interface EraModalProps {
  initial?: DecryptedLifeEra | null;
  defaultStartDate?: string;
  onClose: () => void;
  onSave: (input: {
    id?: string;
    expectedVersion?: number;
    sortOrder: number;
    datePrecision: DatePrecision;
    payload: {
      title: string;
      description?: string;
      color: string;
      startDate: string;
      endDate: string | null;
      location?: string;
      tags?: string[];
    };
  }) => Promise<void>;
  onDelete?: (era: DecryptedLifeEra) => Promise<void>;
}

export function EraModal({
  initial,
  defaultStartDate,
  onClose,
  onSave,
  onDelete,
}: EraModalProps) {
  const [title, setTitle] = useState(initial?.payload.title ?? '');
  const [description, setDescription] = useState(initial?.payload.description ?? '');
  const [color, setColor] = useState(initial?.payload.color ?? COLOR_PALETTE[0]!.hex);
  const [startDate, setStartDate] = useState(
    initial?.payload.startDate ?? defaultStartDate ?? '2020-01',
  );
  const [endDate, setEndDate] = useState(initial?.payload.endDate ?? '');
  const [datePrecision, setDatePrecision] = useState<DatePrecision>(
    initial?.datePrecision ?? 'MONTH',
  );
  const [location, setLocation] = useState(initial?.payload.location ?? '');
  const [tagsRaw, setTagsRaw] = useState(initial?.payload.tags?.join(', ') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedStart = startDate.trim();
    const trimmedEnd = endDate.trim();
    if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(trimmedStart)) {
      setError('Start date must be YYYY, YYYY-MM, or YYYY-MM-DD.');
      return;
    }
    if (trimmedEnd && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(trimmedEnd)) {
      setError('End date must be YYYY, YYYY-MM, or YYYY-MM-DD (or empty for ongoing).');
      return;
    }
    if (trimmedEnd && trimmedEnd < trimmedStart) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    setBusy(true);
    try {
      await onSave({
        id: initial?.id,
        expectedVersion: initial?.version,
        sortOrder: initial?.sortOrder ?? 0,
        datePrecision,
        payload: {
          title: title.trim(),
          description: description.trim() || undefined,
          color,
          startDate: trimmedStart,
          endDate: trimmedEnd || null,
          location: location.trim() || undefined,
          tags: tags.length > 0 ? tags : undefined,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save era');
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
      setError(err instanceof Error ? err.message : 'Failed to delete era');
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="era-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-stone-800 bg-stone-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="era-modal-title" className="text-base font-semibold text-stone-100">
            {initial ? 'Edit Life Era' : 'New Life Era'}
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
            <label htmlFor="era-title" className="text-xs text-stone-300">Era title</label>
            <input
              id="era-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Childhood, High School, College, First Job"
              className="input-base"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="era-start" className="text-xs text-stone-300">Start (YYYY / YYYY-MM / DD)</label>
              <input
                id="era-start"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                placeholder="2019-07"
                className="input-base font-mono"
                required
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="era-end" className="text-xs text-stone-300">End (blank = ongoing)</label>
              <input
                id="era-end"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                placeholder="2023-05"
                className="input-base font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="era-precision" className="text-xs text-stone-300">Date precision</label>
              <select
                id="era-precision"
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
            <div className="space-y-1">
              <label htmlFor="era-location" className="text-xs text-stone-300">Location (optional)</label>
              <input
                id="era-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City / Region"
                className="input-base"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-stone-300">Color band</label>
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
            <label className="text-xs text-stone-300">Notes (encrypted)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What defined this chapter?"
              className="input-base"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-stone-300">Tags (comma-separated)</label>
            <input
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="education, home, career"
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
                {busy ? 'Encrypting…' : initial ? 'Update era' : 'Save era'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
