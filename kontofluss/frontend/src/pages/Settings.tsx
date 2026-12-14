import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  CreditCard,
  Download,
  Landmark,
  LogOut,
  RefreshCw,
  Smartphone,
  Sparkles,
  Trash,
  Upload,
  Wallet,
  type LucideIcon
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { useTanDaysLeft } from '../components/layout/TanBanner';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { SaveButton } from '../components/ui/SaveButton';
import { Segmented } from '../components/ui/Segmented';
import { Sheet } from '../components/ui/Sheet';
import { Skeleton } from '../components/ui/Skeleton';
import { actions, useStore, type ThemePref } from '../data/store';
import { useCategoryName, useToday } from '../hooks/useData';
import { CATEGORY_ORDER } from '../lib/categories';
import { CSV_FORMAT_LABEL, detectCsvFormat, toCsv } from '../lib/csv';
import { formatAgo, formatDate, formatEuro, isoDay, parseLocal } from '../lib/format';
import type { AccountStatus, CategoryId } from '../lib/types';

const ACCOUNT_ICON: Record<AccountStatus['id'], LucideIcon> = { liga: Landmark, revolut: CreditCard, paypal: Wallet };

export default function Settings() {
  const data = useStore((s) => s.data);
  const theme = useStore((s) => s.theme);
  const syncing = useStore((s) => s.syncing);
  const today = useToday();
  const nameOf = useCategoryName();
  const tanDays = useTanDaysLeft();
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState<CategoryId | null>(null);

  if (!data) {
    return (
      <div aria-busy="true">
        <PageHeader title="Einstellungen" hideSettings />
        <Skeleton className="h-72 !rounded-[22px]" />
      </div>
    );
  }

  const monthPrefix = isoDay(today).slice(0, 7);
  const countThisMonth = (id: CategoryId) => data.transactions.filter((t) => t.category === id && t.date.startsWith(monthPrefix)).length;

  const exportCsv = () => {
    const blob = new Blob([toCsv(data.transactions, (id) => nameOf(id))], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kontofluss-umsaetze-${isoDay(today)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    actions.toast(`${data.transactions.length} Umsätze exportiert`);
  };

  const simulate = () => {
    navigate('/');
    setTimeout(() => {
      const tx = actions.simulatePayment();
      actions.toast(`Apple Pay: ${tx.merchant} ${formatEuro(-tx.amount)}`, 'info');
    }, 700);
  };

  return (
    <div className="pb-6">
      <PageHeader title="Einstellungen" hideSettings />

      <Group title="Konten & Sync">
        {data.accounts.map((a) => {
          const Icon = ACCOUNT_ICON[a.id];
          return (
            <div key={a.id} className="px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-surface-2 text-muted">
                  <Icon size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{a.name}</p>
                  <p className="truncate text-xs text-muted">{a.detail}</p>
                </div>
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  <span className={`size-2 rounded-full ${a.id === 'liga' && tanDays !== null && tanDays <= 7 ? 'bg-warn' : 'bg-accent'}`} aria-hidden="true" />
                  {a.id === 'revolut' ? 'Kurzbefehl aktiv' : a.id === 'paypal' ? 'erkannt' : 'verbunden'}
                </span>
              </div>
              <div className="mt-2.5 ml-[3.25rem] space-y-1 text-xs text-muted">
                <p>
                  {a.id === 'liga' ? 'Letzter Abruf' : a.id === 'revolut' ? 'Letzte Zahlung' : 'Letzte PayPal-Zahlung'}:{' '}
                  <span className="text-fg">{formatAgo(parseLocal(a.lastSync), today)}</span>
                </p>
                {a.tanValidUntil && (
                  <p>
                    TAN-Freigabe gültig bis{' '}
                    <span className={tanDays !== null && tanDays <= 7 ? 'font-semibold text-warn-ink' : 'text-fg'}>
                      {formatDate(parseLocal(a.tanValidUntil))}
                      {tanDays !== null && ` (noch ${tanDays} ${tanDays === 1 ? 'Tag' : 'Tage'})`}
                    </span>
                  </p>
                )}
              </div>
              {a.id === 'liga' && (
                <div className="mt-3 ml-[3.25rem] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => actions.sync()}
                    disabled={syncing}
                    className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold"
                  >
                    <RefreshCw size={13} className={syncing ? 'animate-[kf-spin_0.9s_linear_infinite]' : ''} />
                    {syncing ? 'Synchronisiere …' : 'Jetzt abrufen'}
                  </button>
                  <button type="button" onClick={() => actions.openSheet({ type: 'tan' })} className="rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold">
                    Freigabe erneuern
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </Group>

      <Group title="Darstellung">
        <div className="px-4 py-3.5">
          <p className="mb-2.5 text-sm font-medium">Erscheinungsbild</p>
          <Segmented<ThemePref>
            label="Erscheinungsbild"
            value={theme}
            onChange={actions.setTheme}
            options={[
              { value: 'system', label: 'Automatisch' },
              { value: 'dark', label: 'Dunkel' },
              { value: 'light', label: 'Hell' }
            ]}
          />
          <p className="mt-2.5 text-xs text-muted">„Automatisch“ folgt der Einstellung deines iPhones. Bewegungen werden reduziert, wenn „Bewegung reduzieren“ im System an ist.</p>
        </div>
      </Group>

      <Group title="Kategorien">
        {CATEGORY_ORDER.map((id) => (
          <Row key={id} onClick={() => setRenaming(id)} left={<CategoryIcon id={id} size={34} />} title={nameOf(id)} detail={`${countThisMonth(id)} diesen Monat`} />
        ))}
      </Group>

      <Group title="Händler-Regeln" footer="Gelernte Regeln entstehen, wenn du die Kategorie eines Umsatzes änderst und „merken“ aktiv ist.">
        <RulesList />
      </Group>

      <Group title="Daten">
        <CsvDrop />
        <Row onClick={exportCsv} left={<IconTile icon={Download} />} title="CSV exportieren" detail={`${data.transactions.length} Umsätze`} />
      </Group>

      <Group title="Demo (nur Phase 1)" footer="Diese Knöpfe gibt es nur, solange die App mit Beispieldaten läuft.">
        <Row onClick={simulate} left={<IconTile icon={Smartphone} accent />} title="Apple-Pay-Zahlung simulieren" detail="So erscheint eine neue Zahlung live" />
        <Row onClick={() => actions.resetTanDemo()} left={<IconTile icon={Landmark} />} title="TAN-Erinnerung wieder anzeigen" detail="Freigabe läuft in 5 Tagen ab" />
        <Row onClick={() => actions.regenerate()} left={<IconTile icon={Sparkles} />} title="Beispieldaten neu laden" detail="Setzt alle Änderungen zurück" />
      </Group>

      <Group title="Konto">
        <Row onClick={() => actions.logout()} left={<IconTile icon={LogOut} danger />} title={<span className="text-danger-ink">Abmelden</span>} />
      </Group>

      <p className="mt-6 text-center text-xs text-subtle">Kontofluss 0.1 · Phase 1 · Daten bleiben auf deinem Server</p>

      <RenameSheet id={renaming} onClose={() => setRenaming(null)} />
    </div>
  );
}

// ------------------------------------------------------------ Bausteine

function Group({ title, children, footer }: { title: string; children: ReactNode; footer?: string }) {
  return (
    <section className="mt-6 first-of-type:mt-0" aria-label={title}>
      <h2 className="mb-2 px-4 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
      {footer && <p className="mt-2 px-4 text-xs text-subtle">{footer}</p>}
    </section>
  );
}

function Row({ left, title, detail, onClick }: { left?: ReactNode; title: ReactNode; detail?: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2">
      {left}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
      </span>
      <ChevronRight size={16} className="text-subtle" />
    </button>
  );
}

function IconTile({ icon: Icon, accent, danger }: { icon: LucideIcon; accent?: boolean; danger?: boolean }) {
  return (
    <span
      className={`grid size-[34px] place-items-center rounded-[30%] ${
        accent ? 'bg-accent/15 text-accent-ink' : danger ? 'bg-danger/12 text-danger-ink' : 'bg-surface-2 text-muted'
      }`}
    >
      <Icon size={17} />
    </span>
  );
}

function RulesList() {
  const rules = useStore((s) => s.data?.rules ?? []);
  const nameOf = useCategoryName();
  const [showAll, setShowAll] = useState(false);
  const sorted = [...rules].sort((a, b) => Number(b.learned) - Number(a.learned));
  const visible = showAll ? sorted : sorted.slice(0, 6);
  return (
    <>
      <AnimatePresence initial={false}>
        {visible.map((r) => (
          <motion.div
            key={r.id}
            layout
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-3 px-4 py-2.5"
          >
            <CategoryIcon id={r.category} size={30} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {r.merchant} <span className="text-muted">→ {nameOf(r.category)}</span>
              </p>
              <p className="truncate font-mono text-[11px] text-subtle">enthält „{r.pattern}“</p>
            </div>
            {r.learned && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-ink">gelernt</span>}
            <button type="button" onClick={() => actions.deleteRule(r.id)} className="text-subtle hover:text-danger-ink" aria-label={`Regel ${r.merchant} löschen`}>
              <Trash size={15} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
      {sorted.length > 6 && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="w-full px-4 py-3 text-left text-sm font-medium text-accent-ink">
          {showAll ? 'Weniger anzeigen' : `Alle ${sorted.length} Regeln anzeigen`}
        </button>
      )}
    </>
  );
}

/** Drag & Drop für CSV-Dateien. In Phase 1 wird nur das Format erkannt. */
function CsvDrop() {
  const [over, setOver] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const handle = async (file?: File) => {
    if (!file) return;
    const text = await file.text();
    const r = detectCsvFormat(text);
    setResult(
      r.format
        ? `Erkannt: ${CSV_FORMAT_LABEL[r.format]} · ${r.rows} Zeilen. Der Import selbst folgt in Phase 5.`
        : 'Format nicht erkannt. Unterstützt werden LIGA Bank, PayPal und Revolut.'
    );
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void handle(e.dataTransfer.files[0]);
  };

  return (
    <div className="p-3">
      <motion.button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        animate={{ scale: over ? 1.02 : 1 }}
        className={`flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
          over ? 'border-accent bg-accent/10' : 'border-line-strong hover:bg-surface-2'
        }`}
      >
        <Upload size={22} className={over ? 'text-accent' : 'text-muted'} />
        <span className="text-sm font-semibold">CSV importieren</span>
        <span className="text-xs text-muted">Datei hierher ziehen oder tippen · LIGA, PayPal, Revolut</span>
      </motion.button>
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void handle(e.target.files?.[0])} />
      <AnimatePresence>
        {result && (
          <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 px-1 text-xs text-muted" role="status">
            {result}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function RenameSheet({ id, onClose }: { id: CategoryId | null; onClose: () => void }) {
  const nameOf = useCategoryName();
  const [name, setName] = useState('');
  useEffect(() => {
    if (id) setName(nameOf(id));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet
      open={!!id}
      onClose={onClose}
      title="Kategorie umbenennen"
      footer={<SaveButton disabled={!name.trim()} onSave={() => { if (id) actions.renameCategory(id, name); }} onDone={onClose} />}
    >
      {id && (
        <div className="flex items-center gap-3 pb-2">
          <CategoryIcon id={id} size={44} />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Name der Kategorie"
            className="h-12 flex-1 rounded-2xl border border-line bg-surface-2 px-4 text-[15px] focus:border-accent/60 focus:outline-none"
          />
        </div>
      )}
    </Sheet>
  );
}
