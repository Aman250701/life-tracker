import type { GridMode } from './index.js';

export interface ParsedDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export type LifeWeekState = 'pre_birth' | 'past' | 'current' | 'future';

export interface LifeWeekCell {
  id: string;
  rowIndex: number;
  colIndex: number;
  age: number;
  calendarYear: number;
  weekInRow: number; // 1..52 (or 1..53 in iso_calendar)
  startDate: string; // YYYY-MM-DD (inclusive)
  endDate: string; // YYYY-MM-DD (inclusive)
  primaryIsoWeek: string; // YYYY-Www
  overlappingIsoWeeks: string[];
  state: LifeWeekState;
}

export interface LifeGridRow {
  rowIndex: number;
  label: string;
  sublabel: string;
  age: number;
  calendarYear: number;
  cells: LifeWeekCell[];
}

export interface LifeGridData {
  mode: GridMode;
  birthDate: string;
  horizonYears: number;
  today: string;
  maxCols: number;
  rows: LifeGridRow[];
}

export interface LifeStats {
  totalWeeks: number;
  weeksLived: number;
  weeksRemaining: number;
  percentLived: number;
  currentAgeYears: number;
  currentIsoWeek: string;
}

const MS_PER_DAY = 86_400_000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] ?? 30;
}

export function parseIsoDate(ymd: string): ParsedDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) {
    throw new Error(`Invalid ISO date "${ymd}" (expected YYYY-MM-DD)`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new Error(`Invalid calendar date "${ymd}"`);
  }
  return { year, month, day };
}

export function toUtcMs(ymd: string): number {
  const { year, month, day } = parseIsoDate(ymd);
  return Date.UTC(year, month - 1, day);
}

export function formatUtcMs(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear().toString().padStart(4, '0');
  const m = (d.getUTCMonth() + 1).toString().padStart(2, '0');
  const day = d.getUTCDate().toString().padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear().toString().padStart(4, '0');
  const m = (now.getMonth() + 1).toString().padStart(2, '0');
  const d = now.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes canonical ISO 8601 week key (`YYYY-Www`) using pure UTC math.
 */
export function getIsoWeekKey(ymd: string): string {
  const ms = toUtcMs(ymd);
  const d = new Date(ms);
  const dayNum = d.getUTCDay() || 7; // Mon=1..Sun=7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // Move to Thursday of ISO week
  const isoYear = d.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const weekNo = Math.ceil(((d.getTime() - yearStart) / MS_PER_DAY + 1) / 7);
  return `${isoYear}-W${weekNo.toString().padStart(2, '0')}`;
}

export function getIsoWeeksInYear(isoYear: number): 52 | 53 {
  const dec28 = `${isoYear}-12-28`;
  const key = getIsoWeekKey(dec28);
  return key.endsWith('-W53') ? 53 : 52;
}

/**
 * Returns inclusive Monday–Sunday date span for an ISO week key (`YYYY-Www`).
 */
export function getIsoWeekDateRange(periodKey: string): {
  startDate: string;
  endDate: string;
} {
  const match = /^(\d{4})-W(0[1-9]|[1-4]\d|5[0-3])$/.exec(periodKey);
  if (!match) {
    throw new Error(`Invalid ISO week key "${periodKey}"`);
  }
  const isoYear = Number(match[1]);
  const week = Number(match[2]);
  if (week > getIsoWeeksInYear(isoYear)) {
    throw new Error(`Year ${isoYear} does not have ISO week ${week}`);
  }

  // Jan 4 is always in ISO week 1.
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const week1Monday = jan4.getTime() - (jan4Day - 1) * MS_PER_DAY;
  const monday = week1Monday + (week - 1) * 7 * MS_PER_DAY;
  const sunday = monday + 6 * MS_PER_DAY;

  return {
    startDate: formatUtcMs(monday),
    endDate: formatUtcMs(sunday),
  };
}

function getOverlappingIsoWeeks(startMs: number, endMs: number): string[] {
  const weeks = new Set<string>();
  for (let ms = startMs; ms <= endMs; ms += MS_PER_DAY) {
    weeks.add(getIsoWeekKey(formatUtcMs(ms)));
  }
  return Array.from(weeks);
}

/**
 * Returns the birthday anniversary date (UTC ms) for a given age.
 * Feb 29 birthdays map to Mar 1 in non-leap years so age ticks after Feb 28.
 */
function getBirthdayMs(birth: ParsedDate, age: number): number {
  const year = birth.year + age;
  if (birth.month === 2 && birth.day === 29 && !isLeapYear(year)) {
    return Date.UTC(year, 2, 1); // Mar 1
  }
  return Date.UTC(year, birth.month - 1, birth.day);
}

function classifyState(
  startMs: number,
  endMs: number,
  todayMs: number,
  birthMs: number,
): LifeWeekState {
  if (endMs < birthMs) return 'pre_birth';
  if (todayMs >= startMs && todayMs <= endMs) return 'current';
  if (endMs < todayMs) return 'past';
  return 'future';
}

export function buildLifeGrid(
  birthDate: string,
  horizonYears: number,
  mode: GridMode = 'birthday_52',
  today: string = getTodayIsoDate(),
): LifeGridData {
  const birth = parseIsoDate(birthDate);
  const birthMs = toUtcMs(birthDate);
  const todayMs = toUtcMs(today);
  const safeHorizon = Math.min(120, Math.max(10, Math.floor(horizonYears)));

  if (mode === 'birthday_52') {
    const rows: LifeGridRow[] = [];

    for (let age = 0; age < safeHorizon; age++) {
      const rowStartMs = getBirthdayMs(birth, age);
      const nextBirthdayMs = getBirthdayMs(birth, age + 1);
      const rowYear = birth.year + age;
      const cells: LifeWeekCell[] = [];

      for (let col = 0; col < 52; col++) {
        const startMs = rowStartMs + col * 7 * MS_PER_DAY;
        // Week 52 absorbs the extra 1-2 days up to the day before next birthday.
        const endMs =
          col === 51
            ? nextBirthdayMs - MS_PER_DAY
            : startMs + 6 * MS_PER_DAY;
        const startDate = formatUtcMs(startMs);
        const endDate = formatUtcMs(endMs);
        const midMs = startMs + Math.floor((endMs - startMs) / (2 * MS_PER_DAY)) * MS_PER_DAY;
        const primaryIsoWeek = getIsoWeekKey(formatUtcMs(midMs));
        const overlappingIsoWeeks = getOverlappingIsoWeeks(startMs, endMs);

        cells.push({
          id: `b-${age}-${col + 1}`,
          rowIndex: age,
          colIndex: col,
          age,
          calendarYear: rowYear,
          weekInRow: col + 1,
          startDate,
          endDate,
          primaryIsoWeek,
          overlappingIsoWeeks,
          state: classifyState(startMs, endMs, todayMs, birthMs),
        });
      }

      rows.push({
        rowIndex: age,
        label: `${age}`,
        sublabel: `${rowYear}`,
        age,
        calendarYear: rowYear,
        cells,
      });
    }

    return { mode, birthDate, horizonYears: safeHorizon, today, maxCols: 52, rows };
  }

  // ISO calendar mode: one row per calendar year (52 or 53 weeks)
  const rows: LifeGridRow[] = [];
  let maxCols = 52;

  for (let i = 0; i < safeHorizon; i++) {
    const calendarYear = birth.year + i;
    const weeksInYear = getIsoWeeksInYear(calendarYear);
    if (weeksInYear === 53) maxCols = 53;
    const cells: LifeWeekCell[] = [];

    for (let w = 1; w <= weeksInYear; w++) {
      const periodKey = `${calendarYear}-W${w.toString().padStart(2, '0')}`;
      const { startDate, endDate } = getIsoWeekDateRange(periodKey);
      const startMs = toUtcMs(startDate);
      const endMs = toUtcMs(endDate);
      const age = Math.max(0, calendarYear - birth.year);

      cells.push({
        id: periodKey,
        rowIndex: i,
        colIndex: w - 1,
        age,
        calendarYear,
        weekInRow: w,
        startDate,
        endDate,
        primaryIsoWeek: periodKey,
        overlappingIsoWeeks: [periodKey],
        state: classifyState(startMs, endMs, todayMs, birthMs),
      });
    }

    rows.push({
      rowIndex: i,
      label: `${calendarYear}`,
      sublabel: `Age ${i}`,
      age: i,
      calendarYear,
      cells,
    });
  }

  return { mode, birthDate, horizonYears: safeHorizon, today, maxCols, rows };
}

export function computeLifeStats(
  birthDate: string,
  horizonYears: number,
  today: string = getTodayIsoDate(),
): LifeStats {
  const birth = parseIsoDate(birthDate);
  const now = parseIsoDate(today);
  const birthMs = toUtcMs(birthDate);
  const todayMs = toUtcMs(today);
  const horizonEndMs = getBirthdayMs(birth, Math.min(120, Math.max(10, Math.floor(horizonYears))));

  const totalDays = Math.max(1, Math.round((horizonEndMs - birthMs) / MS_PER_DAY));
  const livedDays = Math.max(0, Math.min(totalDays, Math.round((todayMs - birthMs) / MS_PER_DAY)));

  const totalWeeks = Math.floor(horizonYears) * 52;
  const weeksLived = Math.min(totalWeeks, Math.floor(livedDays / 7));
  const weeksRemaining = Math.max(0, totalWeeks - weeksLived);
  const percentLived = Number(((livedDays / totalDays) * 100).toFixed(1));

  let currentAgeYears = now.year - birth.year;
  if (
    now.month < birth.month ||
    (now.month === birth.month && now.day < birth.day)
  ) {
    currentAgeYears -= 1;
  }

  return {
    totalWeeks,
    weeksLived,
    weeksRemaining,
    percentLived,
    currentAgeYears: Math.max(0, currentAgeYears),
    currentIsoWeek: getIsoWeekKey(today),
  };
}

/**
 * Checks whether a date range [rangeStart, rangeEnd] overlaps [eraStart, eraEnd].
 * Supports partial dates (YYYY, YYYY-MM, YYYY-MM-DD).
 */
export function expandPartialDate(
  value: string,
  edge: 'start' | 'end',
): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    const [yStr, mStr] = trimmed.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    return edge === 'start'
      ? `${trimmed}-01`
      : `${trimmed}-${daysInMonth(y, m).toString().padStart(2, '0')}`;
  }
  if (/^\d{4}$/.test(trimmed)) {
    return edge === 'start' ? `${trimmed}-01-01` : `${trimmed}-12-31`;
  }
  return trimmed;
}

export function dateRangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}
