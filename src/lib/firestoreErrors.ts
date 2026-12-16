/**
 * Firestore failures reach the UI as `FirebaseError` objects whose `code` is
 * far more useful than the message. A permission problem, an offline client
 * and a deleted document all used to surface as one vague toast; these helpers
 * keep the distinction visible and log the details once for troubleshooting.
 */

type FirebaseLikeError = {
  code?: string;
  message?: string;
};

export function firestoreErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const code = (error as FirebaseLikeError).code;
  return typeof code === 'string' ? code : undefined;
}

export function firestoreErrorMessage(error: unknown, fallback: string): string {
  const code = firestoreErrorCode(error);

  switch (code) {
    case 'permission-denied':
      return 'Firestore denied this save (permission-denied).';
    case 'unavailable':
      return 'Could not reach Firestore. Check the connection and try again.';
    case 'not-found':
      return 'That record no longer exists on the server.';
    case 'resource-exhausted':
      return 'Firestore is temporarily out of quota. Try again shortly.';
    case 'failed-precondition':
      return 'Firestore needs an index before this query can run.';
    default:
      break;
  }

  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** One-line console record so a failing write can be diagnosed from a screenshot. */
export function logWriteFailure(operation: string, error: unknown, context: Record<string, unknown>) {
  const code = firestoreErrorCode(error);
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[firestore] ${operation} failed`, { code, message, ...context });
}
