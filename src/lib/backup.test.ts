import { describe, expect, it } from 'vitest';
import type { Expense, Phone } from '../types';
import { createBackup, parseBackup } from './backup';

const phone: Phone = {
  id: 'phone1',
  createdAt: 1,
  deviceType: 'iPhone',
  acquisitionType: 'Purchase',
  model: 'iPhone 15',
  imei: '123456789012345',
  buyPrice: 10000,
  buyDate: '2026-12-01',
  status: 'Sold',
  sellPrice: 12000,
  sellDate: '2026-12-10',
};

const expense: Expense = {
  id: 'expense1',
  phoneId: 'phone1',
  category: 'Repair',
  description: 'Screen',
  amount: 500,
  date: '2026-12-02',
};

describe('backup', () => {
  it('round-trips a backup through JSON', () => {
    const parsed = parseBackup(JSON.stringify(createBackup([phone], [expense])));
    expect(parsed.phones).toHaveLength(1);
    expect(parsed.phones[0].id).toBe('phone1');
    expect(parsed.expenses[0].phoneId).toBe('phone1');
  });

  it('rejects invalid JSON', () => {
    expect(() => parseBackup('{oops')).toThrow(/not valid JSON/);
  });

  it('rejects duplicate document IDs', () => {
    const backup = { ...createBackup([phone, phone], []) };
    expect(() => parseBackup(JSON.stringify(backup))).toThrow(/repeats document ID/);
  });

  it('rejects expenses pointing at missing phones', () => {
    const backup = createBackup([phone], [{ ...expense, phoneId: 'missing' }]);
    expect(() => parseBackup(JSON.stringify(backup))).toThrow(/not in this backup/);
  });

  it('rejects sold phones without complete sale data', () => {
    const backup = createBackup([{ ...phone, sellDate: undefined }], []);
    expect(() => parseBackup(JSON.stringify(backup))).toThrow(/missing a sale price or sale date/);
  });

  it('maps the legacy In Stock status to On Sale on restore', () => {
    const legacy = {
      ...phone,
      status: 'In Stock',
      sellPrice: undefined,
      sellDate: undefined,
    } as unknown as Phone;
    const parsed = parseBackup(JSON.stringify(createBackup([legacy], [])));
    expect(parsed.phones[0].status).toBe('On Sale');
  });

  it('restores harvested parts without a buy price and keeps legacy prices', () => {
    const harvested = {
      id: 'part1',
      name: 'iPhone 13 Display',
      category: 'Display',
      condition: 'Tested-Working',
      status: 'In Stock',
      sourcePhoneId: 'phone1',
      createdAt: 1,
    };
    const legacy = {
      ...harvested,
      id: 'part2',
      name: 'Old Battery',
      buyPrice: 500,
      buyDate: '2026-01-01',
    };
    const parsed = parseBackup(JSON.stringify(createBackup([phone], [], [harvested as never, legacy as never])));
    expect(parsed.parts[0].buyPrice).toBeUndefined();
    expect(parsed.parts[1].buyPrice).toBe(500);
  });

  it('rejects a part with a negative buy price', () => {
    const bad = {
      id: 'part1',
      name: 'Bad Part',
      category: 'Other',
      condition: 'Untested',
      status: 'In Stock',
      buyPrice: -10,
      createdAt: 1,
    };
    expect(() => parseBackup(JSON.stringify(createBackup([phone], [], [bad as never])))).toThrow(
      /invalid buy price/,
    );
  });

  it('restores AirPods that have a serial number instead of an IMEI', () => {
    const airpods = {
      ...phone,
      deviceType: 'AirPods' as const,
      model: 'AirPods Pro',
      imei: undefined,
      serialNumber: 'ABC123456789',
      status: 'On Sale' as const,
      sellPrice: undefined,
      sellDate: undefined,
    };
    const parsed = parseBackup(JSON.stringify(createBackup([airpods], [])));
    expect(parsed.phones[0].imei).toBeUndefined();
    expect(parsed.phones[0].serialNumber).toBe('ABC123456789');
    expect(parsed.phones[0].status).toBe('On Sale');
  });
});
