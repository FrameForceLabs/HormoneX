import { motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { ArrowLeftRight, StickyNote, Tag } from 'lucide-react';
import { memo, useRef } from 'react';
import { actions } from '../../data/store';
import { CATEGORIES } from '../../lib/categories';
import { formatEuro, formatTime, parseLocal } from '../../lib/format';
import { channelOf } from '../../lib/stats';
import type { Transaction } from '../../lib/types';
import { CHANNEL_LABEL, ChannelIcon } from '../ui/ChannelBadge';
import { Coin } from '../ui/Coin';
import { MerchantAvatar } from '../ui/MerchantAvatar';

interface Props {
  tx: Transaction;
  categoryName: string;
  /** Neu eingetroffen → Aufleuchten + Münz-Drop */
  highlight?: boolean;
  /** Wischgesten an/aus */
  swipe?: boolean;
  /** eindeutiger Präfix, falls dieselbe Buchung zweimal auf einer Seite steht */
  layoutPrefix?: string;
}

const THRESHOLD = 84; // ab so vielen Pixeln löst das Wischen eine Aktion aus

/**
 * Eine Zeile der Transaktionsliste.
 *  - nach links wischen → Kategorie ändern
 *  - nach rechts wischen → Notiz
 *  - tippen → Detailansicht (die Zeile „wächst“ zur Karte)
 */
export const TransactionRow = memo(function TransactionRow({ tx, categoryName, highlight, swipe = true, layoutPrefix = 'tx' }: Props) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const dragged = useRef(false);

  // Hintergrund-Aktionen werden beim Wischen sichtbar
  const leftOpacity = useTransform(x, [0, 30, THRESHOLD], [0, 0.6, 1]);
  const rightOpacity = useTransform(x, [-THRESHOLD, -30, 0], [1, 0.6, 0]);
  const leftScale = useTransform(x, [0, THRESHOLD], [0.6, 1.05]);
  const rightScale = useTransform(x, [-THRESHOLD, 0], [1.05, 0.6]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x <= -THRESHOLD && tx.kind === 'ausgabe') actions.openSheet({ type: 'category', txId: tx.id });
    else if (info.offset.x >= THRESHOLD) actions.openSheet({ type: 'note', txId: tx.id });
    // Klick direkt nach dem Wischen ignorieren
    setTimeout(() => (dragged.current = false), 60);
  };

  const date = parseLocal(tx.date);
  const channel = channelOf(tx);
  const sub =
    tx.kind === 'umbuchung'
      ? 'Umbuchung · eigenes Konto'
      : tx.kind === 'einnahme'
        ? 'Einnahme'
        : categoryName;
  const amountClass = tx.kind === 'einnahme' ? 'text-accent-ink' : tx.kind === 'umbuchung' ? 'text-muted' : 'text-fg';

  return (
    <motion.div
      layout={reduce ? false : 'position'}
      className="relative"
      initial={highlight && !reduce ? { opacity: 0, y: -18, scale: 0.98 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
    >
      {/* Aktionen hinter der Zeile */}
      {swipe && (
        <div className="absolute inset-0 flex items-center justify-between overflow-hidden rounded-2xl bg-surface-2 px-5" aria-hidden="true">
          <motion.span style={{ opacity: leftOpacity, scale: leftScale }} className="flex items-center gap-2 text-sm font-semibold text-[#8fb8ff]">
            <StickyNote size={18} /> Notiz
          </motion.span>
          {tx.kind === 'ausgabe' && (
            <motion.span style={{ opacity: rightOpacity, scale: rightScale }} className="flex items-center gap-2 text-sm font-semibold text-accent-ink">
              Kategorie <Tag size={18} />
            </motion.span>
          )}
        </div>
      )}

      <motion.div
        drag={swipe && !reduce ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: tx.kind === 'ausgabe' ? 0.55 : 0.08, right: 0.55 }}
        onDragStart={() => (dragged.current = true)}
        onDragEnd={onDragEnd}
        style={{ x }}
        className="relative"
      >
        <motion.button
          type="button"
          layoutId={`${layoutPrefix}-${tx.id}`}
          onClick={() => !dragged.current && actions.selectTx(tx.id, layoutPrefix)}
          className="relative flex w-full items-center gap-3 overflow-hidden rounded-2xl bg-surface px-3 py-2.5 text-left transition-colors hover:bg-surface-2"
          style={{ borderRadius: 16 }}
          aria-label={`${tx.merchant}, ${formatEuro(tx.amount, { sign: 'always' })}, ${sub}, ${formatTime(date)} Uhr`}
        >
          {/* Aufleuchten bei neuer Zahlung */}
          {highlight && !reduce && (
            <motion.span
              className="pointer-events-none absolute inset-0"
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 1.8, delay: 0.6, ease: 'easeOut' }}
              style={{ background: 'linear-gradient(90deg, rgb(61 220 151 / 0.22), rgb(61 220 151 / 0.06))', boxShadow: 'inset 0 0 0 1px rgb(61 220 151 / 0.45)', borderRadius: 16 }}
            />
          )}

          <span className="relative">
            <MerchantAvatar name={tx.merchant} kind={tx.kind} size={42} />
            {highlight && !reduce && <CoinDrop />}
            {tx.kind === 'ausgabe' && tx.category && (
              <span
                className="absolute -right-0.5 -bottom-0.5 grid size-[18px] place-items-center rounded-full ring-2 ring-[var(--kf-surface)]"
                style={{ background: CATEGORIES[tx.category].color }}
                aria-hidden="true"
              >
                {(() => {
                  const Icon = CATEGORIES[tx.category].icon;
                  return <Icon size={10} strokeWidth={2.6} className="text-white" />;
                })()}
              </span>
            )}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold tracking-tight">{tx.merchant}</span>
            <span className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted">
              {tx.kind === 'umbuchung' && <ArrowLeftRight size={11} aria-hidden="true" />}
              <span className="truncate">{sub}</span>
              <span aria-hidden="true">·</span>
              <ChannelIcon channel={channel} size={11} />
              <span className="sr-only">{CHANNEL_LABEL[channel]}</span>
              <span className="num">{formatTime(date)}</span>
              {tx.note && <StickyNote size={11} className="text-subtle" aria-label="hat Notiz" />}
            </span>
          </span>

          <span className={`num shrink-0 text-[15px] font-semibold ${amountClass}`}>
            {formatEuro(tx.amount, { sign: tx.kind === 'einnahme' ? 'always' : 'auto' })}
          </span>
        </motion.button>
      </motion.div>
    </motion.div>
  );
});

/** Eine Münze fällt von oben ins Händler-Symbol und federt kurz nach */
function CoinDrop() {
  return (
    <>
      <motion.span
        className="pointer-events-none absolute left-1/2 top-0 z-10 -ml-[11px]"
        initial={{ y: -70, opacity: 0, rotateY: 0, scale: 0.9 }}
        animate={{ y: [-70, 6, -4, 2], opacity: [0, 1, 1, 0], rotateY: [0, 540, 720, 720], scale: [0.9, 1, 1, 0.4] }}
        transition={{ duration: 1.1, times: [0, 0.55, 0.75, 1], ease: 'easeOut' }}
      >
        <Coin size={22} />
      </motion.span>
      <motion.span
        className="pointer-events-none absolute inset-0 rounded-full"
        initial={{ boxShadow: '0 0 0 0 rgb(61 220 151 / 0)' }}
        animate={{ boxShadow: ['0 0 0 0 rgb(61 220 151 / 0)', '0 0 0 0 rgb(61 220 151 / 0.6)', '0 0 0 10px rgb(61 220 151 / 0)'] }}
        transition={{ duration: 0.9, delay: 0.55, ease: 'easeOut' }}
      />
    </>
  );
}
