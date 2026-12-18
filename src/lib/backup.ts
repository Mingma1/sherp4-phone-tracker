import type { Phone, Expense, Part } from '../types';
import { isValidISODate } from './dates';
import { normalizePhoneStatus } from './status';

export interface BackupPayload {
  version: 1;
  timestamp: string;
  phones: Phone[];
  expenses: Expense[];
  parts: Part[];
}

const EXPENSE_CATEGORIES = new Set(['Repair', 'Misc']);
const PART_STATUSES = new Set(['In Stock', 'Used', 'Reserved', 'Sold', 'Scrapped']);

/** Drop undefined values; Firestore rejects them. */
export function compact<T extends Record<string, unknown>>(value: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) result[key] = entry;
  }
  return result as T;
}

/** Build the JSON payload downloaded from Settings. */
export function createBackup(phones: Phone[], expenses: Expense[], parts: Part[] = []): BackupPayload {
  return {
    version: 1,
    timestamp: new Date().toISOString(),
    phones,
    expenses,
    parts,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, maxLength: number, allowEmpty = true): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!allowEmpty && trimmed.length === 0) return null;
  if (trimmed.length > maxLength) return null;
  return trimmed;
}

/**
 * Parse and validate a backup file. Throws a readable Error when the file is
 * not a SHERP4 backup or contains records that Firestore rules would reject.
 */
export function parseBackup(text: string): BackupPayload {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }

  const root = asRecord(raw);
  if (!root) throw new Error('Backup must be a JSON object.');
  if (!Array.isArray(root.phones)) throw new Error('Backup is missing a phones array.');
  if (!Array.isArray(root.expenses)) throw new Error('Backup is missing an expenses array.');
  if (!Array.isArray(root.parts)) throw new Error('Backup is missing a parts array.');

  const phoneIds = new Set<string>();
  const phones: Phone[] = root.phones.map((entry, index) => {
    const row = asRecord(entry);
    if (!row) throw new Error(`Phone #${index + 1} is not an object.`);

    const id = asString(row.id, 128, false);
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new Error(`Phone #${index + 1} has an invalid document ID.`);
    }
    if (phoneIds.has(id)) throw new Error(`Phone #${index + 1} repeats document ID ${id}.`);
    phoneIds.add(id);

    const model = asString(row.model, 100, false);
    if (!model) throw new Error(`Phone #${index + 1} is missing a model.`);

    // Phones need an IMEI; AirPods and accessories are identified by serial.
    const imei = asString(row.imei, 20, false);

    if (typeof row.buyPrice !== 'number' || !Number.isFinite(row.buyPrice) || row.buyPrice < 0) {
      throw new Error(`Phone #${index + 1} has an invalid buy price.`);
    }

    // Old backups stored 'In Stock'; normalizePhoneStatus maps that to 'On Sale'.
    const status = normalizePhoneStatus(row.status);
    if (!status) {
      throw new Error(`Phone #${index + 1} has an unknown status "${String(row.status)}".`);
    }

    const createdAt =
      typeof row.createdAt === 'number' && Number.isFinite(row.createdAt) && row.createdAt > 0
        ? row.createdAt
        : Date.now();

    const phone: Phone = {
      ...(row as unknown as Phone),
      id,
      model,
      buyPrice: row.buyPrice,
      status,
      createdAt,
    };
    if (imei) phone.imei = imei;
    else delete phone.imei;

    if (phone.buyDate && !isValidISODate(phone.buyDate)) {
      throw new Error(`Phone #${index + 1} has an invalid buy date.`);
    }
    if (phone.sellDate && !isValidISODate(phone.sellDate)) {
      throw new Error(`Phone #${index + 1} has an invalid sale date.`);
    }
    if (phone.status === 'Sold' && (!phone.sellPrice || !phone.sellDate)) {
      throw new Error(
        `Phone #${index + 1} is marked Sold but is missing a sale price or sale date.`,
      );
    }

    return phone;
  });

  const expenseIds = new Set<string>();
  const expenses: Expense[] = root.expenses.map((entry, index) => {
    const row = asRecord(entry);
    if (!row) throw new Error(`Expense #${index + 1} is not an object.`);

    const id = asString(row.id, 128, false);
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new Error(`Expense #${index + 1} has an invalid document ID.`);
    }
    if (expenseIds.has(id)) throw new Error(`Expense #${index + 1} repeats document ID ${id}.`);
    expenseIds.add(id);

    const phoneId = asString(row.phoneId, 128, false);
    if (!phoneId || !phoneIds.has(phoneId)) {
      throw new Error(`Expense #${index + 1} points to a phone that is not in this backup.`);
    }

    if (typeof row.amount !== 'number' || !Number.isFinite(row.amount) || row.amount < 0) {
      throw new Error(`Expense #${index + 1} has an invalid amount.`);
    }

    const category = String(row.category);
    if (!EXPENSE_CATEGORIES.has(category)) {
      throw new Error(`Expense #${index + 1} has an unknown category.`);
    }

    const date = asString(row.date, 40, false);
    if (!date) throw new Error(`Expense #${index + 1} is missing a date.`);

    return {
      ...(row as unknown as Expense),
      id,
      phoneId,
      amount: row.amount,
      category: category as Expense['category'],
      date,
      description: typeof row.description === 'string' ? row.description : '',
    };
  });

  const partIds = new Set<string>();
  const parts: Part[] = root.parts.map((entry, index) => {
    const row = asRecord(entry);
    if (!row) throw new Error(`Part #${index + 1} is not an object.`);

    const id = asString(row.id, 128, false);
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new Error(`Part #${index + 1} has an invalid document ID.`);
    }
    if (partIds.has(id)) throw new Error(`Part #${index + 1} repeats document ID ${id}.`);
    partIds.add(id);

    const name = asString(row.name, 100, false);
    if (!name) throw new Error(`Part #${index + 1} is missing a name.`);

    const category = asString(row.category, 50, false);
    if (!category) throw new Error(`Part #${index + 1} is missing a category.`);

    const condition = asString(row.condition, 50, false);
    if (!condition) throw new Error(`Part #${index + 1} is missing a condition.`);

    if (
      row.buyPrice !== undefined &&
      (typeof row.buyPrice !== 'number' || !Number.isFinite(row.buyPrice) || row.buyPrice < 0)
    ) {
      throw new Error(`Part #${index + 1} has an invalid buy price.`);
    }

    const status = String(row.status);
    if (!PART_STATUSES.has(status)) {
      throw new Error(`Part #${index + 1} has an unknown status "${status}".`);
    }

    const createdAt =
      typeof row.createdAt === 'number' && Number.isFinite(row.createdAt) && row.createdAt > 0
        ? row.createdAt
        : Date.now();

    const part: Part = {
      ...(row as unknown as Part),
      id,
      name,
      category,
      condition,
      status: status as Part['status'],
      createdAt,
    };

    if (part.buyDate && !isValidISODate(part.buyDate)) {
      throw new Error(`Part #${index + 1} has an invalid buy date.`);
    }

    if (part.sourcePhoneId && !partIds.has(part.sourcePhoneId) && !phoneIds.has(part.sourcePhoneId)) {
      throw new Error(
        `Part #${index + 1} references a source phone that is not in this backup.`,
      );
    }

    return part;
  });

  return {
    version: 1,
    timestamp: typeof root.timestamp === 'string' ? root.timestamp : new Date().toISOString(),
    phones,
    expenses,
    parts,
  };
}

/** Split a list into chunks small enough for a Firestore batch (max 500 writes). */
export function chunk<T>(items: T[], size = 400): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}
