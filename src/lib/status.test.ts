import { describe, expect, it } from 'vitest';
import { ALL_PHONE_STATUSES, normalizePhoneStatus } from './status';

describe('phone statuses', () => {
  it('lists every accepted status once', () => {
    expect(ALL_PHONE_STATUSES).toEqual(['On Sale', 'Personal Use', 'Need to Repair', 'Sold']);
  });

  it('maps the legacy In Stock status to On Sale', () => {
    expect(normalizePhoneStatus('In Stock')).toBe('On Sale');
  });

  it('keeps current statuses unchanged', () => {
    for (const status of ALL_PHONE_STATUSES) {
      expect(normalizePhoneStatus(status)).toBe(status);
    }
  });

  it('rejects unknown or missing statuses', () => {
    expect(normalizePhoneStatus('Lost')).toBeNull();
    expect(normalizePhoneStatus(undefined)).toBeNull();
  });
});
