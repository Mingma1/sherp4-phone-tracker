import type { ReactNode } from 'react';
import { TrendingUp, Wallet, Receipt, CalendarClock } from 'lucide-react';
import { formatNPR, type SalesSummary as Summary } from '../lib/money';

interface Props {
  summary: Summary;
}

export default function SalesSummary({ summary }: Props) {
  const profitUp = summary.netProfit >= 0;

  return (
    <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase font-black tracking-widest text-white/30">
            Net profit
          </p>
          <p
            className={`text-2xl sm:text-3xl font-black font-mono mt-1 ${
              profitUp ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {formatNPR(summary.netProfit)}
          </p>
        </div>
        <div
          className={`p-2.5 rounded-xl border ${
            profitUp
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : 'bg-red-500/10 border-red-500/20 text-red-400'
          }`}
        >
          <TrendingUp className={`w-5 h-5 ${profitUp ? '' : 'rotate-180'}`} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat icon={<Wallet className="w-3.5 h-3.5" />} label="Revenue" value={formatNPR(summary.revenue)} />
        <Stat icon={<Receipt className="w-3.5 h-3.5" />} label="Cost (buy + expenses)" value={formatNPR(summary.costBasis)} />
        <Stat icon={<Receipt className="w-3.5 h-3.5" />} label="Expenses included" value={formatNPR(summary.expenses)} />
        <Stat
          icon={<CalendarClock className="w-3.5 h-3.5" />}
          label="Average days to sell"
          value={summary.averageDays === null ? 'No dated sales' : `${summary.averageDays} days`}
        />
      </div>

      <p className="text-[10px] leading-relaxed text-white/30">
        Based on all {summary.soldCount} sold device{summary.soldCount === 1 ? '' : 's'}.
        {summary.datedCount < summary.soldCount && (
          <>
            {' '}Average days uses the {summary.datedCount} record{summary.datedCount === 1 ? '' : 's'} that
            have both a buy date and a sale date.
          </>
        )}
      </p>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="bg-black/30 border border-white/[0.05] rounded-xl p-3 min-w-0">
      <div className="flex items-center gap-1.5 text-white/25">
        {icon}
        <p className="text-[9px] uppercase font-bold tracking-wide truncate">{label}</p>
      </div>
      <p className="text-xs font-bold font-mono text-white/80 mt-1 truncate">{value}</p>
    </div>
  );
}
