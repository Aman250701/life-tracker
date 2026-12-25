const COMMON_CURRENCIES = [
  { code: 'INR', label: 'INR · Rupee (₹)' },
  { code: 'USD', label: 'USD · Dollar ($)' },
  { code: 'EUR', label: 'EUR · Euro (€)' },
  { code: 'GBP', label: 'GBP · Pound (£)' },
  { code: 'SGD', label: 'SGD · SG Dollar' },
  { code: 'AED', label: 'AED · Dirham' },
  { code: 'AUD', label: 'AUD · AU Dollar' },
  { code: 'CAD', label: 'CAD · CA Dollar' },
  { code: 'JPY', label: 'JPY · Yen (¥)' },
  { code: 'CHF', label: 'CHF · Franc' },
  { code: 'CNY', label: 'CNY · Yuan' },
  { code: 'NZD', label: 'NZD · NZ Dollar' },
  { code: 'HKD', label: 'HKD · HK Dollar' },
  { code: 'SEK', label: 'SEK · Krona' },
  { code: 'NOK', label: 'NOK · Krone' },
  { code: 'ZAR', label: 'ZAR · Rand' },
  { code: 'BRL', label: 'BRL · Real' },
  { code: 'MXN', label: 'MXN · Peso' },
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
      className="input-base"
    >
      {!hasCurrent && /^[A-Z]{3}$/.test(normalized) && (
        <option value={normalized}>{normalized} · Custom</option>
      )}
      {COMMON_CURRENCIES.map((c) => (
        <option key={c.code} value={c.code}>
          {c.label}
        </option>
      ))}
    </select>
  );
}
