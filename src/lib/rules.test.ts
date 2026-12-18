import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/**
 * Guards against the regression that has bitten this project twice: a field
 * added to the TypeScript model or to an update payload but not to the
 * Firestore rule allow-list. Any such mismatch makes every write fail with
 * "Missing or insufficient permissions", which is hard to trace from the UI.
 *
 * The rules file is the source of truth for access control, so these tests read
 * it directly and compare it with the stored shape of each document.
 */

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

const rules = readFileSync(resolve(root, 'firestore.rules'), 'utf8');
const types = readFileSync(resolve(root, 'src/types.ts'), 'utf8');

function interfaceFields(name: string): string[] {
  const start = types.indexOf(`export interface ${name} {`);
  if (start === -1) throw new Error(`Interface ${name} not found in types.ts`);
  const end = types.indexOf('\n}', start);
  const body = types.slice(start, end);
  return [...body.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*)\??\s*:/gm)].map((match) => match[1]);
}

function functionBody(name: string): string {
  const start = rules.indexOf(`function ${name}(`);
  if (start === -1) throw new Error(`Function ${name} not found in firestore.rules`);
  const end = rules.indexOf('\n    }', start);
  return rules.slice(start, end);
}

function listAfter(source: string, marker: string): string[] {
  const start = source.indexOf(marker);
  if (start === -1) throw new Error(`Marker ${marker} not found`);
  const open = source.indexOf('[', start);
  const close = source.indexOf(']', open);
  return [...source.slice(open + 1, close).matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

function updateAllowList(collectionName: string): string[] | null {
  const start = rules.indexOf(`match /${collectionName}/{`);
  if (start === -1) throw new Error(`Collection ${collectionName} not found`);
  const body = rules.slice(start, rules.indexOf('allow delete', start));
  if (!body.includes('affectedKeys().hasOnly(')) return null;
  return listAfter(body, 'incoming().diff(existing()).affectedKeys().hasOnly(');
}

const phoneFields = interfaceFields('Phone').filter((field) => field !== 'id');
const partFields = interfaceFields('Part').filter((field) => field !== 'id');

describe('firestore.rules phone allow-lists', () => {
  const validation = functionBody('isValidPhone');
  const allowedToStore = listAfter(validation, 'data.keys().hasOnly(');
  const requiredToStore = listAfter(validation, 'data.keys().hasAll(');

  it('accepts every Phone field when creating a document', () => {
    const missing = phoneFields.filter((field) => !allowedToStore.includes(field));
    expect(missing).toEqual([]);
  });

  it('requires the fields every phone document must have', () => {
    expect(requiredToStore).toEqual(expect.arrayContaining(['model', 'buyPrice', 'status', 'createdAt']));
  });

  // Updates are intentionally owner-only. Field allow-lists caused repeated
  // "Missing or insufficient permissions" failures for real edits, including
  // documents carrying fields the list did not know about.
  it('does not gate phone updates on a field allow-list', () => {
    expect(updateAllowList('phones')).toBeNull();
  });

  it('keeps createdAt immutable on updates', () => {
    const start = rules.indexOf('match /phones/{');
    const body = rules.slice(start, rules.indexOf('allow delete', start));
    expect(body).toContain("incoming().createdAt == existing().createdAt");
  });

  it('accepts exactly the same statuses as the Phone type', () => {
    const typeStart = types.indexOf('export interface Phone {');
    const typeEnd = types.indexOf('\n}', typeStart);
    const body = types.slice(typeStart, typeEnd);
    const statusLine = body.split('\n').find((line) => /^\s*status\??:/.test(line)) || '';
    const typeStatuses = [...statusLine.matchAll(/'([^']+)'/g)].map((match) => match[1]);
    const ruleStatuses = listAfter(validation, 'data.status in [');
    expect([...ruleStatuses].sort()).toEqual([...typeStatuses].sort());
    expect(ruleStatuses).not.toContain('In Stock');
  });
});

describe('firestore.rules part allow-lists', () => {
  const validation = functionBody('isValidPart');
  const allowedToStore = listAfter(validation, 'data.keys().hasOnly(');

  it('accepts every Part field when creating a document', () => {
    const missing = partFields.filter((field) => !allowedToStore.includes(field));
    expect(missing).toEqual([]);
  });

  it('does not gate part updates on a field allow-list', () => {
    expect(updateAllowList('parts')).toBeNull();
  });

  it('does not require a buy price for harvested parts', () => {
    const validation = functionBody('isValidPart');
    const requiredToStore = listAfter(validation, 'data.keys().hasAll(');
    expect(requiredToStore).toEqual(expect.arrayContaining(['name', 'status', 'createdAt']));
    expect(requiredToStore).not.toContain('buyPrice');
  });
});
