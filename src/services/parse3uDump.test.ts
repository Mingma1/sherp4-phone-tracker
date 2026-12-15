import { describe, expect, it } from 'vitest';
import { parse3uDump } from './parse3uDump';

describe('parse3uDump — JSON format', () => {
  it('parses a JSON diagnostic export', () => {
    const input = JSON.stringify({
      ModelNumber: 'MGN33LL/A',
      ProductType: 'iPhone16,2',
      SerialNumber: 'F123456789',
      BatteryHealth: '85%',
      StorageCapacity: '256 GB',
      DeviceColor: 'Midnight',
    });
    const result = parse3uDump(input);
    expect(result.model).toContain('iPhone 15 Pro Max');
    expect(result.serialNumber).toBe('F123456789');
    expect(result.batteryHealth).toBe(85);
    expect(result.notes.some((n) => n.includes('JSON'))).toBe(true);
  });
});

describe('parse3uDump — Key: Value format', () => {
  it('parses colon-separated key/value lines', () => {
    const input = `Model: iPhone 15 Pro
IMEI: 353032109012345
Battery Health: 88%
Storage: 512GB`;
    const result = parse3uDump(input);
    expect(result.model).toBe('iPhone 15 Pro');
    expect(result.imei).toBe('353032109012345');
    expect(result.batteryHealth).toBe(88);
    expect(result.storageCapacity).toBe('512GB');
  });
});

describe('parse3uDump — warning stripping', () => {
  it('strips exclamation marks and warning phrases from values', () => {
    const input = `Battery Health: 80%! Battery may be changed!
Serial Number: F987654321 ⚠ Replaced`;
    const result = parse3uDump(input);
    // The warning text should be stripped
    expect(result.diagnosticInfo['BatteryHealth']).not.toContain('!');
    expect(result.diagnosticInfo['BatteryHealth']).not.toMatch(/may be/gi);
    expect(result.serialNumber).toBe('F987654321');
  });
});

describe('parse3uDump — label mapping', () => {
  it('maps 3uTools-friendly labels to standard keys', () => {
    const input = `Battery Health: 90%
IMEI: 123456789012345
Storage: 128GB`;
    const result = parse3uDump(input);
    expect(result.batteryHealth).toBe(90);
    expect(result.imei).toBe('123456789012345');
    expect(result.storageCapacity).toBe('128GB');
    expect(result.notes.some((n) => n.includes('Mapped'))).toBe(true);
  });
});

describe('parse3uDump — tab-separated', () => {
  it('parses tab-separated key/value', () => {
    const input = `ModelNumber\tMGN33LL/A
SerialNumber\tABC123456789
BatteryHealth\t75%`;
    const result = parse3uDump(input);
    expect(result.model).toBe('MGN33LL/A');
    expect(result.serialNumber).toBe('ABC123456789');
    expect(result.batteryHealth).toBe(75);
  });
});

describe('parse3uDump — empty/garbage input', () => {
  it('returns empty result with notes for unparseable input', () => {
    const result = parse3uDump('hello world\nrandom text\n');
    expect(result.model).toBe('Unknown Model');
    expect(result.imei).toBe('');
    expect(result.diagnosticInfo).toEqual({});
    expect(result.notes.length).toBeGreaterThan(0);
  });
});

describe('parse3uDump — two-space separator', () => {
  it('parses double-space separated lines', () => {
    const input = `ProductType  iPhone15,4
SerialNumber  SN123456789
BatteryHealth  95%`;
    const result = parse3uDump(input);
    expect(result.model).toContain('iPhone 15');
    expect(result.serialNumber).toBe('SN123456789');
    expect(result.batteryHealth).toBe(95);
  });
});
