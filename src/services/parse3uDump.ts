export interface ParsedDiagnosticResult {
  model?: string;
  imei?: string;
  serialNumber?: string;
  batteryHealth?: number;
  storageCapacity?: string;
  color?: string;
  diagnosticInfo: Record<string, string>;
  /** Parsing notes for the user (e.g. which fields were normalized). */
  notes: string[];
}

/** 3uTools-friendly label → standard Apple lockdown key. */
const LABEL_MAP: Record<string, string> = {
  // Model / identity
  'Model': 'ModelNumber',
  'Product Type': 'ProductType',
  'Device Class': 'DeviceClass',
  'Device Name': 'DeviceName',
  // IMEI / Serial
  'IMEI': 'InternationalMobileEquipmentIdentity',
  'IMEI 1': 'InternationalMobileEquipmentIdentity',
  'IMEI 2': 'InternationalMobileEquipmentIdentity2',
  'Serial': 'SerialNumber',
  'Serial Number': 'SerialNumber',
  // Battery
  'Battery Health': 'BatteryHealth',
  'Battery Life': 'BatteryLife',
  'Battery Capacity': 'BatteryCurrentCapacity',
  'Battery Cycle Count': 'BatteryCycleCount',
  // Storage
  'Storage': 'StorageCapacity',
  'Disk Capacity': 'DiskCapacity',
  'Total Disk Capacity': 'TotalDiskCapacity',
  // Color
  'Color': 'DeviceColor',
  'Enclosure Color': 'DeviceEnclosureColor',
  // Network / baseband
  'Baseband Version': 'BasebandVersion',
  'Baseband Serial': 'BasebandSerialNumber',
};

/**
 * Strip exclamation marks, warning emojis, and cautionary phrases from a value.
 * 3uTools often appends things like "Battery may be changed!" or "⚠ Replaced".
 */
function cleanValue(raw: string): string {
  let val = raw.trim();
  // Remove warning punctuation and emojis from anywhere in the value
  val = val.replace(/[!⚠⚡🔶🔴🟡]/g, '');
  // Remove leading/trailing whitespace after stripping
  val = val.replace(/^\s+|\s+$/g, '');
  // Remove common warning phrases (case-insensitive)
  val = val.replace(/\b(may be|could be|appears to be|replaced|changed|non-original|aftermarket|unknown)\b/gi, '');
  // Collapse whitespace
  val = val.replace(/\s+/g, ' ').trim();
  return val;
}

/** Try to parse the input as JSON. Returns null if it isn't valid JSON. */
function tryParseJson(text: string): Record<string, string> | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const flat: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      flat[key] = value === null || value === undefined ? '' : String(value);
    }
    return flat;
  } catch {
    return null;
  }
}

/** Parse a single line into key/value, trying multiple separator styles. */
function parseLine(line: string): { key: string; value: string } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // 1) "Key: Value" (colon separator, most common in 3uTools exports)
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx < trimmed.length - 1) {
    const key = trimmed.slice(0, colonIdx).trim();
    const val = trimmed.slice(colonIdx + 1).trim();
    if (key && val) return { key, value: cleanValue(val) };
  }

  // 2) Tab-separated: "Key\tValue"
  if (trimmed.includes('\t')) {
    const parts = trimmed.split('\t');
    if (parts.length >= 2) {
      const key = parts[0].trim();
      const val = parts.slice(1).join('\t').trim();
      if (key && val) return { key, value: cleanValue(val) };
    }
  }

  // 3) Two+ spaces: "Key  Value"
  const spacedMatch = trimmed.match(/^([^:\s][^:]*)\s{2,}(.+)$/);
  if (spacedMatch) {
    const key = spacedMatch[1].trim();
    const val = spacedMatch[2].trim();
    if (key && val) return { key, value: cleanValue(val) };
  }

  return null;
}

export function parse3uDump(text: string): ParsedDiagnosticResult {
  const notes: string[] = [];
  let info: Record<string, string> = {};

  // Try JSON first
  const json = tryParseJson(text);
  if (json) {
    info = json;
    notes.push('Parsed as JSON diagnostic export.');
  } else {
    // Line-by-line key/value parsing
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      const result = parseLine(line);
      if (result) {
        info[result.key] = result.value;
      }
    }
    if (Object.keys(info).length === 0) {
      notes.push('No recognizable key/value pairs found in the paste.');
    } else {
      notes.push(`Parsed ${Object.keys(info).length} field(s) from text dump.`);
    }
  }

  // Map 3uTools-friendly labels to standard Apple lockdown keys.
  const mapped: Record<string, string> = {};
  let remappedCount = 0;
  for (const [rawKey, rawVal] of Object.entries(info)) {
    const upperKey = rawKey.toLowerCase();
    let standardKey = rawKey;
    for (const [label, standard] of Object.entries(LABEL_MAP)) {
      if (upperKey === label.toLowerCase()) {
        standardKey = standard;
        remappedCount++;
        break;
      }
    }
    mapped[standardKey] = rawVal;
  }
  if (remappedCount > 0) {
    notes.push(`Mapped ${remappedCount} 3uTools label(s) to standard keys.`);
  }
  info = mapped;

  const productType = info['ProductType'] || info['DeviceClass'];
  let model = info['ModelNumber'] || 'Unknown Model';
  if (productType && modelLookup[productType]) {
    model = `${modelLookup[productType]}${info['ModelNumber'] ? ` (${info['ModelNumber']})` : ''}`;
  } else if (info['DeviceName'] && info['DeviceName'].includes('iPhone')) {
    model = info['DeviceName'];
  }

  const imei =
    info['InternationalMobileEquipmentIdentity'] ||
    info['InternationalMobileEquipmentIdentity2'] ||
    info['IMEI'] ||
    info['IMEI1'] ||
    '';
  const serialNumber =
    info['SerialNumber'] || info['BasebandSerialNumber'] || info['ChipSerialNo'] || '';

  let storageCapacity =
    info['StorageCapacity'] || info['DiskCapacity'] || info['TotalDiskCapacity'];

  let batteryHealth: number | undefined = undefined;
  const bhRaw =
    info['BatteryHealth'] || info['BatteryLife'] || info['BatteryCurrentCapacity'];
  if (bhRaw) {
    const parsed = parseInt(bhRaw.replace('%', ''), 10);
    if (!isNaN(parsed)) batteryHealth = parsed;
  }

  let color = info['DeviceEnclosureColor'] || info['DeviceHousingColor'] || info['DeviceColor'];
  if (color === '1') color = 'Dark/Black';
  if (color === '2') color = 'Silver/White';
  if (color === '3') color = 'Gold';
  if (info['RegionInfo']) {
    color = color ? `${color} (${info['RegionInfo']})` : info['RegionInfo'];
  }

  return {
    model,
    imei,
    serialNumber,
    batteryHealth,
    storageCapacity,
    color,
    diagnosticInfo: info,
    notes,
  };
}

// Modern Apple ProductType lookup table
const modelLookup: Record<string, string> = {
  'iPhone16,2': 'iPhone 15 Pro Max',
  'iPhone16,1': 'iPhone 15 Pro',
  'iPhone15,5': 'iPhone 15 Plus',
  'iPhone15,4': 'iPhone 15',
  'iPhone15,3': 'iPhone 14 Pro Max',
  'iPhone15,2': 'iPhone 14 Pro',
  'iPhone14,8': 'iPhone 14 Plus',
  'iPhone14,7': 'iPhone 14',
  'iPhone14,6': 'iPhone SE (3rd Gen)',
  'iPhone14,3': 'iPhone 13 Pro Max',
  'iPhone14,2': 'iPhone 13 Pro',
  'iPhone14,5': 'iPhone 13',
  'iPhone14,4': 'iPhone 13 mini',
  'iPhone13,4': 'iPhone 12 Pro Max',
  'iPhone13,3': 'iPhone 12 Pro',
  'iPhone13,2': 'iPhone 12',
  'iPhone13,1': 'iPhone 12 mini',
  'iPhone12,8': 'iPhone SE (2nd Gen)',
  'iPhone12,5': 'iPhone 11 Pro Max',
  'iPhone12,3': 'iPhone 11 Pro',
  'iPhone12,1': 'iPhone 11',
  'iPhone11,8': 'iPhone XR',
  'iPhone11,6': 'iPhone XS Max',
  'iPhone11,4': 'iPhone XS Max',
  'iPhone11,2': 'iPhone XS',
  'iPhone10,3': 'iPhone X',
  'iPhone10,6': 'iPhone X',
  'iPhone10,2': 'iPhone 8 Plus',
  'iPhone10,5': 'iPhone 8 Plus',
  'iPhone10,1': 'iPhone 8',
  'iPhone10,4': 'iPhone 8',
};
