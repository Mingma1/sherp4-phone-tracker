/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  History,
  Settings,
  Package,
  LogOut,
  Database,
  Upload,
  Download,
  AlertTriangle,
  ShieldAlert,
  Wallet,
  Clock3,
  Battery,
  DollarSign,
} from 'lucide-react';
import { Toaster, toast } from 'react-hot-toast';
import type { Phone, Expense, Part } from './types';
import PhoneCard from './components/PhoneCard';
import NavButton from './components/NavButton';
import ConfirmModal from './components/ConfirmModal';
import SalesSummary from './components/SalesSummary';
import PartsInventory from './components/PartsInventory';
import { useAuth } from './hooks/useAuth';
import { useFirebaseData } from './hooks/useFirebaseData';
import {
  db,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  writeBatch,
  deleteField,
  signIn,
  signOut,
} from './services/firebase';
import { chunk, compact, createBackup, parseBackup, type BackupPayload } from './lib/backup';
import { todayISO } from './lib/dates';
import { formatNPR, summarizeSales, summarizeStock, summarizeLoans, summarizeCommissions } from './lib/money';
import { OWNER_EMAIL, isOwnerEmail } from './lib/owner';
import { logWriteFailure } from './lib/firestoreErrors';

const AddPhoneModal = lazy(() => import('./components/AddPhoneModal'));
const PhoneDetailModal = lazy(() => import('./components/PhoneDetailModal'));
const ReceiptModal = lazy(() => import('./components/ReceiptModal'));

const toastStyle = {
  background: '#111',
  color: '#fff',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '1rem',
};

function phoneDocument(phone: Phone): Record<string, unknown> {
  const data = { ...phone } as Record<string, unknown>;
  delete data.id;
  return compact(data);
}

function expenseDocument(expense: Expense): Record<string, unknown> {
  const data = { ...expense } as Record<string, unknown>;
  delete data.id;
  return compact(data);
}

function partDocument(part: Part): Record<string, unknown> {
  const data = { ...part } as Record<string, unknown>;
  delete data.id;
  return compact(data);
}

export default function App() {
  const { currentUser, loading: authLoading } = useAuth();
  const {
    phones,
    expenses,
    parts,
    loading: dataLoading,
    error: dataError,
  } = useFirebaseData(currentUser);

  const loading = authLoading || dataLoading;

  const [activeTab, setActiveTab] = useState<'inventory' | 'history' | 'parts' | 'settings'>('inventory');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedPhone, setSelectedPhone] = useState<Phone | null>(null);
  const [receiptPhone, setReceiptPhone] = useState<Phone | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [restorePreview, setRestorePreview] = useState<BackupPayload | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [partSourcePhoneId, setPartSourcePhoneId] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  // Keep an open detail modal in sync with optimistic edits without letting a
  // background snapshot wipe the form the user is typing into.
  useEffect(() => {
    if (!selectedPhone) return;
    if (!phones.some((phone) => phone.id === selectedPhone.id)) {
      setSelectedPhone(null);
    }
  }, [phones, selectedPhone]);

  // Surface a SW update prompt when the deployed app has changed.
  useEffect(() => {
    const onUpdate = (event: CustomEvent) => {
      const { registration } = event.detail;
      setUpdateAvailable(true);
      void toast(
        'New version available — reload to apply',
        {
          icon: '🔄',
          duration: 6000,
        },
      );
      registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
    };
    window.addEventListener('sw-updated', onUpdate as EventListener);
    return () => window.removeEventListener('sw-updated', onUpdate as EventListener);
  }, []);

  const expensesByPhoneId = useMemo(() => {
    const map: Record<string, Expense[]> = {};
    expenses.forEach((expense) => {
      if (!expense || !expense.phoneId) return;
      if (!map[expense.phoneId]) map[expense.phoneId] = [];
      map[expense.phoneId].push(expense);
    });
    return map;
  }, [expenses]);

  const counts = useMemo(() => {
    let inStock = 0;
    let sold = 0;
    phones.forEach((phone) => {
      if (!phone) return;
      if (phone.status === 'Sold') sold += 1;
      else inStock += 1;
    });
    return { inStock, sold };
  }, [phones]);

  const salesSummary = useMemo(
    () => summarizeSales(phones, expensesByPhoneId),
    [phones, expensesByPhoneId],
  );

  const stockSummary = useMemo(
    () => summarizeStock(phones, expensesByPhoneId, todayISO()),
    [phones, expensesByPhoneId],
  );

  const loanSummary = useMemo(
    () => summarizeLoans(phones),
    [phones],
  );

  const commissionSummary = useMemo(
    () => summarizeCommissions(phones),
    [phones],
  );

  const filteredPhones = useMemo(() => {
    const query = searchQuery.trim();
    const lowerQuery = query.toLowerCase();

    return phones.filter((phone) => {
      const modelMatch = phone.model ? phone.model.toLowerCase().includes(lowerQuery) : false;
      const imeiMatch = phone.imei ? phone.imei.includes(query) : false;
      const matchesSearch = !query || modelMatch || imeiMatch;

      if (activeTab !== 'inventory') return matchesSearch;
      if (filterStatus === 'All') return matchesSearch;
      if (filterStatus === 'In Stock') return matchesSearch && phone.status !== 'Sold';
      return matchesSearch && phone.status === filterStatus;
    });
  }, [phones, searchQuery, filterStatus, activeTab]);

  const soldPhones = useMemo(
    () =>
      filteredPhones
        .filter((phone) => phone.status === 'Sold')
        .sort((a, b) => {
          const aKey = a.sellDate || new Date(a.createdAt).toISOString().slice(0, 10);
          const bKey = b.sellDate || new Date(b.createdAt).toISOString().slice(0, 10);
          return bKey.localeCompare(aKey);
        }),
    [filteredPhones],
  );

  const handleSavePhone = async (newPhone: Omit<Phone, 'id' | 'createdAt'>) => {
    const imei = (newPhone.imei || '').replace(/\s+/g, '').trim();
    if (imei && phones.some((phone) => (phone.imei || '').replace(/\s+/g, '').trim() === imei)) {
      throw new Error(`IMEI ${imei} is already in your inventory.`);
    }

    await addDoc(collection(db, 'phones'), {
      ...compact(newPhone as unknown as Record<string, unknown>),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handleAddExpense = async (expense: Omit<Expense, 'id'>) => {
    await addDoc(
      collection(db, 'expenses'),
      compact(expense as unknown as Record<string, unknown>),
    );
  };

  const handleDeleteExpense = async (id: string) => {
    await deleteDoc(doc(db, 'expenses', id));
  };

  const handleUpdatePhone = async (id: string, updates: Partial<Phone>) => {
    const payload: Record<string, unknown> = { updatedAt: Date.now() };
    for (const [key, value] of Object.entries(updates)) {
      payload[key] = value === undefined ? deleteField() : value;
    }

    await updateDoc(doc(db, 'phones', id), payload).catch((error) => {
      logWriteFailure('phone update', error, { phoneId: id, fields: Object.keys(payload).sort() });
      throw error;
    });

    setSelectedPhone((previous) => {
      if (!previous || previous.id !== id) return previous;
      const next = { ...previous } as Record<string, unknown>;
      for (const [key, value] of Object.entries(updates)) {
        if (value === undefined) delete next[key];
        else next[key] = value;
      }
      next.updatedAt = Date.now();
      return next as unknown as Phone;
    });
  };

  const handleRevertSale = async (id: string) => {
    await updateDoc(doc(db, 'phones', id), {
      status: 'In Stock',
      sellPrice: deleteField(),
      sellDate: deleteField(),
      sellLocation: deleteField(),
      buyerName: deleteField(),
      buyerNumber: deleteField(),
      updatedAt: Date.now(),
    });

    setSelectedPhone((previous) => {
      if (!previous || previous.id !== id) return previous;
      const next = { ...previous } as Record<string, unknown>;
      delete next.sellPrice;
      delete next.sellDate;
      delete next.sellLocation;
      delete next.buyerName;
      delete next.buyerNumber;
      next.status = 'In Stock';
      return next as unknown as Phone;
    });
  };

  const handleDeletePhone = async (id: string) => {
    const related = expenses.filter((expense) => expense.phoneId === id);
    for (const group of chunk<Expense>(related, 400)) {
      const batch = writeBatch(db);
      group.forEach((expense) => batch.delete(doc(db, 'expenses', expense.id)));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'phones', id));
    setSelectedPhone(null);
  };

  const handleAddPart = async (part: Omit<Part, 'id' | 'createdAt' | 'updatedAt'>) => {
    await addDoc(collection(db, 'parts'), {
      ...compact(part as unknown as Record<string, unknown>),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handleUpdatePart = async (id: string, updates: Partial<Part>) => {
    const payload: Record<string, unknown> = { updatedAt: Date.now() };
    for (const [key, value] of Object.entries(updates)) {
      payload[key] = value === undefined ? deleteField() : value;
    }
    await updateDoc(doc(db, 'parts', id), payload);
  };

  const handleDeletePart = async (id: string) => {
    await deleteDoc(doc(db, 'parts', id));
  };

  const handleAddPartFromPhone = (sourcePhoneId?: string) => {
    setPartSourcePhoneId(sourcePhoneId || null);
    setActiveTab('parts');
  };

  const handleDownloadBackup = () => {
    const backup = createBackup(phones, expenses, parts);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `sherp4_backup_${todayISO()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    toast.success('Backup downloaded');
  };

  const handleRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const payload = parseBackup(text);
      setRestorePreview(payload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not read this backup.');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const runRestore = async (payload: BackupPayload) => {
    setRestoreBusy(true);
    try {
      for (const group of chunk(payload.phones, 300)) {
        const batch = writeBatch(db);
        group.forEach((phone) => batch.set(doc(db, 'phones', phone.id), phoneDocument(phone)));
        await batch.commit();
      }
      for (const group of chunk(payload.expenses, 300)) {
        const batch = writeBatch(db);
        group.forEach((expense) =>
          batch.set(doc(db, 'expenses', expense.id), expenseDocument(expense)),
        );
        await batch.commit();
      }
      for (const group of chunk(payload.parts || [], 300)) {
        const batch = writeBatch(db);
        group.forEach((part) =>
          batch.set(doc(db, 'parts', part.id), partDocument(part)),
        );
        await batch.commit();
      }
      toast.success(
        `Restored ${payload.phones.length} device${payload.phones.length === 1 ? '' : 's'} and ${payload.expenses.length} expense${payload.expenses.length === 1 ? '' : 's'} and ${payload.parts?.length || 0} part${(payload.parts?.length || 0) === 1 ? '' : 's'}`,
      );
    } catch (err) {
      console.error('Restore failed:', err);
      toast.error('Restore stopped early. Check your connection and the backup file.');
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setSelectedPhone(null);
    setReceiptPhone(null);
    setActiveTab('inventory');
  };

  if (!authLoading && !currentUser) {
    return (
      <div className="relative min-h-screen bg-black flex flex-col items-center justify-center p-8 text-center text-white overflow-hidden">
        <Toaster position="top-center" toastOptions={{ style: toastStyle }} />
        <div className="relative z-10 flex flex-col items-center">
          <img
            src="/icons/icon-192.png"
            alt="SHERP4 Logo"
            className="w-16 h-16 rounded-2xl mb-6 object-cover shadow-lg shadow-white/5"
          />
          <h2 className="text-2xl font-black mb-2 tracking-tighter">Private Cloud Inventory</h2>
          <p className="text-white/40 text-sm mb-12 max-w-[300px] leading-relaxed">
            Sign in with the Google account that owns this inventory.
          </p>

          <button
            onClick={async () => {
              try {
                await signIn();
              } catch (err: unknown) {
                console.error('Google Sign In Error:', err);
                if (err instanceof Error) {
                  toast.error(
                    `Authentication failed: ${err.message}. Please check your popup blocker or network.`,
                  );
                } else {
                  toast.error('Authentication failed. Please check your browser popup blocker settings.');
                }
              }
            }}
            className="w-full max-w-[300px] py-4 bg-white/10 hover:bg-white/15 text-white font-black uppercase text-xs tracking-wider rounded-2xl transition-all cursor-pointer flex items-center justify-center gap-3 border border-white/10 shadow-xl"
          >
            <svg className="w-5 h-5 text-emerald-400" viewBox="0 0 24 24">
              <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>Sign In with Google</span>
          </button>

          <p className="text-[10px] text-white/25 mt-6">Owner account: {OWNER_EMAIL}</p>
        </div>
      </div>
    );
  }

  if (!authLoading && currentUser && !isOwnerEmail(currentUser.email)) {
    return (
      <div className="relative min-h-screen bg-black flex flex-col items-center justify-center p-8 text-center text-white">
        <Toaster position="top-center" toastOptions={{ style: toastStyle }} />
        <div className="p-4 bg-red-500/10 text-red-400 rounded-2xl border border-red-500/20 mb-6">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-black tracking-tight">This account is not authorized</h2>
        <p className="text-sm text-white/40 mt-3 max-w-sm leading-relaxed">
          {currentUser.email} cannot read or change this inventory. Sign in as {OWNER_EMAIL}.
        </p>
        <button
          onClick={handleSignOut}
          className="mt-8 px-6 py-3.5 bg-white/10 border border-white/10 rounded-xl font-black uppercase text-xs tracking-widest hover:bg-white/15 transition-colors"
        >
          Sign out
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-red-900/10 via-black to-black opacity-60" />
        <div className="relative z-10 flex flex-col items-center gap-6">
          <div className="relative w-16 h-16 flex items-center justify-center">
            <div className="absolute inset-0 border border-red-900/30 rounded-full" />
            <div className="absolute inset-0 border-t-2 border-red-600 rounded-full animate-spin" />
            <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
          </div>
          <div className="text-center space-y-2 flex flex-col items-center">
            <img src="/icons/icon-192.png" alt="SHERP4 Logo" className="w-12 h-12 rounded-xl object-cover mb-2" />
            <h2 className="text-xl font-serif text-white/90 tracking-widest">SHERP4</h2>
            <p className="text-red-500/70 font-bold tracking-[0.3em] text-[10px] uppercase">Loading inventory</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-black text-white font-sans selection:bg-emerald-500/30 overflow-x-hidden">
      {updateAvailable && (
        <div className="fixed top-0 left-0 right-0 z-[140] p-3 bg-emerald-500 text-black flex items-center justify-between gap-3 font-black text-[10px] uppercase tracking-wider">
          <div className="flex items-center gap-2">
            🔄 New version of SHERP4 available
          </div>
          <button
            onClick={() => window.location.reload()}
            className="px-2.5 py-1 bg-black text-white rounded-md hover:bg-emerald-900 transition-colors"
          >
            Reload now
          </button>
        </div>
      )}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-red-900/10 via-black to-black" />
        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
      </div>

      <Toaster position="top-center" toastOptions={{ style: toastStyle }} />

      <header className="px-4 sm:px-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-4 sticky top-0 bg-black/80 backdrop-blur-xl z-50 border-b border-white/5">
        <div className="max-w-5xl mx-auto">
          <div className="flex justify-between items-center">
            <div className="flex items-baseline gap-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-3 font-display">
                <img src="/icons/icon-192.png" alt="SHERP4 Logo" className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl object-cover" />
                SHERP4
                <span className="text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-md tracking-widest uppercase">
                  Private
                </span>
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleSignOut}
                className="p-2.5 bg-white/5 rounded-xl border border-white/10 text-white/40 hover:text-red-400 hover:border-red-500/20 hover:bg-red-500/10 transition-all cursor-pointer"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="px-4 h-10 bg-emerald-500 hover:bg-emerald-400 rounded-xl shadow-lg shadow-emerald-500/20 active:scale-95 transition-all flex items-center gap-2 cursor-pointer font-black text-black text-xs uppercase tracking-wider font-display"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Add Item</span>
              </button>
            </div>
          </div>

          <div className={`mt-4 relative group ${activeTab === 'settings' ? 'hidden' : ''}`}>
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-emerald-500 transition-colors" />
            <input
              id="searchQuery"
              name="searchQuery"
              type="text"
              placeholder="Search IMEI or Model..."
              className="w-full bg-white/[0.03] border border-white/10 rounded-xl py-2.5 pl-11 pr-4 text-sm font-medium focus:outline-none focus:border-emerald-500/40 focus:bg-white/[0.05] transition-all"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          {activeTab === 'inventory' && (
            <div className="flex gap-2 mt-4 overflow-x-auto scrollbar-hide pb-2">
              {['All', 'In Stock', 'Sold'].map((status) => (
                <button
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                    filterStatus === status
                      ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20'
                      : 'bg-white/5 text-white/50 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="relative z-10 px-3 sm:px-4 pb-28 max-w-5xl mx-auto">
        {dataError && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-red-300">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <p className="text-xs leading-relaxed">{dataError}</p>
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-base font-bold uppercase tracking-wider text-white/60 flex items-center gap-2">
                <Package className="w-5 h-5 text-emerald-500" />
                Active Stock
              </h2>
              <span className="text-sm font-mono bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full border border-emerald-500/20">
                {counts.inStock} Items
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white/[0.03] border border-white/10 rounded-xl px-4 py-3">
                <div className="flex items-center gap-1.5 text-white/25">
                  <Wallet className="w-3.5 h-3.5" />
                  <p className="text-[9px] uppercase font-bold tracking-wide">Capital in stock</p>
                </div>
                <p className="text-sm font-black font-mono text-emerald-400 mt-1">{formatNPR(stockSummary.capital)}</p>
              </div>
              <div className="bg-white/[0.03] border border-white/10 rounded-xl px-4 py-3">
                <div className="flex items-center gap-1.5 text-white/25">
                  <Clock3 className="w-3.5 h-3.5" />
                  <p className="text-[9px] uppercase font-bold tracking-wide">Oldest device</p>
                </div>
                <p className="text-sm font-black font-mono text-amber-400 mt-1">
                  {stockSummary.oldestDays === null ? 'No date' : `${stockSummary.oldestDays} days`}
                </p>
              </div>
            </div>

            {filteredPhones.filter((phone) => phone.status !== 'Sold').length === 0 ? (
              <EmptyState
                title="No devices in stock"
                message="Add a purchase to start tracking its cost and profit."
                action={() => setIsAddModalOpen(true)}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {filteredPhones
                  .filter((phone) => phone.status !== 'Sold')
                  .map((phone) => (
                    <PhoneCard
                      key={phone.id}
                      phone={phone}
                      expenses={expensesByPhoneId[phone.id] || []}
                      onClick={() => setSelectedPhone(phone)}
                    />
                  ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-base font-bold uppercase tracking-wider text-white/60 flex items-center gap-2">
                <History className="w-5 h-5 text-blue-500" />
                Sale History
              </h2>
              <span className="text-sm font-mono bg-blue-500/10 text-blue-400 px-3 py-1 rounded-full border border-blue-500/20">
                {counts.sold} Items
              </span>
            </div>

            <SalesSummary summary={salesSummary} />

            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between px-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white/60 flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-amber-400" />
                  Mother's Loan & Commission
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white/[0.02] border border-white/10 rounded-xl p-3">
                  <p className="text-[9px] uppercase font-bold text-amber-300/70 mb-1">
                    Loans Outstanding
                  </p>
                  <p className="text-lg font-bold font-mono text-red-400">
                    {formatNPR(loanSummary.outstanding)}
                  </p>
                  <p className="text-[8px] text-white/30 mt-1">
                    {loanSummary.paidCount}/{loanSummary.count} paid
                  </p>
                </div>
                <div className="bg-white/[0.02] border border-white/10 rounded-xl p-3">
                  <p className="text-[9px] uppercase font-bold text-amber-300/70 mb-1">
                    Commission Owed
                  </p>
                  <p className="text-lg font-bold font-mono text-red-400">
                    {formatNPR(commissionSummary.outstanding)}
                  </p>
                  <p className="text-[8px] text-white/30 mt-1">
                    {commissionSummary.paidCount}/{commissionSummary.count} paid
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-2">
                <div className="bg-white/[0.02] border border-white/10 rounded-xl p-3">
                  <p className="text-[9px] uppercase font-bold text-emerald-300/70 mb-1">
                    Total Loaned
                  </p>
                  <p className="text-lg font-bold font-mono text-emerald-400">
                    {formatNPR(loanSummary.totalLoaned)}
                  </p>
                </div>
                <div className="bg-white/[0.02] border border-white/10 rounded-xl p-3">
                  <p className="text-[9px] uppercase font-bold text-emerald-300/70 mb-1">
                    Total Commission
                  </p>
                  <p className="text-lg font-bold font-mono text-emerald-400">
                    {formatNPR(commissionSummary.totalCommission)}
                  </p>
                </div>
              </div>
            </div>

            {soldPhones.length === 0 ? (
              <EmptyState
                title="No sales recorded"
                message="Mark a device as sold and its net profit will appear here."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {soldPhones.map((phone) => (
                  <PhoneCard
                    key={phone.id}
                    phone={phone}
                    expenses={expensesByPhoneId[phone.id] || []}
                    onClick={() => setSelectedPhone(phone)}
                    mode="sold"
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'parts' && (
          <PartsInventory
            parts={parts}
            initialSourcePhoneId={partSourcePhoneId}
            onAutoClose={() => setPartSourcePhoneId(null)}
          />
        )}

        {activeTab === 'settings' && (
          <div className="mt-8 space-y-8 max-w-xl mx-auto">
            <h2 className="text-lg font-bold uppercase tracking-wider text-white/60 px-2">System Configuration</h2>

            <div className="bg-white/[0.03] border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-5">
              <div className="flex items-center gap-4 border-b border-white/5 pb-5">
                <div className="p-3 bg-blue-500/10 text-blue-400 rounded-2xl border border-blue-500/20">
                  <Database className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">Inventory Backup</h3>
                  <p className="text-xs text-white/40">Download a full snapshot, or restore one you saved earlier.</p>
                </div>
              </div>

              <button
                onClick={handleDownloadBackup}
                className="w-full py-4 bg-white/10 hover:bg-white/15 text-white font-black uppercase text-xs tracking-wider rounded-2xl transition-all cursor-pointer flex items-center justify-center gap-2 border border-white/10"
              >
                <Download className="w-4 h-4" /> Download JSON Backup
              </button>

              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => handleRestoreFile(event.target.files?.[0])}
              />
              <button
                onClick={() => restoreInputRef.current?.click()}
                disabled={restoreBusy}
                className="w-full py-4 bg-white/5 hover:bg-white/10 text-white/80 font-black uppercase text-xs tracking-wider rounded-2xl transition-all cursor-pointer flex items-center justify-center gap-2 border border-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Upload className="w-4 h-4" /> {restoreBusy ? 'Restoring…' : 'Restore From Backup'}
              </button>

              <p className="text-[10px] leading-relaxed text-white/30">
                Restore keeps the original document IDs, so expenses stay linked to their devices.
                Matching records are overwritten; other records are left alone.
              </p>
            </div>

            <div className="bg-red-500/5 border border-red-500/10 p-6 sm:p-8 rounded-[2rem] space-y-5 text-center">
              <div className="border-b border-red-500/10 pb-5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-red-400 mb-1">Security & Cloud Access</h3>
                <p className="text-xs text-white/40 max-w-sm mx-auto leading-relaxed">
                  Only the owner account can read or write this inventory.
                </p>
              </div>

              {currentUser && (
                <div className="flex items-center justify-between bg-black/50 p-4 rounded-2xl border border-white/5">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center font-black text-black text-xs">
                      {currentUser.email?.[0].toUpperCase()}
                    </div>
                    <div className="text-left font-sans">
                      <p className="text-xs font-bold text-white">{currentUser.email}</p>
                      <p className="text-[9px] uppercase tracking-wider text-emerald-400 font-black">Authorized owner session</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setLogoutConfirmOpen(true)}
                    className="text-[10px] font-black uppercase text-red-500/60 hover:text-red-500 transition-colors cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <Suspense fallback={null}>
        {isAddModalOpen && (
          <AddPhoneModal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            onSave={handleSavePhone}
            existingPhones={phones}
          />
        )}
        {selectedPhone && (
          <PhoneDetailModal
            phone={selectedPhone}
            expenses={expensesByPhoneId[selectedPhone.id] || []}
            allPhones={phones}
            onClose={() => setSelectedPhone(null)}
            onUpdate={handleUpdatePhone}
            onDelete={handleDeletePhone}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
            onRevertSale={handleRevertSale}
            onShowReceipt={setReceiptPhone}
            onAddPart={handleAddPartFromPhone}
          />
        )}
        {receiptPhone && (
          <ReceiptModal phone={receiptPhone} onClose={() => setReceiptPhone(null)} />
        )}
      </Suspense>

      <ConfirmModal
        isOpen={logoutConfirmOpen}
        title="Sign Out"
        message="Are you sure you want to sign out from your cloud session?"
        confirmText="Sign Out"
        isDestructive={true}
        onConfirm={async () => {
          await handleSignOut();
          setLogoutConfirmOpen(false);
          toast.success('Signed out successfully');
        }}
        onCancel={() => setLogoutConfirmOpen(false)}
      />

      <ConfirmModal
        isOpen={Boolean(restorePreview)}
        title="Restore backup"
        message={
          restorePreview
            ? `This will write ${restorePreview.phones.length} device(s) and ${restorePreview.expenses.length} expense(s). Records with the same IDs will be overwritten.`
            : ''
        }
        confirmText="Restore"
        isDestructive={true}
        onConfirm={() => {
          const preview = restorePreview;
          setRestorePreview(null);
          if (preview) void runRestore(preview);
        }}
        onCancel={() => setRestorePreview(null)}
      />

      <nav className="fixed bottom-0 left-0 right-0 bg-black/90 backdrop-blur-xl border-t border-white/5 px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] z-[60]">
        <div className="flex justify-around items-center max-w-sm mx-auto">
          <NavButton
            active={activeTab === 'inventory'}
            onClick={() => setActiveTab('inventory')}
            icon={<Package className="w-5 h-5" />}
            label="Stock"
          />
          <NavButton
            active={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            icon={<History className="w-5 h-5" />}
            label="History"
          />
          <NavButton
            active={activeTab === 'settings'}
            onClick={() => setActiveTab('settings')}
            icon={<Settings className="w-5 h-5" />}
            label="Settings"
          />
          <NavButton
            active={activeTab === 'parts'}
            onClick={() => setActiveTab('parts')}
            icon={<Battery className="w-5 h-5" />}
            label="Parts"
          />
        </div>
      </nav>
    </div>
  );
}

function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: () => void;
}) {
  return (
    <div className="border border-dashed border-white/10 rounded-2xl p-10 flex flex-col items-center text-center">
      <Package className="w-8 h-8 text-white/10 mb-3" />
      <p className="text-sm font-bold text-white/60">{title}</p>
      <p className="text-xs text-white/30 mt-1 max-w-xs leading-relaxed">{message}</p>
      {action && (
        <button
          onClick={action}
          className="mt-5 px-4 py-2.5 bg-emerald-500 text-black rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-emerald-400 transition-colors"
        >
          Add device
        </button>
      )}
    </div>
  );
}
