import type { Phone, Expense, Part } from '../types';
import { daysBetween } from './dates';

/** Sum of per-device expenses. */
export function expenseTotal(expenses: Expense[]): number {
  return expenses.reduce((sum, expense) => sum + (expense.amount || 0), 0);
}

/** What the device actually cost: purchase price plus recorded overheads. */
export function totalCost(phone: Phone, expenses: Expense[]): number {
  return (phone.buyPrice || 0) + expenseTotal(expenses);
}

/** Sale price minus cost basis. Unsold devices report the negative cost. */
export function netProfit(phone: Phone, expenses: Expense[]): number {
  return (phone.sellPrice || 0) - totalCost(phone, expenses);
}

export interface SalesSummary {
  soldCount: number;
  /** Number of sold devices with a usable sale date (drives average days). */
  datedCount: number;
  /** Total money received for sold devices. */
  revenue: number;
  /** Purchase price plus expenses for those sold devices. */
  costBasis: number;
  /** Expenses alone, already included in costBasis. */
  expenses: number;
  /** revenue - costBasis. */
  netProfit: number;
  /** Average whole days between buy date and sell date. Null when unknown. */
  averageDays: number | null;
}

/**
 * Summarise completed sales. Only status === 'Sold' counts as a sale.
 * Devices without a sell price are treated as zero revenue but are still
 * counted, so the numbers never silently drop a record.
 */
export function summarizeSales(
  phones: Phone[],
  expensesByPhoneId: Record<string, Expense[]>,
): SalesSummary {
  let revenue = 0;
  let costBasis = 0;
  let expenseSum = 0;
  let soldCount = 0;
  let datedCount = 0;
  let dayTotal = 0;

  for (const phone of phones) {
    if (phone.status !== 'Sold') continue;
    soldCount += 1;
    const expenses = expensesByPhoneId[phone.id] || [];
    const phoneExpenses = expenseTotal(expenses);
    revenue += phone.sellPrice || 0;
    costBasis += totalCost(phone, expenses);
    expenseSum += phoneExpenses;

    const days =
      phone.buyDate && phone.sellDate ? daysBetween(phone.buyDate, phone.sellDate) : null;
    if (days !== null && days >= 0) {
      datedCount += 1;
      dayTotal += days;
    }
  }

  return {
    soldCount,
    datedCount,
    revenue,
    costBasis,
    expenses: expenseSum,
    netProfit: revenue - costBasis,
    averageDays: datedCount > 0 ? Math.round(dayTotal / datedCount) : null,
  };
}

export interface StockSummary {
  count: number;
  /** Purchase price plus expenses for devices still held. */
  capital: number;
  /** Age in days of the oldest device in stock. Null when unknown. */
  oldestDays: number | null;
}

/** Summarise devices still held (In Stock, On Sale, Personal Use). */
export function summarizeStock(
  phones: Phone[],
  expensesByPhoneId: Record<string, Expense[]>,
  today: string,
): StockSummary {
  let count = 0;
  let capital = 0;
  let oldestDays: number | null = null;

  for (const phone of phones) {
    if (phone.status === 'Sold') continue;
    count += 1;
    capital += totalCost(phone, expensesByPhoneId[phone.id] || []);
    const days = phone.buyDate ? daysBetween(phone.buyDate, today) : null;
    if (days !== null && days >= 0 && (oldestDays === null || days > oldestDays)) {
      oldestDays = days;
    }
  }

  return { count, capital, oldestDays };
}

/** Summarise parts still held. */
export interface PartsSummary {
  count: number;
  /** Total money tied up in parts. */
  capital: number;
  /** Total value of sold parts. */
  revenue: number;
  /** Parts still in stock (not sold/scrapped). */
  inStock: number;
  /** Parts marked for scrap. */
  scrapped: number;
}

export function summarizeParts(
  parts: Part[],
): PartsSummary {
  let count = 0;
  let capital = 0;
  let revenue = 0;
  let inStock = 0;
  let scrapped = 0;

  for (const part of parts) {
    count += 1;
    capital += part.buyPrice || 0;
    if (part.status === 'Sold') {
      revenue += part.buyPrice || 0;
    } else if (part.status === 'In Stock' || part.status === 'Used' || part.status === 'Reserved') {
      inStock += 1;
    } else if (part.status === 'Scrapped') {
      scrapped += 1;
    }
  }

  return { count, capital, revenue, inStock, scrapped };
}

/** Exchange margin: exchange value assigned vs actual buy cost of the item given away. */
export function exchangeMargin(exchangeValue: number, itemBuyPrice: number): number {
  return exchangeValue - itemBuyPrice;
}

/** Format a rupee amount with thousands separators. */
export function formatNPR(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `रु ${rounded.toLocaleString('en-IN')}`;
}

/** Summary of loans from mother. */
export interface LoanSummary {
  totalLoaned: number;
  totalPaidBack: number;
  outstanding: number;
  count: number;
  paidCount: number;
}

/** Summarise all loans from mother across phones. */
export function summarizeLoans(phones: Phone[]): LoanSummary {
  let totalLoaned = 0;
  let totalPaidBack = 0;
  let count = 0;
  let paidCount = 0;

  for (const phone of phones) {
    if (phone.loanAmount && phone.loanAmount > 0) {
      count += 1;
      totalLoaned += phone.loanAmount;
      if (phone.loanPaid) {
        paidCount += 1;
        totalPaidBack += phone.loanAmount;
      }
    }
  }

  return {
    totalLoaned,
    totalPaidBack,
    outstanding: totalLoaned - totalPaidBack,
    count,
    paidCount,
  };
}

/** Summary of commissions owed to mother. */
export interface CommissionSummary {
  totalCommission: number;
  totalPaid: number;
  outstanding: number;
  count: number;
  paidCount: number;
}

/** Summarise all commissions owed to mother (only on sold phones). */
export function summarizeCommissions(phones: Phone[]): CommissionSummary {
  let totalCommission = 0;
  let totalPaid = 0;
  let count = 0;
  let paidCount = 0;

  for (const phone of phones) {
    if (phone.status === 'Sold' && phone.commissionAmount && phone.commissionAmount > 0) {
      count += 1;
      totalCommission += phone.commissionAmount;
      if (phone.commissionPaid) {
        paidCount += 1;
        totalPaid += phone.commissionAmount;
      }
    }
  }

  return {
    totalCommission,
    totalPaid,
    outstanding: totalCommission - totalPaid,
    count,
    paidCount,
  };
}
