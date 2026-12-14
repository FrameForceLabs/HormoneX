import { motion } from 'motion/react';
import { OctagonExclamationPoint, Plus, TriangleExclamationPoint } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader, SectionTitle } from '../components/layout/PageHeader';
import { Amount } from '../components/ui/Amount';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { ProgressRing } from '../components/ui/ProgressRing';
import { SaveButton } from '../components/ui/SaveButton';
import { Sheet } from '../components/ui/Sheet';
import { Skeleton } from '../components/ui/Skeleton';
import { actions, useStore } from '../data/store';
import { useCategoryName, useToday, useTransactions } from '../hooks/useData';
import { daysInMonth, formatEuro, formatPercent, monthName } from '../lib/format';
import { budgetStates, type BudgetState } from '../lib/stats';
import type { CategoryId } from '../lib/types';

export default function Budgets() {
  const ready = useStore((s) => s.status === 'ready');
  const budgets = useStore((s) => s.data?.budgets);
  const txs = useTransactions();
  const today = useToday();
  const nameOf = useCategoryName();
  const [editing, setEditing] = useState<CategoryId | 'total' | null>(null);

  const states = useMemo(() => (budgets ? budgetStates(txs, budgets, today) : null), [txs, budgets, today]);

  if (!ready || !states || !budgets) {
    return (
      <div aria-busy="true">
        <PageHeader title="Budgets" />
        <Skeleton className="h-56 !rounded-[22px]" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 !rounded-[22px]" />
          ))}
        </div>
      </div>
    );
  }

  const t = states.total;
  const daysLeft = daysInMonth(today) - today.getDate() + 1;
  const perDay = Math.max(0, t.budget - t.spent) / daysLeft;
  const withBudget = states.categories.filter((c) => c.budget > 0);
  const without = states.categories.filter((c) => c.budget === 0);

  return (
    <div>
      <PageHeader title="Budgets" subtitle={`${monthName(today)} ${today.getFullYear()}`} />

      <section className="card flex flex-col items-center gap-5 p-5 sm:flex-row sm:p-6" aria-labelledby="b-total">
        <ProgressRing ratio={t.ratio} size={168} stroke={14} label={`Gesamtbudget zu ${formatPercent(t.ratio)} verbraucht`}>
          <div className="text-center">
            <p className="num text-3xl font-bold tracking-tight">{formatPercent(t.ratio)}</p>
            <p className="text-xs text-muted">verbraucht</p>
          </div>
        </ProgressRing>
        <div className="w-full flex-1 text-center sm:text-left">
          <h2 id="b-total" className="text-sm font-medium text-muted">
            Gesamtbudget
          </h2>
          <p className="mt-1 text-2xl font-bold tracking-tight">
            <Amount cents={t.spent} /> <span className="num text-base font-medium text-muted">von {formatEuro(t.budget, { round: true })}</span>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-2xl bg-surface-2/70 px-3 py-2.5">
              <p className="text-xs text-muted">{t.spent > t.budget ? 'Überschritten' : 'Noch übrig'}</p>
              <p className={`num font-semibold ${t.spent > t.budget ? 'text-danger-ink' : 'text-accent-ink'}`}>{formatEuro(Math.abs(t.budget - t.spent))}</p>
            </div>
            <div className="rounded-2xl bg-surface-2/70 px-3 py-2.5">
              <p className="text-xs text-muted">Pro Tag ({daysLeft} Tage)</p>
              <p className="num font-semibold">{formatEuro(Math.round(perDay))}</p>
            </div>
          </div>
          <button type="button" onClick={() => setEditing('total')} className="mt-3 text-sm font-medium text-accent-ink">
            Gesamtbudget ändern
          </button>
        </div>
      </section>

      <div className="mt-6">
        <SectionTitle>Kategorien</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {withBudget.map((b, i) => (
            <BudgetCard key={b.id} state={b} name={nameOf(b.id as CategoryId)} delay={0.08 * i} onClick={() => setEditing(b.id as CategoryId)} />
          ))}
          {without.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setEditing(b.id as CategoryId)}
              className="flex flex-col items-center justify-center gap-2 rounded-[22px] border border-dashed border-line-strong p-4 text-center text-sm text-muted transition-colors hover:text-fg"
            >
              <CategoryIcon id={b.id as CategoryId} size={36} />
              <span className="font-medium">{nameOf(b.id as CategoryId)}</span>
              <span className="num text-xs">{formatEuro(b.spent)} ausgegeben</span>
              <span className="flex items-center gap-1 text-xs font-semibold text-accent-ink">
                <Plus size={13} /> Budget festlegen
              </span>
            </button>
          ))}
        </div>
      </div>

      <BudgetSheet editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function BudgetCard({ state, name, delay, onClick }: { state: BudgetState; name: string; delay: number; onClick: () => void }) {
  const id = state.id as CategoryId;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, type: 'spring', stiffness: 260, damping: 26 }}
      className="card flex flex-col items-center p-4 text-center transition-colors hover:bg-surface-2"
    >
      <ProgressRing ratio={state.ratio} size={92} stroke={8} delay={delay + 0.1} label={`${name}: ${formatPercent(state.ratio)} vom Budget`}>
        <CategoryIcon id={id} size={34} />
      </ProgressRing>
      <p className="mt-3 text-sm font-semibold">{name}</p>
      <p className="num mt-0.5 text-xs text-muted">
        {formatEuro(state.spent, { round: true })} von {formatEuro(state.budget, { round: true })}
      </p>
      {state.level === 'ueber' && (
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-danger/15 px-2 py-0.5 text-[11px] font-semibold text-danger-ink">
          <OctagonExclamationPoint size={12} /> Überschritten
        </span>
      )}
      {state.level === 'knapp' && (
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-semibold text-warn-ink">
          <TriangleExclamationPoint size={12} /> {formatPercent(state.ratio)} erreicht
        </span>
      )}
      {state.level === 'ok' && <span className="num mt-2 text-[11px] font-medium text-accent-ink">{formatEuro(state.budget - state.spent, { round: true })} übrig</span>}
    </motion.button>
  );
}

const QUICK = [50, 100, 150, 200, 300, 500];

function BudgetSheet({ editing, onClose }: { editing: CategoryId | 'total' | null; onClose: () => void }) {
  const budgets = useStore((s) => s.data?.budgets);
  const nameOf = useCategoryName();
  const [value, setValue] = useState('');
  const current = editing === 'total' ? budgets?.total : editing ? budgets?.categories[editing] : undefined;

  useEffect(() => {
    if (editing) setValue(current ? String(Math.round(current / 100)) : '');
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  const euros = Number(value.replace(',', '.'));
  const valid = value === '' || (Number.isFinite(euros) && euros >= 0);
  const title = editing === 'total' ? 'Gesamtbudget' : editing ? `Budget ${nameOf(editing)}` : '';

  return (
    <Sheet
      open={!!editing}
      onClose={onClose}
      title={title}
      subtitle="Pro Monat"
      footer={
        <SaveButton
          disabled={!valid}
          onSave={() => {
            if (editing) actions.setBudget(editing, Math.round((euros || 0) * 100));
          }}
          onDone={onClose}
        />
      }
    >
      <label className="block">
        <span className="sr-only">Betrag in Euro</span>
        <div className="flex items-baseline justify-center gap-2 py-4">
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^\d,.]/g, ''))}
            placeholder="0"
            className="num w-40 bg-transparent text-center text-5xl font-bold tracking-tight placeholder:text-subtle focus:outline-none"
            autoFocus
          />
          <span className="text-3xl font-semibold text-muted">€</span>
        </div>
      </label>
      {editing !== 'total' && (
        <div className="flex flex-wrap justify-center gap-2">
          {QUICK.map((q) => (
            <button key={q} type="button" onClick={() => setValue(String(q))} className="num rounded-full border border-line bg-surface-2/60 px-3.5 py-1.5 text-sm font-medium">
              {q} €
            </button>
          ))}
        </div>
      )}
      {editing !== 'total' && (
        <p className="mt-4 text-center text-xs text-muted">Leer lassen oder 0 = kein Budget für diese Kategorie.</p>
      )}
    </Sheet>
  );
}
