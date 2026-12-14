import { AnimatePresence, motion } from 'motion/react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { PullToRefresh } from '../components/PullToRefresh';
import { TransactionList } from '../components/tx/TransactionList';
import { CHANNEL_LABEL, ChannelIcon } from '../components/ui/ChannelBadge';
import { Segmented } from '../components/ui/Segmented';
import { Sheet } from '../components/ui/Sheet';
import { SkeletonRow } from '../components/ui/Skeleton';
import { actions, useStore } from '../data/store';
import { useCategoryName, useToday, useTransactions } from '../hooks/useData';
import { CATEGORIES, CATEGORY_ORDER } from '../lib/categories';
import { activeFilterCount, applyFilters, EMPTY_FILTERS, PERIOD_LABEL, type Filters, type Period } from '../lib/filter';
import { formatEuro } from '../lib/format';
import { sumIncome, sumSpent } from '../lib/stats';
import type { CategoryId, Channel } from '../lib/types';

const CHANNELS: Channel[] = ['apple_pay', 'liga', 'paypal', 'revolut'];

export default function Transactions() {
  const ready = useStore((s) => s.status === 'ready');
  const txs = useTransactions();
  const today = useToday();
  const nameOf = useCategoryName();
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => {
    const k = params.get('kategorie') as CategoryId | null;
    return k && k in CATEGORIES ? { ...EMPTY_FILTERS, categories: [k], period: 'monat' } : EMPTY_FILTERS;
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const query = useDeferredValue(filters.query);

  // Parameter aus dem Dashboard-Link nur einmal übernehmen
  useEffect(() => {
    if (params.has('kategorie')) setParams({}, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => applyFilters(txs, { ...filters, query }, today, (id) => nameOf(id)), [txs, filters, query, today, nameOf]);
  const spent = sumSpent(list);
  const income = sumIncome(list);
  const count = activeFilterCount(filters);

  // Höhe der klebenden Suchleiste messen, damit die Tagesüberschriften darunter kleben
  const bar = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(0);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (filters.period !== 'alle') chips.push({ key: 'p', label: PERIOD_LABEL[filters.period], remove: () => setFilters((f) => ({ ...f, period: 'alle' })) });
  if (filters.kind !== 'alle')
    chips.push({ key: 'k', label: { ausgabe: 'Ausgaben', einnahme: 'Einnahmen', umbuchung: 'Umbuchungen' }[filters.kind], remove: () => setFilters((f) => ({ ...f, kind: 'alle' })) });
  for (const c of filters.categories) chips.push({ key: c, label: nameOf(c), remove: () => setFilters((f) => ({ ...f, categories: f.categories.filter((x) => x !== c) })) });
  for (const c of filters.channels) chips.push({ key: c, label: CHANNEL_LABEL[c], remove: () => setFilters((f) => ({ ...f, channels: f.channels.filter((x) => x !== c) })) });
  if (filters.min !== undefined) chips.push({ key: 'min', label: `ab ${filters.min} €`, remove: () => setFilters((f) => ({ ...f, min: undefined })) });
  if (filters.max !== undefined) chips.push({ key: 'max', label: `bis ${filters.max} €`, remove: () => setFilters((f) => ({ ...f, max: undefined })) });

  return (
    <PullToRefresh onRefresh={actions.sync}>
      <PageHeader title="Umsätze" subtitle={ready ? `${list.length} Buchungen` : 'Lade …'} />

      {/* Suche + Filter bleiben beim Scrollen oben */}
      <div ref={bar} className="sticky top-0 z-10 -mx-4 bg-bg/85 px-4 pt-[max(env(safe-area-inset-top),8px)] pb-2 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <div className="flex gap-2">
          <label className="relative flex-1">
            <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle" />
            <input
              type="search"
              value={filters.query}
              onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
              placeholder="Händler, Notiz, Kategorie …"
              aria-label="Umsätze durchsuchen"
              className="h-11 w-full rounded-2xl border border-line bg-surface pr-3 pl-10 text-[15px] placeholder:text-subtle focus:border-accent/60 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={`relative grid size-11 place-items-center rounded-2xl border transition-colors ${count ? 'border-accent/50 bg-accent/10 text-accent-ink' : 'border-line bg-surface text-muted hover:text-fg'}`}
            aria-label={`Filter${count ? ` (${count} aktiv)` : ''}`}
          >
            <SlidersHorizontal size={18} />
            {count > 0 && <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-accent text-[11px] font-bold text-on-accent">{count}</span>}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {chips.length > 0 && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pt-2">
                {chips.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={c.remove}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-surface-2 py-1 pr-2 pl-3 text-xs font-medium"
                    aria-label={`Filter entfernen: ${c.label}`}
                  >
                    {c.label} <X size={13} className="text-muted" />
                  </button>
                ))}
                <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="shrink-0 px-2 text-xs font-medium text-accent-ink">
                  Alle entfernen
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {ready && (
          <p className="num mt-2 px-1 text-xs text-muted">
            Ausgaben <span className="font-semibold text-fg">{formatEuro(-spent)}</span>
            {income > 0 && (
              <>
                {' · '}Einnahmen <span className="font-semibold text-accent-ink">{formatEuro(income, { sign: 'always' })}</span>
              </>
            )}
          </p>
        )}
      </div>

      <div className="pb-4" style={{ ['--kf-sticky-top' as string]: `${barH}px` }}>
        {!ready ? (
          <div className="card mt-3 p-2">
            {Array.from({ length: 8 }, (_, i) => (
              <SkeletonRow key={i} />
            ))}
          </div>
        ) : list.length ? (
          <>
            <TransactionList key={JSON.stringify({ ...filters, query: '' })} items={list} grouped />
            <p className="mt-6 text-center text-xs text-subtle">Tipp: Eintrag nach links wischen = Kategorie, nach rechts = Notiz</p>
          </>
        ) : (
          <div className="py-16 text-center">
            <p className="font-semibold">Nichts gefunden</p>
            <p className="mt-1 text-sm text-muted">Ändere die Suche oder die Filter.</p>
          </div>
        )}
      </div>

      <FilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)} value={filters} onChange={setFilters} />
    </PullToRefresh>
  );
}

function FilterSheet({ open, onClose, value, onChange }: { open: boolean; onClose: () => void; value: Filters; onChange: (f: Filters) => void }) {
  const nameOf = useCategoryName();
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (open) setDraft(value);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const num = (s: string) => (s.trim() === '' ? undefined : Math.max(0, Number(s.replace(',', '.'))) || undefined);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filter"
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={() => setDraft({ ...EMPTY_FILTERS, query: draft.query })} className="h-12 flex-1 rounded-full bg-surface-2 font-semibold">
            Zurücksetzen
          </button>
          <button
            type="button"
            onClick={() => {
              onChange(draft);
              onClose();
            }}
            className="h-12 flex-[2] rounded-full bg-accent font-semibold text-on-accent"
          >
            Anwenden
          </button>
        </div>
      }
    >
      <div className="space-y-6 pb-2">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Art</legend>
          <Segmented
            label="Art"
            value={draft.kind}
            onChange={(kind) => setDraft((d) => ({ ...d, kind }))}
            options={[
              { value: 'alle', label: 'Alle' },
              { value: 'ausgabe', label: 'Ausgaben' },
              { value: 'einnahme', label: 'Einnahmen' },
              { value: 'umbuchung', label: 'Umbuch.' }
            ]}
          />
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Zeitraum</legend>
          <div className="flex flex-wrap gap-2">
            {(['monat', 'vormonat', '30', '90', 'alle'] as Period[]).map((p) => (
              <Chip key={p} active={draft.period === p} onClick={() => setDraft((d) => ({ ...d, period: p }))}>
                {PERIOD_LABEL[p]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Quelle</legend>
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((c) => (
              <Chip key={c} active={draft.channels.includes(c)} onClick={() => setDraft((d) => ({ ...d, channels: toggle(d.channels, c) }))}>
                <ChannelIcon channel={c} size={13} /> {CHANNEL_LABEL[c]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Kategorie</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_ORDER.map((c) => (
              <Chip key={c} active={draft.categories.includes(c)} onClick={() => setDraft((d) => ({ ...d, categories: toggle(d.categories, c) }))}>
                <span className="size-2 rounded-full" style={{ background: CATEGORIES[c].color }} /> {nameOf(c)}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Betrag (€)</legend>
          <div className="flex items-center gap-2">
            <input
              inputMode="decimal"
              placeholder="von"
              aria-label="Betrag von"
              value={draft.min ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, min: num(e.target.value) }))}
              className="num h-11 w-full rounded-2xl border border-line bg-surface-2 px-4 focus:border-accent/60 focus:outline-none"
            />
            <span className="text-muted">–</span>
            <input
              inputMode="decimal"
              placeholder="bis"
              aria-label="Betrag bis"
              value={draft.max ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, max: num(e.target.value) }))}
              className="num h-11 w-full rounded-2xl border border-line bg-surface-2 px-4 focus:border-accent/60 focus:outline-none"
            />
          </div>
        </fieldset>
      </div>
    </Sheet>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
        active ? 'border-accent/60 bg-accent/12 text-fg' : 'border-line bg-surface-2/60 text-muted hover:text-fg'
      }`}
    >
      {children}
    </button>
  );
}
