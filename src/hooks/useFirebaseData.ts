import { useState, useEffect } from 'react';
import { db, collection, onSnapshot, query, orderBy } from '../services/firebase';
import { normalizePhoneStatus } from '../lib/status';
import type { Phone, Expense, Part } from '../types';
import type { User } from '../services/firebase';

export function useFirebaseData(currentUser: User | null) {
  const [phones, setPhones] = useState<Phone[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Never keep the previous account's data on screen after a sign-out or
    // account switch. Clearing here is what makes that guarantee, because
    // Firestore's local cache is shared between sessions in the same browser.
    setPhones([]);
    setExpenses([]);
    setParts([]);
    setError(null);

    if (!currentUser) {
      setLoading(false);
      return;
    }

    setLoading(true);
    let unsubscribePhones: (() => void) | undefined;
    let unsubscribeExpenses: (() => void) | undefined;
    let unsubscribeParts: (() => void) | undefined;
    let active = true;
    let phonesReady = false;
    let expensesReady = false;
    let partsReady = false;

    const markReady = (source: 'phones' | 'expenses' | 'parts') => {
      if (source === 'phones') phonesReady = true;
      else if (source === 'expenses') expensesReady = true;
      else partsReady = true;
      if (phonesReady && expensesReady && partsReady) setLoading(false);
    };

    try {
      const phonesQuery = query(collection(db, 'phones'), orderBy('createdAt', 'desc'));
      unsubscribePhones = onSnapshot(
        phonesQuery,
        (snapshot) => {
          if (!active) return;
          const data = snapshot.docs.map((doc) => {
            const phone = {
              id: doc.id,
              ...doc.data(),
            } as Phone;
            // Documents saved before 'In Stock' was renamed read as 'On Sale'.
            return {
              ...phone,
              status: normalizePhoneStatus(phone.status) ?? phone.status,
            };
          }) as Phone[];
          setPhones(data);
          markReady('phones');
        },
        (err) => {
          if (!active) return;
          console.error('Firestore phones error:', err);
          setError(
            err.code === 'permission-denied'
              ? 'This account is not allowed to read the inventory.'
              : 'Could not load inventory. Check your connection and try again.',
          );
          markReady('phones');
        },
      );

      const expensesQuery = query(collection(db, 'expenses'), orderBy('date', 'desc'));
      unsubscribeExpenses = onSnapshot(
        expensesQuery,
        (snapshot) => {
          if (!active) return;
          const data = snapshot.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          })) as Expense[];
          setExpenses(data);
          markReady('expenses');
        },
        (err) => {
          if (!active) return;
          console.error('Firestore expenses error:', err);
          setError('Could not load expenses. Check your connection and try again.');
          markReady('expenses');
        },
      );

      const partsQuery = query(collection(db, 'parts'), orderBy('createdAt', 'desc'));
      unsubscribeParts = onSnapshot(
        partsQuery,
        (snapshot) => {
          if (!active) return;
          const data = snapshot.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          })) as Part[];
          setParts(data);
          markReady('parts');
        },
        (err) => {
          if (!active) return;
          console.error('Firestore parts error:', err);
          setError('Could not load parts. Check your connection and try again.');
          markReady('parts');
        },
      );
    } catch (err) {
      console.error('Error setting up listeners:', err);
      setError('Could not start the live data connection.');
      setLoading(false);
    }

    // Never leave the app stuck on the loading screen if a snapshot is slow
    // to arrive (for example, a brand-new account with no data).
    const fallback = setTimeout(() => {
      if (active) setLoading(false);
    }, 8000);

    return () => {
      active = false;
      clearTimeout(fallback);
      if (unsubscribePhones) unsubscribePhones();
      if (unsubscribeExpenses) unsubscribeExpenses();
      if (unsubscribeParts) unsubscribeParts();
    };
  }, [currentUser]);

  return { phones, expenses, parts, loading, error };
}
