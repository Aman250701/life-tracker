import {
  getTodayIsoDate,
  parseIsoDate,
  type DatePrecision,
} from '@life-tracker/contracts';

const DECADE_OPTIONS = Array.from({ length: 14 }, (_, i) => 1900 + i * 10);

/**
 * Validates YYYY, YYYY-MM, or YYYY-MM-DD against real calendar boundaries
 * (rejects dates like 2024-13-01 or 2024-02-30).
 */
export function isValidPartialDate(raw: string): boolean {
  const value = raw.trim();
  if (/^\d{4}$/.test(value)) {
    const year = Number(value);
    return year >= 1900 && year <= 2200;
  }
  if (/^\d{4}-\d{2}$/.test(value)) {
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    return year >= 1900 && year <= 2200 && month >= 1 && month <= 12;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    try {
      parseIsoDate(value);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Converts a date value cleanly when switching precision modes so the user
 * never loses the year/month they already picked.
 */
export function adaptDateForPrecision(
  value: string,
  precision: DatePrecision,
  fallback?: string,
): string {
  const clean = value.trim() || fallback?.trim() || getTodayIsoDate();
  const yearMatch = /^(\d{4})/.exec(clean);
  const year = yearMatch ? yearMatch[1]! : getTodayIsoDate().slice(0, 4);
  const monthMatch = /^\d{4}-(\d{2})/.exec(clean);
  const month = monthMatch ? monthMatch[1]! : '01';
  const dayMatch = /^\d{4}-\d{2}-(\d{2})/.exec(clean);
  const day = dayMatch ? dayMatch[1]! : '01';

  if (precision === 'EXACT') {
    const candidate = `${year}-${month}-${day}`;
    return isValidPartialDate(candidate) ? candidate : `${year}-${month}-01`;
  }
  if (precision === 'MONTH') return `${year}-${month}`;
  if (precision === 'YEAR') return year;
  if (precision === 'DECADE') {
    const d = Math.floor(Number(year) / 10) * 10;
    return String(Math.min(2030, Math.max(1900, d)));
  }
  return clean;
}

interface PartialDateInputProps {
  id?: string;
  value: string;
  precision: DatePrecision;
  onChange: (nextValue: string) => void;
  required?: boolean;
  disabled?: boolean;
  maxDate?: string;
  placeholder?: string;
  ariaLabel?: string;
}

/**
 * Precision-aware picker: native calendar for EXACT, month picker for MONTH,
 * year stepper for YEAR, decade dropdown for DECADE, and free partial text for UNKNOWN.
 */
export function PartialDateInput({
  id,
  value,
  precision,
  onChange,
  required,
  disabled,
  maxDate,
  placeholder,
  ariaLabel,
}: PartialDateInputProps) {
  if (precision === 'EXACT') {
    const safeVal = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
    return (
      <input
        id={id}
        type="date"
        aria-label={ariaLabel}
        value={safeVal}
        max={maxDate}
        required={required}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        className="input-base font-mono"
      />
    );
  }

  if (precision === 'MONTH') {
    const safeVal = /^\d{4}-\d{2}$/.test(value)
      ? value
      : /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? value.slice(0, 7)
        : '';
    const maxMonth = maxDate && maxDate.length >= 7 ? maxDate.slice(0, 7) : undefined;
    return (
      <input
        id={id}
        type="month"
        aria-label={ariaLabel}
        value={safeVal}
        max={maxMonth}
        required={required}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        className="input-base font-mono"
      />
    );
  }

  if (precision === 'YEAR') {
    const safeVal = /^\d{4}/.test(value) ? value.slice(0, 4) : '';
    const maxYear = maxDate ? Number(maxDate.slice(0, 4)) : 2200;
    return (
      <input
        id={id}
        type="number"
        aria-label={ariaLabel}
        min={1900}
        max={maxYear}
        step={1}
        value={safeVal}
        placeholder={placeholder ?? 'e.g. 2020'}
        required={required}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.slice(0, 4))}
        className="input-base font-mono"
      />
    );
  }

  if (precision === 'DECADE') {
    const yearNum = /^\d{4}/.test(value) ? Number(value.slice(0, 4)) : NaN;
    const decadeVal = Number.isFinite(yearNum)
      ? String(Math.min(2030, Math.max(1900, Math.floor(yearNum / 10) * 10)))
      : '';
    return (
      <select
        id={id}
        aria-label={ariaLabel}
        value={decadeVal}
        required={required}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="input-base font-mono"
      >
        <option value="">Select decade…</option>
        {DECADE_OPTIONS.map((d) => (
          <option key={d} value={String(d)}>
            {d}s ({d}–{d + 9})
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      id={id}
      type="text"
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder ?? 'YYYY, YYYY-MM, or YYYY-MM-DD'}
      required={required}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="input-base font-mono"
    />
  );
}
