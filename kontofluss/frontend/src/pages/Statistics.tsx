import { motion, useReducedMotion } from 'motion/react';
import { useMemo, useState, type ReactNode } from 'react';
import { ColumnChart } from '../components/charts/ColumnChart';
import { LineChart } from '../components/charts/LineChart';
import { PageHeader, SectionTitle } from '../components/layout/PageHeader';
import { Amount } from '../components/ui/Amount';
import { MerchantAvatar } from '../components/ui/MerchantAvatar';
import { Segmented } from '../components/ui/Segmented';
import { Skeleton } from '../components/ui/Skeleton';
import { useStore } from '../data/store';
import { useCategoryName, useToday, useTransactions } from '../hooks/useData';
import { CATEGORIES } from '../lib/categories';
import { periodRange } from '../lib/filter';
import { daysInMonth, formatEuro, formatPercent, MONTHS_SHORT, monthName, parseLocal, formatDateShort } from '../lib/format';
import {
  averagePerDay,
  byCategory,
  cumulativeByDay,
  inRange,
  isExpense,
  monthlyTotals,
  sumIncome,
  sumSpent,
  topMerchants,
  weekdayAverages
} from '../lib/stats';

type StatPeriod = 'monat' | 'vormonat' | '90';
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export default function Statistics() {
  const ready = useStore((s) => s.status === 'ready');
  const budget = useStore((s) => s.data?.budgets.total ?? 0);
  const txs = useTransactions();
  const today = useToday();
  const nameOf = useCategoryName();
  const reduce = useReducedMotion();
  const [period, setPeriod] = useState<StatPeriod>('monat');

  const trend = useMemo(() => {
    const months = monthlyTotals(txs, today, 4);
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    return {
      months,
      prev,
      cur: cumulativeByDay(txs, today, today.getDate()),
      last: cumulativeByDay(txs, prev),
      days: Math.max(daysInMonth(today), daysInMonth(prev))
    };
  }, [txs, today]);

  const scoped = useMemo(() => {
    const range = periodRange(period, today)!;
    const list = txs.filter((t) => inRange(t, range));
    const expenses = list.filter(isExpense);
    const biggest = expenses.reduce<(typeof expenses)[number] | undefined>((m, t) => (!m || t.amount < m.amount ? t : m), undefined);
    const cats = byCategory(list)
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    return {
      range,
      avg: averagePerDay(txs, range),
      spent: sumSpent(list),
      income: sumIncome(list),
      count: expenses.length,
      biggest,
      cats,
      top: topMerchants(list, 6),
      weekdays: weekdayAverages(txs, range)
    };
  }, [txs, today, period]);

  if (!ready) {
    return (
      <div aria-busy="true">
        <PageHeader title="Statistik" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 !rounded-[22px]" />
          <Skeleton className="h-64 !rounded-[22px]" />
        </div>
      </div>
    );
  }

  const maxCat = scoped.cats[0]?.amount ?? 1;
  const maxTop = scoped.top[0]?.amount ?? 1;
  const wdMax = Math.max(...scoped.weekdays);

  return (
    <div>
      <PageHeader title="Statistik" subtitle="Wohin dein Geld fließt" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        {/* Verlauf über Monate */}
        <section className="card p-4 sm:p-5" aria-labelledby="st-months">
          <SectionTitle>
            <span id="st-months">Ausgaben pro Monat</span>
          </SectionTitle>
          <ColumnChart
            ariaLabel="Ausgaben der letzten vier Monate"
            data={trend.months.map((m, i) => ({
              key: m.key,
              label: MONTHS_SHORT[m.month.getMonth()]!,
              value: m.spent,
              title: `${monthName(m.month)} ${m.month.getFullYear()}${i === trend.months.length - 1 ? ' (bis heute)' : ''}`
            }))}
          />
          {/* Tabelle: dieselben Zahlen zum Nachlesen, Einnahmen getrennt */}
          <table className="mt-4 w-full text-sm">
            <caption className="sr-only">Ausgaben und Einnahmen pro Monat</caption>
            <thead>
              <tr className="text-left text-xs text-subtle">
                <th className="pb-1.5 font-medium">Monat</th>
                <th className="pb-1.5 text-right font-medium">Ausgaben</th>
                <th className="pb-1.5 text-right font-medium">Einnahmen</th>
              </tr>
            </thead>
            <tbody className="num">
              {[...trend.months].reverse().map((m, i) => (
                <tr key={m.key} className="border-t border-line">
                  <td className="py-1.5 text-muted">
                    {monthName(m.month)}
                    {i === 0 && <span className="text-subtle"> · bis heute</span>}
                  </td>
                  <td className="py-1.5 text-right font-medium">{formatEuro(-m.spent)}</td>
                  <td className="py-1.5 text-right font-medium text-accent-ink">{formatEuro(m.income, { sign: 'always' })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Kumulierter Verlauf dieser Monat vs. Vormonat */}
        <section className="card p-4 sm:p-5" aria-labelledby="st-line">
          <SectionTitle>
            <span id="st-line">Verlauf im Monat</span>
          </SectionTitle>
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full bg-fg" /> {monthName(today)}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full" style={{ background: 'var(--kf-subtle)' }} /> {monthName(trend.prev)}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t-[1.5px] border-dashed border-muted" /> Budget
            </span>
          </div>
          <LineChart
            ariaLabel={`Kumulierte Ausgaben ${monthName(today)} im Vergleich zu ${monthName(trend.prev)}`}
            days={trend.days}
            dayLabel={(d) => `${d}. Tag`}
            reference={budget ? { label: 'Budget', value: budget } : undefined}
            series={[
              { name: monthName(trend.prev), values: trend.last, color: 'var(--kf-subtle)' },
              { name: monthName(today), values: trend.cur, color: 'var(--kf-fg)', area: true }
            ]}
          />
        </section>
      </div>

      {/* Zeitraum gilt für alles darunter */}
      <div className="mt-6 mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="px-1 text-[15px] font-semibold tracking-tight">Details</h2>
        <Segmented
          label="Zeitraum"
          value={period}
          onChange={setPeriod}
          className="sm:w-96"
          options={[
            { value: 'monat', label: 'Monat' },
            { value: 'vormonat', label: 'Vormonat' },
            { value: '90', label: '90 Tage' }
          ]}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Ø pro Tag" value={<Amount key={period + 'a'} cents={scoped.avg} />} />
        <Tile label="Ausgaben gesamt" value={<Amount key={period + 's'} cents={scoped.spent} />} />
        <Tile
          label="Größte Ausgabe"
          value={<Amount key={period + 'b'} cents={scoped.biggest ? -scoped.biggest.amount : 0} />}
          hint={scoped.biggest ? `${scoped.biggest.merchant} · ${formatDateShort(parseLocal(scoped.biggest.date))}` : undefined}
        />
        <Tile label="Einnahmen" value={<Amount key={period + 'i'} cents={scoped.income} sign="always" className="text-accent-ink" />} hint={`${scoped.count} Ausgaben`} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <section className="card p-4 sm:p-5" aria-labelledby="st-cat">
          <SectionTitle>
            <span id="st-cat">Nach Kategorie</span>
          </SectionTitle>
          <ul className="space-y-3">
            {scoped.cats.map((c, i) => (
              <li key={c.id}>
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="size-2.5 rounded-full" style={{ background: CATEGORIES[c.id].color }} aria-hidden="true" />
                    {nameOf(c.id)}
                  </span>
                  <span className="num font-semibold">
                    {formatEuro(c.amount)} <span className="text-xs font-normal text-subtle">{formatPercent(c.share)}</span>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <motion.div
                    key={period + c.id}
                    className="h-full rounded-full"
                    style={{ background: CATEGORIES[c.id].color, width: `${(c.amount / maxCat) * 100}%`, originX: 0 }}
                    initial={reduce ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ type: 'spring', stiffness: 90, damping: 18, delay: 0.05 * i }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-4 sm:p-5" aria-labelledby="st-top">
          <SectionTitle>
            <span id="st-top">Top-Händler</span>
          </SectionTitle>
          <ol className="space-y-2.5">
            {scoped.top.map((m, i) => (
              <li key={m.merchant} className="flex items-center gap-3">
                <MerchantAvatar name={m.merchant} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{m.merchant}</span>
                    <span className="num font-semibold">{formatEuro(m.amount)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <motion.div
                        key={period + m.merchant}
                        className="h-full rounded-full bg-[var(--kf-bar)]"
                        style={{ width: `${(m.amount / maxTop) * 100}%`, originX: 0 }}
                        initial={reduce ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ type: 'spring', stiffness: 90, damping: 18, delay: 0.05 * i }}
                      />
                    </div>
                    <span className="num w-10 shrink-0 text-right text-xs text-subtle">{m.count}×</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="card p-4 sm:p-5" aria-labelledby="st-wd">
          <SectionTitle>
            <span id="st-wd">Ø nach Wochentag</span>
          </SectionTitle>
          <ColumnChart
            key={period}
            height={150}
            ariaLabel="Durchschnittliche Ausgaben je Wochentag"
            highlightKey={String(scoped.weekdays.indexOf(wdMax))}
            data={scoped.weekdays.map((v, i) => ({ key: String(i), label: WEEKDAYS[i]!, value: v, title: WEEKDAYS_LONG[i]! }))}
          />
          <p className="mt-3 px-1 text-xs text-muted">
            Am meisten gibst du am <span className="font-semibold text-fg">{WEEKDAYS_LONG[scoped.weekdays.indexOf(wdMax)]}</span> aus.
          </p>
        </section>
      </div>
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="mt-1 text-xl font-bold tracking-tight">{value}</div>
      {hint && <p className="mt-0.5 truncate text-xs text-subtle">{hint}</p>}
    </div>
  );
}
