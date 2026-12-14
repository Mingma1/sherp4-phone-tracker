import { describe, expect, it } from 'vitest';
import {
  ageInDays,
  daysBetween,
  formatDate,
  isValidISODate,
  todayISO,
} from './dates';

describe('todayISO', () => {
  it('uses Nepal time, rolling over at 18:15 UTC', () => {
    expect(todayISO(new Date('2026-12-13T18:00:00Z'))).toBe('2026-12-13');
    expect(todayISO(new Date('2026-12-13T18:30:00Z'))).toBe('2026-12-14');
  });
});

describe('isValidISODate', () => {
  it('accepts real dates and rejects impossible ones', () => {
    expect(isValidISODate('2026-12-13')).toBe(true);
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('2026-13-01')).toBe(false);
    expect(isValidISODate('13/12/2026')).toBe(false);
    expect(isValidISODate(undefined)).toBe(false);
  });
});

describe('daysBetween', () => {
  it('counts whole calendar days', () => {
    expect(daysBetween('2026-12-01', '2026-12-13')).toBe(12);
    expect(daysBetween('2026-12-13', '2026-12-13')).toBe(0);
  });

  it('returns null for invalid dates', () => {
    expect(daysBetween('not-a-date', '2026-12-13')).toBeNull();
  });
});

describe('formatDate', () => {
  it('formats calendar dates without shifting a day', () => {
    expect(formatDate('2026-12-13')).toBe('13 Dec 2026');
    expect(formatDate(undefined)).toBe('N/A');
  });
});

describe('ageInDays', () => {
  it('measures stock age against a supplied today', () => {
    expect(ageInDays('2026-12-01', '2026-12-13')).toBe(12);
    expect(ageInDays(undefined, '2026-12-13')).toBeNull();
  });
});
