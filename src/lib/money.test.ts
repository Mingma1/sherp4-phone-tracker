import { describe, expect, it } from 'vitest';
import type { Expense, Phone } from '../types';
import {
  expenseTotal,
  netProfit,
  summarizeSales,
  summarizeStock,
  totalCost,
} from './money';

function phone(partial: Partial<Phone>): Phone {
  return {
    id: 'p1',
    createdAt: 1,
    deviceType: 'iPhone',
    acquisitionType: 'Purchase',
    model: 'iPhone',
    imei: '123456789012345',
    buyPrice: 1000,
    buyDate: '2026-12-01',
    status: 'In Stock',
    ...partial,
  };
}

function expense(partial: Partial<Expense>): Expense {
  return {
    id: 'e1',
    phoneId: 'p1',
    category: 'Repair',
    description: 'Screen',
    amount: 100,
    date: '2026-12-02',
    ...partial,
  };
}

describe('money helpers', () => {
  it('adds expenses to the cost basis', () => {
    const expenses = [expense({}), expense({ id: 'e2', amount: 50 })];
    expect(expenseTotal(expenses)).toBe(150);
    expect(totalCost(phone({}), expenses)).toBe(1150);
    expect(netProfit(phone({ sellPrice: 1600 }), expenses)).toBe(450);
  });
});

describe('summarizeSales', () => {
  it('counts only sold devices and includes expenses in profit', () => {
    const sold = phone({
      id: 'sold',
      status: 'Sold',
      sellPrice: 1500,
      sellDate: '2026-12-11',
    });
    const stock = phone({ id: 'stock' });
    const expenses = {
      sold: [expense({ phoneId: 'sold', amount: 100 })],
      stock: [expense({ phoneId: 'stock', amount: 999 })],
    };

    const summary = summarizeSales([sold, stock], expenses);
    expect(summary.soldCount).toBe(1);
    expect(summary.revenue).toBe(1500);
    expect(summary.costBasis).toBe(1100);
    expect(summary.expenses).toBe(100);
    expect(summary.netProfit).toBe(400);
    expect(summary.averageDays).toBe(10);
  });

  it('reports a null average when no sale has usable dates', () => {
    const sold = phone({ status: 'Sold', sellPrice: 1200, sellDate: undefined });
    const summary = summarizeSales([sold], {});
    expect(summary.soldCount).toBe(1);
    expect(summary.datedCount).toBe(0);
    expect(summary.averageDays).toBeNull();
  });
});

describe('summarizeStock', () => {
  it('values held devices and reports the oldest age', () => {
    const older = phone({ id: 'a', buyDate: '2026-11-01' });
    const newer = phone({ id: 'b', buyDate: '2026-12-10', buyPrice: 500 });
    const sold = phone({ id: 'c', status: 'Sold', sellPrice: 2000, sellDate: '2026-12-12' });

    const summary = summarizeStock([older, newer, sold], {}, '2026-12-13');
    expect(summary.count).toBe(2);
    expect(summary.capital).toBe(1500);
    expect(summary.oldestDays).toBe(42);
  });
});
