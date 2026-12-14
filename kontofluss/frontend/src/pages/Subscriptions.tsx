import { motion } from 'motion/react';
import { CalendarClock, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader, SectionTitle } from '../components/layout/PageHeader';
import { Amount } from '../components/ui/Amount';
import { CHANNEL_LABEL } from '../components/ui/ChannelBadge';
import { MerchantAvatar } from '../components/ui/MerchantAvatar';
import { Sheet } from '../components/ui/Sheet';
import { Skeleton, SkeletonRow } from '../components/ui/Skeleton';
import { useStore } from '../data/store';
import { useCategoryName, useToday, useTransactions } from '../hooks/useData';
import { daysBetween, formatDate, formatEuro, formatRelativeDays, MONTHS_SHORT, parseLocal } from '../lib/format';
import { channelOf, subscriptionMonthly, subscriptionYearly } from '../lib/stats';
import type { Subscription } from '../lib/types';

export default function Subscriptions() {
  const ready = useStore((s) => s.status === 'ready');
  const subs = useStore((s) => s.data?.subscriptions);
  const today = useToday();
  const nameOf = useCategoryName();
  const [open, setOpen] = useState<string | null>(null);

  const sorted = useMemo(() => [...(subs ?? [])].sort((a, b) => (a.nextDate < b.nextDate ? -1 : 1)), [subs]);

  if (!ready || !subs) {
    return (
      <div aria-busy="true">
        <PageHeader title="Abos" />
        <Skeleton className="h-36 !rounded-[22px]" />
        <div className="card mt-4 p-2">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonRow key={i} />
          ))}
        </div>
      </div>
    );
  }

  const upcoming = sorted.filter((s) => daysBetween(today, parseLocal(s.nextDate)) <= 30);

  return (
    <div>
      <PageHeader title="Abos" subtitle={`${subs.length} erkannte Abos`} />

      <section className="card relative overflow-hidden p-5 sm:p-6" aria-label="Kosten der Abos">
        <div
          className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full opacity-60"
          style={{ background: 'radial-gradient(circle, color-mix(in oklab, var(--cat-abos) 35%, transparent), transparent 65%)' }}
          aria-hidden="true"
        />
        <p className="relative text-sm font-medium text-muted">Pro Monat</p>
        <Amount cents={subscriptionMonthly(subs)} className="relative block text-4xl font-bold tracking-tight" />
        <p className="num relative mt-1 text-sm text-muted">
          Pro Jahr <span className="font-semibold text-fg">{formatEuro(subscriptionYearly(subs))}</span>
          <span className="text-subtle"> · jährliche Abos anteilig eingerechnet</span>
        </p>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-6">
        <section aria-labelledby="ab-next">
          <SectionTitle>
            <span id="ab-next">Nächste 30 Tage</span>
          </SectionTitle>
          <ol className="relative space-y-2 pl-5">
            <span className="absolute top-2 bottom-2 left-[7px] w-px bg-line-strong" aria-hidden="true" />
            {upcoming.map((s, i) => {
              const d = parseLocal(s.nextDate);
              const days = daysBetween(today, d);
              return (
                <motion.li
                  key={s.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.05 * i }}
                  className="relative"
                >
                  <span
                    className={`absolute top-1/2 -left-5 size-3.5 -translate-y-1/2 rounded-full ring-4 ring-[var(--kf-bg)] ${days <= 3 ? 'bg-warn' : 'bg-surface-3'}`}
                    aria-hidden="true"
                  />
                  <div className="card flex items-center gap-3 px-3 py-2.5">
                    <span className="flex w-11 shrink-0 flex-col items-center rounded-xl bg-surface-2 py-1 leading-none">
                      <span className="num text-base font-bold">{d.getDate()}</span>
                      <span className="text-[10px] font-medium text-muted uppercase">{MONTHS_SHORT[d.getMonth()]}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{s.merchant}</span>
                      <span className={`block text-xs ${days <= 3 ? 'font-medium text-warn-ink' : 'text-muted'}`}>{formatRelativeDays(d, today)}</span>
                    </span>
                    <span className="num text-sm font-semibold">{formatEuro(-s.amount)}</span>
                  </div>
                </motion.li>
              );
            })}
          </ol>
        </section>

        <section aria-labelledby="ab-all">
          <SectionTitle>
            <span id="ab-all">Alle Abos</span>
          </SectionTitle>
          <ul className="card divide-y divide-line overflow-hidden p-1">
            {sorted.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => setOpen(s.id)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-surface-2">
                  <MerchantAvatar name={s.merchant} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.merchant}</span>
                    <span className="block truncate text-xs text-muted">
                      {s.interval === 'monatlich' ? 'Monatlich' : 'Jährlich'} · {nameOf(s.category)} · nächste {formatDate(parseLocal(s.nextDate))}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="num block font-semibold">{formatEuro(s.amount)}</span>
                    <span className="block text-[11px] text-subtle">{s.interval === 'monatlich' ? '/ Monat' : '/ Jahr'}</span>
                  </span>
                  <ChevronRight size={16} className="text-subtle" />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 px-1 text-xs text-muted">
            Abos werden automatisch erkannt: gleicher Händler, ähnlicher Betrag, monatlicher oder jährlicher Rhythmus.
          </p>
        </section>
      </div>

      <SubscriptionSheet sub={sorted.find((s) => s.id === open) ?? null} onClose={() => setOpen(null)} />
    </div>
  );
}

function SubscriptionSheet({ sub, onClose }: { sub: Subscription | null; onClose: () => void }) {
  const txs = useTransactions();
  const today = useToday();
  const history = useMemo(() => (sub ? txs.filter((t) => t.subscriptionId === sub.id) : []), [txs, sub]);
  return (
    <Sheet open={!!sub} onClose={onClose} title={sub?.merchant ?? ''} subtitle={sub ? (sub.interval === 'monatlich' ? 'Monatliches Abo' : 'Jährliches Abo') : undefined}>
      {sub && (
        <div className="pb-2">
          <div className="flex items-center gap-3 rounded-2xl bg-surface-2/60 p-4">
            <CalendarClock size={22} className="text-[var(--cat-abos)]" />
            <div className="flex-1">
              <p className="text-sm font-semibold">Nächste Abbuchung {formatRelativeDays(parseLocal(sub.nextDate), today)}</p>
              <p className="num text-xs text-muted">
                {formatDate(parseLocal(sub.nextDate))} · {formatEuro(sub.amount)} · über {CHANNEL_LABEL[channelOf(sub)]}
              </p>
            </div>
          </div>
          <h3 className="mt-5 mb-2 text-sm font-semibold">Bisherige Abbuchungen</h3>
          {history.length ? (
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {history.map((t) => (
                <li key={t.id} className="num flex justify-between px-4 py-2.5 text-sm">
                  <span className="text-muted">{formatDate(parseLocal(t.date))}</span>
                  <span className="font-medium">{formatEuro(t.amount)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Im Zeitraum der Beispieldaten noch keine Abbuchung.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}
