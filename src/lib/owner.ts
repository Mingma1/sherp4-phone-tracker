/**
 * The single account allowed to use this app. Firestore rules enforce the
 * same address server-side; this copy only drives the friendly UI states
 * (wrong-account screen, authorized badging).
 */
export const OWNER_EMAIL = (
  (import.meta.env.VITE_OWNER_EMAIL as string | undefined) || 'msherpa621@gmail.com'
)
  .trim()
  .toLowerCase();

export function isOwnerEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === OWNER_EMAIL);
}
