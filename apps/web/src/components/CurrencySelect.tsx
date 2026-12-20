const COMMON_CURRENCIES = [
  { code: 'INR', label: 'INR — Indian Rupee (₹)' },
  { code: 'USD', label: 'USD — US Dollar ($)' },
  { code: 'EUR', label: 'EUR — Euro (€)' },
  { code: 'GBP', label: 'GBP — British Pound (£)' },
  { code: 'SGD', label: 'SGD — Singapore Dollar' },
  { code: 'AED', label: 'AED — UAE Dirham' },
  { code: 'AUD', label: 'AUD — Australian Dollar' },
  { code: 'CAD', label: 'CAD — Canadian Dollar' },
  { code: 'JPY', label: 'JPY — Japanese Yen (¥)' },
  { code: 'CHF', label: 'CHF — Swiss Franc' },
  { code: 'CNY', label: 'CNY — Chinese Yuan' },
  { code: 'NZD', label: 'NZD — New Zealand Dollar' },
  { code: 'HKD', label: 'HKD — Hong Kong Dollar' },
  { code: 'SEK', label: 'SEK — Swedish Krona' },
  { code: 'NOK', label: 'NOK — Norwegian Krone' },
  { code: 'ZAR', label: 'ZAR — South African Rand' },
  { code: 'BRL', label: 'BRL — Brazilian Real' },
  { code: 'MXN', label: 'MXN — Mexican Peso' },
] as const;

interface CurrencySelectProps {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  ariaLabel?: string;
}

export function CurrencySelect({
  id,
  value,
  onChange,
  ariaLabel,
}: CurrencySelectProps) {
  const normalized = value.trim().toUpperCase() || 'INR';
  const hasCurrent = COMMON_CURRENCIES.some((c) => c.code === normalized);

  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={normalized}
      onChange={(e) => onChange(e.target.value)}
      className="input-base font-mono"
    >
      {!hasCurrent && /^[A-Z]{3}$/.test(normalized) && (
        <option value={normalized}>{normalized} — Custom</option>
      )}
      {COMMON_CURRENCIES.map((c) => (
        <option key={c.code} value={c.code}>
          {c.label}
        </option>
      ))}
    </select>
  );
}
