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
  const allowedToUpdate = updateAllowList('phones');

  it('stores every Phone field', () => {
    const missing = phoneFields.filter((field) => !allowedToStore.includes(field));
    expect(missing).toEqual([]);
  });

  it('requires the fields every phone document must have', () => {
    expect(requiredToStore).toEqual(expect.arrayContaining(['model', 'buyPrice', 'status', 'createdAt']));
  });

  it('allows updating every Phone field except the immutable createdAt', () => {
    const mutable = phoneFields.filter((field) => field !== 'createdAt');
    const missing = mutable.filter((field) => !allowedToUpdate?.includes(field));
    expect(allowedToUpdate).not.toBeNull();
    expect(missing).toEqual([]);
  });

  it('keeps createdAt immutable', () => {
    expect(allowedToUpdate).not.toContain('createdAt');
  });
});

describe('firestore.rules part allow-lists', () => {
  const validation = functionBody('isValidPart');
  const allowedToStore = listAfter(validation, 'data.keys().hasOnly(');
  const allowedToUpdate = updateAllowList('parts');

  it('stores every Part field', () => {
    const missing = partFields.filter((field) => !allowedToStore.includes(field));
    expect(missing).toEqual([]);
  });

  it('allows updating every Part field', () => {
    // Parts use isValidPart alone as the update guard; when a field allow-list
    // exists it must still cover the whole model.
    if (allowedToUpdate === null) return;
    const missing = partFields.filter((field) => !allowedToUpdate.includes(field));
    expect(missing).toEqual([]);
  });
});
