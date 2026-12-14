import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeftRight, ChevronRight, GitMerge, Repeat, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { actions, useStore } from '../../data/store';
import { useCategoryName, useToday } from '../../hooks/useData';
import { formatDate, formatEuro, formatRelativeDays, formatTime, parseLocal, weekdayLong, MONTHS_LONG } from '../../lib/format';
import { channelOf } from '../../lib/stats';
import type { Transaction } from '../../lib/types';
import { CategoryIcon } from '../ui/CategoryIcon';
import { CHANNEL_LABEL, ChannelBadge } from '../ui/ChannelBadge';
import { MerchantAvatar } from '../ui/MerchantAvatar';
import { SaveButton } from '../ui/SaveButton';

const CHANNEL_HINT: Record<string, string> = {
  apple_pay: 'Mit Apple Pay (Revolut-Karte) bezahlt – kam sofort über den iOS-Kurzbefehl.',
  paypal: 'Über PayPal bezahlt und vom LIGA-Konto abgebucht. Der Händler stammt aus dem Verwendungszweck.',
  liga: 'Vom LIGA-Konto, nachts per FinTS abgerufen.',
  revolut: 'Mit der Revolut-Karte bezahlt.',
  csv: 'Aus einer CSV-Datei importiert.'
};

/**
 * Detailansicht: Die angetippte Zeile wächst zur Karte (gemeinsame layoutId).
 */
export function TransactionDetail() {
  const id = useStore((s) => s.selectedTxId);
  const prefix = useStore((s) => s.selectedPrefix);
  const tx = useStore((s) => (id ? s.data?.transactions.find((t) => t.id === id) : undefined));

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && actions.selectTx(null);
    document.addEventListener('keydown', onKey);
    const html = document.documentElement;
    html.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      html.style.overflow = '';
    };
  }, [id]);

  return (
    <AnimatePresence>
      {tx && (
        <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-black/60 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => actions.selectTx(null)}
          />
          <motion.div
            layoutId={`${prefix}-${tx.id}`}
            role="dialog"
            aria-modal="true"
            aria-label={`Details: ${tx.merchant}`}
            className="relative flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden border border-line bg-surface shadow-2xl"
            style={{ borderRadius: 28 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
          >
            <DetailBody tx={tx} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function DetailBody({ tx }: { tx: Transaction }) {
  const today = useToday();
  const nameOf = useCategoryName();
  const sub = useStore((s) => (tx.subscriptionId ? s.data?.subscriptions.find((a) => a.id === tx.subscriptionId) : undefined));
  const [note, setNote] = useState(tx.note ?? '');
  const d = parseLocal(tx.date);
  const channel = channelOf(tx);

  return (
    <motion.div
      className="flex min-h-0 flex-1 flex-col"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { delay: 0.12, duration: 0.2 } }}
      exit={{ opacity: 0, transition: { duration: 0.06 } }}
    >
      <div className="flex items-center justify-between px-5 pt-4">
        <span className="text-xs font-semibold tracking-wide text-subtle uppercase">Umsatz</span>
        <button
          type="button"
          onClick={() => actions.selectTx(null)}
          className="grid size-9 place-items-center rounded-full bg-surface-2 text-muted hover:text-fg"
          aria-label="Schließen"
          autoFocus
        >
          <X size={18} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        <div className="flex flex-col items-center pt-1 pb-5 text-center">
          <MerchantAvatar name={tx.merchant} kind={tx.kind} size={64} />
          <h2 className="mt-3 text-xl font-semibold tracking-tight">{tx.merchant}</h2>
          <p
            className={`num mt-1 text-[2.1rem] leading-tight font-bold tracking-tight ${
              tx.kind === 'einnahme' ? 'text-accent-ink' : tx.kind === 'umbuchung' ? 'text-muted' : ''
            }`}
          >
            {formatEuro(tx.amount, { sign: tx.kind === 'einnahme' ? 'always' : 'auto' })}
          </p>
          <p className="mt-1 text-sm text-muted">
            {weekdayLong(d)}, {d.getDate()}. {MONTHS_LONG[d.getMonth()]} {d.getFullYear()} · {formatTime(d)} Uhr
          </p>
        </div>

        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface-2/50">
          {tx.kind === 'ausgabe' && tx.category && (
            <button
              type="button"
              onClick={() => actions.openSheet({ type: 'category', txId: tx.id })}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2"
            >
              <CategoryIcon id={tx.category} size={32} />
              <span className="flex-1">
                <span className="block text-xs text-muted">Kategorie</span>
                <span className="block font-medium">{nameOf(tx.category)}</span>
              </span>
              <span className="text-xs text-accent-ink">Ändern</span>
              <ChevronRight size={16} className="text-subtle" />
            </button>
          )}
          {tx.kind === 'umbuchung' && (
            <div className="flex gap-3 px-4 py-3">
              <ArrowLeftRight size={18} className="mt-0.5 shrink-0 text-muted" />
              <p className="text-sm text-muted">Geld zwischen deinen eigenen Konten (LIGA → Revolut). Zählt nicht als Ausgabe.</p>
            </div>
          )}
          <div className="px-4 py-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs text-muted">Quelle</span>
              <ChannelBadge channel={channel} />
            </div>
            <p className="text-sm text-muted">{CHANNEL_HINT[channel]}</p>
          </div>
          {tx.mergedFrom && (
            <div className="flex gap-3 px-4 py-3">
              <GitMerge size={18} className="mt-0.5 shrink-0 text-accent-ink" />
              <p className="text-sm text-muted">
                Kam über {tx.mergedFrom.map((s) => (s === 'revolut' ? 'den Kurzbefehl' : s === 'csv' ? 'den CSV-Import' : CHANNEL_LABEL.liga)).join(' und ')} –
                automatisch zu <span className="font-medium text-fg">einer</span> Zahlung zusammengeführt.
              </p>
            </div>
          )}
          {sub && (
            <div className="flex gap-3 px-4 py-3">
              <Repeat size={18} className="mt-0.5 shrink-0 text-[var(--cat-abos)]" />
              <p className="text-sm text-muted">
                Erkanntes Abo ({sub.interval === 'monatlich' ? 'monatlich' : 'jährlich'}). Nächste Abbuchung am{' '}
                <span className="font-medium text-fg">{formatDate(parseLocal(sub.nextDate))}</span> ({formatRelativeDays(parseLocal(sub.nextDate), today)}).
              </p>
            </div>
          )}
          <div className="px-4 py-3">
            <span className="text-xs text-muted">Buchungstext der Bank</span>
            <p className="mt-1 font-mono text-xs break-words text-subtle">{tx.merchantRaw}</p>
          </div>
        </div>

        <label className="mt-5 block">
          <span className="text-sm font-semibold">Notiz</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="z. B. „Geschenk für Mama“"
            className="mt-2 w-full resize-none rounded-2xl border border-line bg-surface-2 px-4 py-3 text-[15px] placeholder:text-subtle focus:border-accent/60 focus:outline-none"
          />
        </label>
        <SaveButton className="mt-3" label="Notiz speichern" disabled={note === (tx.note ?? '')} onSave={() => actions.setNote(tx.id, note)} />
      </div>
    </motion.div>
  );
}
