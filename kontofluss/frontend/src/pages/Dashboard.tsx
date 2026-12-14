import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  OctagonExclamationPoint,
  RefreshCw,
  Repeat,
  ShieldCheck,
  TriangleExclamationPoint,
  Wallet,
  type LucideIcon
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Donut, DonutLegend } from '../components/charts/Donut';
import { SettingsButton } from '../components/layout/PageHeader';
import { useTanDaysLeft } from '../components/layout/TanBanner';
import { PullToRefresh } from '../components/PullToRefresh';
import { TransactionList } from '../components/tx/TransactionList';
import { Amount } from '../components/ui/Amount';
import { Aurora } from '../components/ui/Aurora';
import { Skeleton, SkeletonRow } from '../components/ui/Skeleton';
import { VirtualCard } from '../components/VirtualCard';
import { actions, useStore } from '../data/store';
import { useCategoryName, useToday } from '../hooks/useData';
import { useIsDesktop } from '../hooks/useMediaQuery';
import {
  formatAgo,
  formatDate,
  formatEuro,
  formatPercent,
  formatRelativeDays,
  greeting,
  monthName,
  parseLocal,
  weekdayLong,
  MONTHS_LONG,
  daysBetween,
  daysInMonth
} from '../lib/format';
import { budgetStates, byCategory, compareWithPreviousMonth, inRange, monthToDate, sumIncome } from '../lib/stats';
import type { CategoryId } from '../lib/types';

export default function Dashboard() {
  const data = useStore((s) => s.data);
  const ready = useStore((s) => s.status === 'ready');
  const today = useToday();
  const nameOf = useCategoryName();
  const tanDays = useTanDaysLeft();
  const [selected, setSelected] = useState<CategoryId | null>(null);
  const desktop = useIsDesktop();

  const view = useMemo(() => {
    if (!data) return null;
    const txs = data.transactions;
    const month = txs.filter((t) => inRange(t, monthToDate(today)));
    const slices = byCategory(month);
    const budgets = budgetStates(txs, data.budgets, today);
    const cmp = compareWithPreviousMonth(txs, today);
    const salary = txs.find((t) => t.merchant === 'Gehalt');
    return { month, slices, budgets, cmp, salary, income: sumIncome(month) };
  }, [data, today]);

  if (!ready || !data || !view) return <DashboardSkeleton />;

  const recent = (selected ? view.month.filter((t) => t.category === selected) : data.transactions).slice(0, 5);
  const liga = data.accounts.find((a) => a.id === 'liga');

  // Hinweise: TAN, Abos in den nächsten 3 Tagen, Budgets ab 80 %
  const hints: Hint[] = [];
  if (tanDays !== null && tanDays <= 7) {
    hints.push({
      id: 'tan',
      tone: 'warn',
      icon: ShieldCheck,
      title: tanDays <= 0 ? 'Bankzugang läuft heute ab' : `Bankzugang läuft in ${tanDays} ${tanDays === 1 ? 'Tag' : 'Tagen'} ab`,
      text: 'Freigabe in SecureGo plus erneuern',
      onClick: () => actions.openSheet({ type: 'tan' })
    });
  }
  for (const s of data.subscriptions) {
    const d = daysBetween(today, parseLocal(s.nextDate));
    if (d >= 0 && d <= 3)
      hints.push({
        id: s.id,
        tone: 'info',
        icon: Repeat,
        title: `Abo ${s.merchant} wird ${formatRelativeDays(parseLocal(s.nextDate), today)} abgebucht`,
        text: `${formatEuro(s.amount)} · ${formatDate(parseLocal(s.nextDate))}`,
        to: '/abos'
      });
  }
  for (const b of view.budgets.categories) {
    if (b.budget <= 0 || b.level === 'ok' || b.id === 'total') continue;
    hints.push(
      b.level === 'ueber'
        ? {
            id: `b-${b.id}`,
            tone: 'danger',
            icon: OctagonExclamationPoint,
            title: `Budget ${nameOf(b.id)} überschritten`,
            text: `${formatEuro(b.spent - b.budget)} über dem Limit von ${formatEuro(b.budget, { round: true })}`,
            to: '/budgets'
          }
        : {
            id: `b-${b.id}`,
            tone: 'warn',
            icon: TriangleExclamationPoint,
            title: `Budget ${nameOf(b.id)} zu ${formatPercent(b.ratio)} erreicht`,
            text: `Noch ${formatEuro(b.budget - b.spent)} bis zum Limit`,
            to: '/budgets'
          }
    );
  }

  const less = view.cmp.delta < 0;

  return (
    <PullToRefresh onRefresh={actions.sync}>
      {/* Kopf mit Aurora-Verlauf */}
      <div className="relative -mx-4 px-4 pb-2 sm:-mx-6 sm:px-6">
        <div className="pointer-events-none absolute inset-x-0 -top-24 h-[30rem]" aria-hidden="true">
          <Aurora />
        </div>
        <header className="relative flex items-center justify-between gap-3 pt-4 pb-5 lg:pt-8">
          <div>
            <p className="text-sm font-medium text-muted">
              {weekdayLong(today)}, {today.getDate()}. {MONTHS_LONG[today.getMonth()]}
            </p>
            <h1 className="text-[1.85rem] leading-tight font-bold tracking-tight">{greeting(today)}</h1>
          </div>
          <div className="flex items-center gap-2">
            <SyncPill lastSync={liga?.lastSync} />
            <SettingsButton />
          </div>
        </header>

        <div className="relative grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-center lg:gap-10">
          <VirtualCard monthLabel={monthName(today)} spent={view.budgets.total.spent} budget={data.budgets.total} />
          <div className="space-y-3 lg:self-start">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="mx-auto flex w-fit items-center gap-2 rounded-full border border-line bg-surface/70 px-3.5 py-2 text-sm backdrop-blur lg:mx-0"
            >
              <span className={`grid size-5 place-items-center rounded-full ${less ? 'bg-accent/15 text-accent-ink' : 'bg-warn/15 text-warn-ink'}`}>
                {less ? <ArrowDown size={13} strokeWidth={2.6} /> : <ArrowUp size={13} strokeWidth={2.6} />}
              </span>
              <span className="whitespace-nowrap">
                <span className="num font-semibold">{formatPercent(Math.abs(view.cmp.delta))}</span> {less ? 'weniger' : 'mehr'} als im{' '}
                {monthName(view.cmp.previousMonth)}
              </span>
              <span className="num text-xs whitespace-nowrap text-subtle" title="Verglichen wird derselbe Zeitraum im Vormonat">
                1.–{Math.min(today.getDate(), daysInMonth(view.cmp.previousMonth))}.
              </span>
            </motion.div>
            {desktop && hints.length > 0 && <Hints hints={hints} />}
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        <div className="space-y-4">
          {!desktop && hints.length > 0 && <Hints hints={hints} />}
          <section className="card @container p-4 sm:p-5" aria-labelledby="dash-cat">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="dash-cat" className="text-[15px] font-semibold tracking-tight">
                Nach Kategorie
              </h2>
              <span className="text-xs text-muted">{monthName(today)}</span>
            </div>
            <div className="grid grid-cols-1 items-center gap-4 @[34rem]:grid-cols-[auto_minmax(0,1fr)]">
              <Donut slices={view.slices} total={view.budgets.total.spent} selected={selected} onSelect={setSelected} nameOf={nameOf} />
              <DonutLegend slices={view.slices} selected={selected} onSelect={setSelected} nameOf={nameOf} />
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="card p-2 sm:p-3" aria-labelledby="dash-recent">
            <div className="flex items-center justify-between px-2 pt-2 pb-2">
              <h2 id="dash-recent" className="text-[15px] font-semibold tracking-tight">
                {selected ? `Letzte · ${nameOf(selected)}` : 'Letzte Umsätze'}
              </h2>
              <div className="flex items-center gap-3">
                {selected && (
                  <button type="button" onClick={() => setSelected(null)} className="text-xs font-medium text-muted hover:text-fg">
                    Filter aufheben
                  </button>
                )}
                <Link to={selected ? `/umsaetze?kategorie=${selected}` : '/umsaetze'} className="flex items-center text-sm font-medium text-accent-ink">
                  Alle <ChevronRight size={16} />
                </Link>
              </div>
            </div>
            {recent.length ? (
              <TransactionList key={selected ?? 'all'} items={recent} layoutPrefix="dash" />
            ) : (
              <p className="px-3 py-6 text-center text-sm text-muted">Noch keine Umsätze in dieser Kategorie.</p>
            )}
          </section>
          <IncomeCard income={view.income} salary={view.salary} monthLabel={monthName(today)} />
        </div>
      </div>
    </PullToRefresh>
  );
}

// ------------------------------------------------------------ Teile

function SyncPill({ lastSync }: { lastSync?: string }) {
  const syncing = useStore((s) => s.syncing);
  const today = useToday();
  return (
    <button
      type="button"
      onClick={() => actions.sync()}
      disabled={syncing}
      className="glass flex h-10 items-center gap-2 rounded-full px-3.5 text-xs font-medium text-muted transition-colors hover:text-fg"
      aria-label="Jetzt synchronisieren"
    >
      <RefreshCw size={14} className={syncing ? 'animate-[kf-spin_0.9s_linear_infinite] text-accent' : ''} />
      <span className="hidden sm:inline">{syncing ? 'Synchronisiere …' : lastSync ? formatAgo(parseLocal(lastSync), today) : 'Sync'}</span>
    </button>
  );
}

interface Hint {
  id: string;
  tone: 'info' | 'warn' | 'danger';
  icon: LucideIcon;
  title: string;
  text: string;
  to?: string;
  onClick?: () => void;
}

const TONE = {
  info: 'bg-[color-mix(in_oklab,var(--cat-abos)_16%,transparent)] text-[var(--cat-abos)]',
  warn: 'bg-warn/15 text-warn-ink',
  danger: 'bg-danger/15 text-danger-ink'
};

function Hints({ hints }: { hints: Hint[] }) {
  return (
    <section className="card p-2" aria-labelledby="dash-hints">
      <h2 id="dash-hints" className="px-3 pt-2.5 pb-1 text-[15px] font-semibold tracking-tight">
        Hinweise
      </h2>
      <ul>
        {hints.map((h, i) => {
          const Icon = h.icon;
          const inner = (
            <>
              <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${TONE[h.tone]}`}>
                <Icon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{h.title}</span>
                <span className="num block truncate text-xs text-muted">{h.text}</span>
              </span>
              <ChevronRight size={16} className="text-subtle" />
            </>
          );
          const cls = 'flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors hover:bg-surface-2';
          return (
            <motion.li key={h.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.06 }}>
              {h.to ? (
                <Link to={h.to} className={cls}>
                  {inner}
                </Link>
              ) : (
                <button type="button" onClick={h.onClick} className={cls}>
                  {inner}
                </button>
              )}
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}

function IncomeCard({ income, salary, monthLabel }: { income: number; salary?: { date: string; amount: number }; monthLabel: string }) {
  return (
    <section className="card flex items-center gap-4 p-4" aria-label="Einnahmen">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent-ink">
        <Wallet size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted">Einnahmen im {monthLabel}</p>
        <Amount cents={income} sign="always" className="text-lg font-bold text-accent-ink" />
        {salary && (
          <p className="num text-xs text-subtle">
            Letztes Gehalt {formatDate(parseLocal(salary.date))} · {formatEuro(salary.amount)}
          </p>
        )}
      </div>
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Lade Übersicht">
      <div className="flex items-center justify-between pt-4 pb-5 lg:pt-8">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Skeleton className="size-10 !rounded-full" />
      </div>
      <Skeleton className="mx-auto aspect-[1.586] w-full max-w-[420px] !rounded-[24px] lg:mx-0" />
      <Skeleton className="mx-auto mt-4 h-9 w-64 !rounded-full lg:mx-0" />
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="card flex items-center gap-5 p-5">
          <Skeleton className="size-44 !rounded-full" />
          <div className="flex-1 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-3.5 w-full" />
            ))}
          </div>
        </div>
        <div className="card p-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <SkeletonRow key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
