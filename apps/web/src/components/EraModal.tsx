import { useState, type FormEvent } from 'react';
import { Layers } from 'lucide-react';
import { expandPartialDate, type DatePrecision } from '@life-tracker/contracts';
import type { DecryptedLifeEra } from '../context/DataContext';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { ModalDialog } from './ModalDialog';
import {
  adaptDateForPrecision,
  isValidPartialDate,
  PartialDateInput,
} from './PartialDateInput';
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
  const initialPrecision: DatePrecision = initial?.datePrecision ?? 'MONTH';
  const [title, setTitle] = useState(initial?.payload.title ?? '');
  const [description, setDescription] = useState(initial?.payload.description ?? '');
  const [color, setColor] = useState(initial?.payload.color ?? COLOR_PALETTE[0]!.hex);
  const [datePrecision, setDatePrecision] = useState<DatePrecision>(initialPrecision);
  const [startDate, setStartDate] = useState(
    adaptDateForPrecision(
      initial?.payload.startDate ?? defaultStartDate ?? '2020-01',
      initialPrecision,
    ),
  );
  const [isOngoing, setIsOngoing] = useState(initial ? initial.payload.endDate === null : false);
  const [endDate, setEndDate] = useState(
    initial?.payload.endDate
      ? adaptDateForPrecision(initial.payload.endDate, initialPrecision)
      : '',
  );
  const [location, setLocation] = useState(initial?.payload.location ?? '');
  const [tagsRaw, setTagsRaw] = useState(initial?.payload.tags?.join(', ') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handlePrecisionChange(next: DatePrecision) {
    setDatePrecision(next);
    setStartDate((prev) => adaptDateForPrecision(prev, next, defaultStartDate));
    setEndDate((prev) => (prev ? adaptDateForPrecision(prev, next) : ''));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedStart = startDate.trim();
    const trimmedEnd = isOngoing ? '' : endDate.trim();
    if (!isValidPartialDate(trimmedStart)) {
      setError('Pick a valid start date.');
      return;
    }
    if (trimmedEnd && !isValidPartialDate(trimmedEnd)) {
      setError('Pick a valid end date, or check "Ongoing".');
      return;
    }
    if (
      trimmedEnd &&
      expandPartialDate(trimmedEnd, 'end') < expandPartialDate(trimmedStart, 'start')
    ) {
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

  return (
    <ModalDialog
      title={initial ? 'Edit Life Era' : 'New Life Era'}
      subtitle="Color-coded chapter spanning any dates from birth onward."
      icon={<Layers className="h-4 w-4 text-emerald-300" />}
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor="era-title" className="text-xs font-medium text-zinc-300">
            Era title
          </label>
          <input
            id="era-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Childhood, School, College, Career"
            className="input-base"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="era-precision" className="text-xs font-medium text-zinc-300">
              Date precision
            </label>
            <select
              id="era-precision"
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
          <div className="space-y-1">
            <label htmlFor="era-location" className="text-xs font-medium text-zinc-300">
              Location (optional)
            </label>
            <input
              id="era-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City / Region"
              className="input-base"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="era-start" className="text-xs font-medium text-zinc-300">
              Start date
            </label>
            <PartialDateInput
              id="era-start"
              value={startDate}
              precision={datePrecision}
              onChange={setStartDate}
              required
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="era-end" className="text-xs font-medium text-zinc-300">
                End date
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                <input
                  type="checkbox"
                  checked={isOngoing}
                  onChange={(e) => {
                    setIsOngoing(e.target.checked);
                    if (e.target.checked) setEndDate('');
                  }}
                  className="accent-emerald-500"
                />
                Ongoing
              </label>
            </div>
            <PartialDateInput
              id="era-end"
              value={isOngoing ? '' : endDate}
              precision={datePrecision}
              onChange={setEndDate}
              disabled={isOngoing}
              placeholder="Present"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-zinc-300">Color band</span>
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
          <label htmlFor="era-notes" className="text-xs font-medium text-zinc-300">
            Notes (encrypted)
          </label>
          <textarea
            id="era-notes"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What defined this chapter?"
            className="input-base"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="era-tags" className="text-xs font-medium text-zinc-300">
            Tags (comma-separated)
          </label>
          <input
            id="era-tags"
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            placeholder="education, home, career"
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
                  setError(err instanceof Error ? err.message : 'Failed to delete era');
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
              {busy ? 'Encrypting…' : initial ? 'Update era' : 'Save era'}
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
