import { useState, type FormEvent } from 'react';
import { Flag } from 'lucide-react';
import {
  getIsoWeekKey,
  getTodayIsoDate,
  type DatePrecision,
} from '@life-tracker/contracts';
import type { DecryptedLifeMilestone } from '../context/DataContext';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { ModalDialog } from './ModalDialog';
import {
  adaptDateForPrecision,
  isValidPartialDate,
  PartialDateInput,
} from './PartialDateInput';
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
  const initialPrecision: DatePrecision = initial?.datePrecision ?? 'EXACT';
  const today = getTodayIsoDate();
  const [title, setTitle] = useState(initial?.payload.title ?? '');
  const [description, setDescription] = useState(initial?.payload.description ?? '');
  const [datePrecision, setDatePrecision] = useState<DatePrecision>(initialPrecision);
  const [exactDate, setExactDate] = useState(
    adaptDateForPrecision(
      initial?.payload.exactDate ?? defaultDate ?? today,
      initialPrecision,
      today,
    ),
  );
  const [periodKey, setPeriodKey] = useState(initial?.periodKey ?? defaultPeriodKey ?? '');
  const [category, setCategory] = useState(initial?.payload.category ?? 'Personal');
  const [importance, setImportance] = useState(initial?.payload.importance ?? 3);
  const [color, setColor] = useState(initial?.payload.color ?? COLOR_PALETTE[3]!.hex);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handlePrecisionChange(next: DatePrecision) {
    setDatePrecision(next);
    setExactDate((prev) => adaptDateForPrecision(prev, next, defaultDate ?? today));
  }

  function handleDateChange(nextValue: string) {
    setExactDate(nextValue);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextValue.trim()) && isValidPartialDate(nextValue)) {
      try {
        setPeriodKey(getIsoWeekKey(nextValue.trim()));
      } catch {
        // Ignore transient invalid calendar dates while typing
      }
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const cleanDate = exactDate.trim();
    let derivedPeriod = periodKey.trim();
    let occurredYear = Number(today.slice(0, 4));

    if (cleanDate.length > 0 && !isValidPartialDate(cleanDate)) {
      setError('Pick a valid date (check month/day values).');
      return;
    }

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
      setError('Select a date for this milestone.');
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

  return (
    <ModalDialog
      title={initial ? 'Edit Milestone' : 'Pin Life Milestone'}
      subtitle="Mark a turning point, memory, or achievement on your grid."
      icon={<Flag className="h-4 w-4 text-amber-300" />}
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor="ms-title" className="text-xs font-medium text-zinc-300">
            Milestone title
          </label>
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
            <label htmlFor="ms-date" className="text-xs font-medium text-zinc-300">
              {datePrecision === 'MONTH'
                ? 'Month'
                : datePrecision === 'YEAR'
                  ? 'Year'
                  : datePrecision === 'DECADE'
                    ? 'Decade'
                    : 'Date'}
            </label>
            <PartialDateInput
              id="ms-date"
              value={exactDate}
              precision={datePrecision}
              onChange={handleDateChange}
              required={datePrecision !== 'UNKNOWN'}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="ms-precision" className="text-xs font-medium text-zinc-300">
              Precision
            </label>
            <select
              id="ms-precision"
              value={datePrecision}
              onChange={(e) => handlePrecisionChange(e.target.value as DatePrecision)}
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
            <label htmlFor="ms-category" className="text-xs font-medium text-zinc-300">
              Category
            </label>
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
            <label htmlFor="ms-importance" className="text-xs font-medium text-zinc-300">
              Importance (1–5)
            </label>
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
          <span className="text-xs font-medium text-zinc-300">Marker color</span>
          <div className="flex flex-wrap gap-2">
            {COLOR_PALETTE.map((option) => (
              <button
                key={option.hex}
                type="button"
                aria-label={option.label}
                title={option.label}
                onClick={() => setColor(option.hex)}
                className={`h-7 w-7 rounded-full ${option.swatchClass} transition ${
                  color.toLowerCase() === option.hex
                    ? 'ring-2 ring-zinc-100 ring-offset-2 ring-offset-[#12151a]'
                    : 'opacity-65 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="ms-details" className="text-xs font-medium text-zinc-300">
            Details (encrypted)
          </label>
          <textarea
            id="ms-details"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why did this moment matter?"
            className="input-base"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] pt-4">
          {initial && onDelete ? (
            <ConfirmDeleteButton
              disabled={busy}
              onConfirm={async () => {
                setBusy(true);
                try {
                  await onDelete(initial);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to delete milestone');
                  setBusy(false);
                }
              }}
            />
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? 'Encrypting…' : initial ? 'Update milestone' : 'Save milestone'}
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
