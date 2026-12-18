import type { Phone } from '../types';

export type PhoneStatus = Phone['status'];

/** Statuses a device can be set to before it is sold. */
export const OPEN_PHONE_STATUSES: readonly PhoneStatus[] = [
  'On Sale',
  'Personal Use',
  'Need to Repair',
];

export const ALL_PHONE_STATUSES: readonly PhoneStatus[] = [...OPEN_PHONE_STATUSES, 'Sold'];

/** Older documents and backups stored 'In Stock' before it was renamed. */
const LEGACY_PHONE_STATUSES: Record<string, PhoneStatus> = {
  'In Stock': 'On Sale',
};

/** Map a stored status to a current one. Returns null when unrecognised. */
export function normalizePhoneStatus(value: unknown): PhoneStatus | null {
  if (typeof value !== 'string') return null;
  const mapped = LEGACY_PHONE_STATUSES[value] ?? value;
  return (ALL_PHONE_STATUSES as readonly string[]).includes(mapped)
    ? (mapped as PhoneStatus)
    : null;
}

/** Solid badge colours for cards and pickers. */
export function phoneStatusBadgeClass(status: PhoneStatus): string {
  switch (status) {
    case 'On Sale':
      return 'bg-emerald-500 text-black';
    case 'Personal Use':
      return 'bg-purple-500 text-white';
    case 'Need to Repair':
      return 'bg-red-500 text-white';
    case 'Sold':
      return 'bg-blue-500 text-white';
  }
}

/** Muted pill used on the detail modal header. */
export function phoneStatusPillClass(status: PhoneStatus): string {
  switch (status) {
    case 'On Sale':
      return 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20';
    case 'Personal Use':
      return 'bg-purple-500/15 text-purple-400 border border-purple-500/20';
    case 'Need to Repair':
      return 'bg-red-500/15 text-red-400 border border-red-500/20';
    case 'Sold':
      return 'bg-blue-500/15 text-blue-400 border border-blue-500/20';
  }
}

/** Button state classes for status pickers. */
export function phoneStatusButtonClass(status: PhoneStatus, selected: boolean): string {
  return selected ? phoneStatusBadgeClass(status) : 'bg-white/5 text-white/40 hover:bg-white/10';
}
