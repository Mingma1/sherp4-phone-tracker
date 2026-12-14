import { Printer, X } from 'lucide-react';
import { formatDate, daysBetween } from '../lib/dates';
import { formatNPR } from '../lib/money';
import type { Phone } from '../types';

interface ReceiptModalProps {
  phone: Phone | null;
  onClose: () => void;
}

/**
 * A simple private-sale receipt. It intentionally shows only customer-facing
 * facts — never purchase cost, expenses, or profit.
 */
export default function ReceiptModal({ phone, onClose }: ReceiptModalProps) {
  if (!phone) return null;

  const heldDays =
    phone.buyDate && phone.sellDate ? daysBetween(phone.buyDate, phone.sellDate) : null;
  const receiptNo = `${phone.id.slice(0, 6).toUpperCase()}-${(phone.sellDate || '').replace(/-/g, '')}`;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md my-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div id="receipt-print" className="bg-white text-black rounded-2xl p-7 shadow-2xl">
          <div className="flex items-start justify-between border-b border-black/10 pb-4">
            <div>
              <h2 className="text-xl font-black tracking-tight">SHERP4</h2>
              <p className="text-[10px] uppercase tracking-widest text-black/50 mt-0.5">
                Private phone sale receipt
              </p>
            </div>
            <div className="text-right">
              <p className="text-[9px] uppercase tracking-widest text-black/40">Receipt</p>
              <p className="text-[11px] font-mono font-bold">{receiptNo}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 py-5 border-b border-black/10 text-[11px]">
            <Line label="Sale date" value={formatDate(phone.sellDate)} />
            <Line label="Buyer" value={phone.buyerName || '—'} />
            <Line label="Contact" value={phone.buyerNumber || '—'} />
            <Line label="Place" value={phone.sellLocation || '—'} />
          </div>

          <div className="py-5 border-b border-black/10 space-y-2">
            <p className="text-[9px] uppercase tracking-widest text-black/40">Device</p>
            <p className="text-base font-bold leading-tight">
              {phone.model}
              {phone.storageCapacity ? ` · ${phone.storageCapacity}` : ''}
              {phone.color ? ` · ${phone.color}` : ''}
            </p>
            <p className="text-[11px] font-mono text-black/60">IMEI: {phone.imei}</p>
            {phone.serialNumber && (
              <p className="text-[11px] font-mono text-black/60">Serial: {phone.serialNumber}</p>
            )}
            {heldDays !== null && heldDays >= 0 && (
              <p className="text-[10px] text-black/40">Checked and held for {heldDays} days before sale.</p>
            )}
          </div>

          <div className="flex items-end justify-between py-5">
            <div>
              <p className="text-[9px] uppercase tracking-widest text-black/40">Amount paid</p>
              <p className="text-2xl font-black font-mono">{formatNPR(phone.sellPrice || 0)}</p>
            </div>
            <p className="text-[9px] uppercase tracking-widest text-black/40">NPR</p>
          </div>

          <div className="border-t border-black/10 pt-4 space-y-1">
            <p className="text-[10px] text-black/50">
              Sold as inspected. No warranty is implied unless written separately.
            </p>
            <p className="text-[10px] text-black/50">Thank you for your purchase.</p>
          </div>
        </div>

        <div className="no-print flex gap-3 mt-4">
          <button
            onClick={onClose}
            className="flex-1 py-3.5 bg-white/10 border border-white/10 rounded-xl font-bold uppercase text-[10px] tracking-widest text-white hover:bg-white/15 transition-colors flex items-center justify-center gap-2"
          >
            <X className="w-3.5 h-3.5" /> Close
          </button>
          <button
            onClick={() => window.print()}
            className="flex-[2] py-3.5 bg-emerald-500 text-black rounded-xl font-bold uppercase text-[10px] tracking-widest hover:bg-emerald-400 transition-colors flex items-center justify-center gap-2"
          >
            <Printer className="w-3.5 h-3.5" /> Print receipt
          </button>
        </div>
      </div>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] uppercase tracking-widest text-black/40">{label}</p>
      <p className="font-semibold truncate">{value}</p>
    </div>
  );
}
