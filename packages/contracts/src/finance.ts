/**
 * Safe integer minor-unit money helpers (e.g. INR paise, USD cents).
 * Avoids IEEE-754 floating-point drift across additions and budget math.
 */
export function parseMajorToMinor(input: string): number {
  const cleaned = input.trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error(`Invalid monetary amount "${input}"`);
  }
  const negative = cleaned.startsWith('-');
  const abs = negative ? cleaned.slice(1) : cleaned;
  const [wholeStr = '0', fracStr = ''] = abs.split('.');
  const minor = Number(wholeStr) * 100 + Number(fracStr.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor)) {
    throw new Error('Monetary amount exceeds safe integer range');
  }
  return negative ? -minor : minor;
}

export function formatMinor(amountMinor: number, currency = 'INR'): string {
  const normalized = currency.trim().toUpperCase();
  const safeCurrency = /^[A-Z]{3}$/.test(normalized) ? normalized : 'INR';
  const locale = safeCurrency === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amountMinor / 100);
  } catch {
    return `${safeCurrency} ${(amountMinor / 100).toFixed(2)}`;
  }
}

export interface SummarizableTransaction {
  type: 'income' | 'expense' | 'transfer';
  amountMinor: number;
}

export function summarizeCashflow(txns: readonly SummarizableTransaction[]): {
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
  savingsRatePct: number;
} {
  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const t of txns) {
    if (t.type === 'income') incomeMinor += t.amountMinor;
    else if (t.type === 'expense') expenseMinor += t.amountMinor;
    // transfers intentionally excluded so income/expense are never double-counted
  }
  const netMinor = incomeMinor - expenseMinor;
  const savingsRatePct =
    incomeMinor > 0 ? Math.round((netMinor / incomeMinor) * 100) : 0;
  return { incomeMinor, expenseMinor, netMinor, savingsRatePct };
}
