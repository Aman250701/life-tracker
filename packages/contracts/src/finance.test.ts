import { describe, expect, it } from 'vitest';
import { formatMinor, parseMajorToMinor, summarizeCashflow } from './finance.js';

describe('finance minor-unit math', () => {
  it('parses decimal amounts without floating-point drift', () => {
    expect(parseMajorToMinor('0.10') + parseMajorToMinor('0.20')).toBe(30);
    expect(parseMajorToMinor('1,234.5')).toBe(123450);
    expect(parseMajorToMinor('-42.09')).toBe(-4209);
    expect(() => parseMajorToMinor('12.345')).toThrow();
  });

  it('formats INR using Indian numbering conventions', () => {
    const out = formatMinor(12345678, 'INR');
    expect(out).toContain('1,23,456.78');
  });

  it('excludes transfers from income and expense totals', () => {
    const summary = summarizeCashflow([
      { type: 'income', amountMinor: 10000000 },
      { type: 'expense', amountMinor: 3500000 },
      { type: 'transfer', amountMinor: 2500000 },
    ]);
    expect(summary).toEqual({
      incomeMinor: 10000000,
      expenseMinor: 3500000,
      netMinor: 6500000,
      savingsRatePct: 65,
    });
  });
});
