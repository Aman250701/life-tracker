import { describe, expect, it } from 'vitest';
import {
  buildLifeGrid,
  computeLifeStats,
  dateRangesOverlap,
  expandPartialDate,
  getIsoWeekDateRange,
  getIsoWeekKey,
  getIsoWeeksInYear,
} from './life-grid.js';

describe('Life-in-Weeks math engine', () => {
  it('computes ISO 8601 weeks accurately across year boundaries and 53-week years', () => {
    expect(getIsoWeeksInYear(2020)).toBe(53);
    expect(getIsoWeeksInYear(2026)).toBe(53);
    expect(getIsoWeeksInYear(2025)).toBe(52);

    expect(getIsoWeekKey('2020-12-31')).toBe('2020-W53');
    expect(getIsoWeekKey('2025-12-29')).toBe('2026-W01');
    expect(getIsoWeekKey('2026-12-20')).toBe('2026-W51');

    expect(getIsoWeekDateRange('2026-W51')).toEqual({
      startDate: '2026-12-14',
      endDate: '2026-12-20',
    });
  });

  it('builds contiguous birthday_52 rows with 52 columns and leap-day handling', () => {
    const grid = buildLifeGrid('2000-02-29', 10, 'birthday_52', '2005-06-15');
    expect(grid.rows).toHaveLength(10);
    expect(grid.maxCols).toBe(52);

    // Every row has 52 cells and ends exactly the day before next row begins
    for (let r = 0; r < grid.rows.length; r++) {
      const row = grid.rows[r]!;
      expect(row.cells).toHaveLength(52);
      for (let c = 1; c < 52; c++) {
        const prev = row.cells[c - 1]!;
        const curr = row.cells[c]!;
        expect(prev.endDate < curr.startDate).toBe(true);
      }
      if (r > 0) {
        const prevEnd = grid.rows[r - 1]!.cells[51]!.endDate;
        const currStart = row.cells[0]!.startDate;
        expect(prevEnd < currStart).toBe(true);
      }
    }

    // Non-leap anniversary maps to Mar 1
    expect(grid.rows[1]!.cells[0]!.startDate).toBe('2001-03-01');
    // Leap year anniversary stays Feb 29
    expect(grid.rows[4]!.cells[0]!.startDate).toBe('2004-02-29');

    // Exactly one cell marked 'current'
    const currentCells = grid.rows.flatMap((r) => r.cells).filter((c) => c.state === 'current');
    expect(currentCells).toHaveLength(1);
  });

  it('builds iso_calendar grid with 53-week years and pre_birth flags', () => {
    const grid = buildLifeGrid('2020-06-15', 10, 'iso_calendar', '2026-12-20');
    expect(grid.maxCols).toBe(53);
    expect(grid.rows[0]!.cells).toHaveLength(53);
    expect(grid.rows[0]!.cells[0]!.state).toBe('pre_birth');
    const currentCells = grid.rows.flatMap((r) => r.cells).filter((c) => c.state === 'current');
    expect(currentCells).toHaveLength(1);
    expect(currentCells[0]!.primaryIsoWeek).toBe('2026-W51');
  });

  it('computes life stats accurately and builds 85-year grid quickly', () => {
    const stats = computeLifeStats('2001-07-25', 85, '2026-12-20');
    expect(stats.currentAgeYears).toBe(25);
    expect(stats.totalWeeks).toBe(85 * 52);
    expect(stats.weeksLived + stats.weeksRemaining).toBe(stats.totalWeeks);
    expect(stats.currentIsoWeek).toBe('2026-W51');

    const start = Date.now();
    const fullGrid = buildLifeGrid('2001-07-25', 85, 'birthday_52', '2026-12-20');
    expect(fullGrid.rows).toHaveLength(85);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('expands partial dates and detects overlaps cleanly', () => {
    expect(expandPartialDate('2020', 'start')).toBe('2020-01-01');
    expect(expandPartialDate('2020-02', 'end')).toBe('2020-02-29');
    expect(dateRangesOverlap('2019-07-01', '2023-05-31', '2020-12-14', '2020-12-20')).toBe(true);
    expect(dateRangesOverlap('2019-07-01', '2023-05-31', '2024-01-01', '2024-01-07')).toBe(false);
  });
});
