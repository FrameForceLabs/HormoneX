import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { actions, useStore } from '../data/store';
import { useCategoryName, useToday } from '../hooks/useData';
import { CATEGORIES, CATEGORY_ORDER } from '../lib/categories';
import { addDays, formatDate } from '../lib/format';
import type { CategoryId } from '../lib/types';
import { AnimatedCheck } from './ui/Check';
import { SaveButton } from './ui/SaveButton';
import { Sheet } from './ui/Sheet';
import { Switch } from './ui/Switch';

/** Sheets, die von überall geöffnet werden können (Wischgesten, Banner …) */
export function GlobalSheets() {
  const sheet = useStore((s) => s.sheet);
  const close = actions.closeSheet;
  return (
    <>
      <CategorySheet txId={sheet?.type === 'category' ? sheet.txId : null} onClose={close} />
      <NoteSheet txId={sheet?.type === 'note' ? sheet.txId : null} onClose={close} />
      <TanSheet open={sheet?.type === 'tan'} onClose={close} />
    </>
  );
}

// ------------------------------------------------------------ Kategorie

function CategorySheet({ txId, onClose }: { txId: string | null; onClose: () => void }) {
  const tx = useStore((s) => (txId ? s.data?.transactions.find((t) => t.id === txId) : undefined));
  const sameMerchant = useStore((s) => (tx ? s.data?.transactions.filter((t) => t.merchant === tx.merchant && t.kind === 'ausgabe').length ?? 0 : 0));
  const nameOf = useCategoryName();
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    if (tx) {
      setCat(tx.category);
      setRemember(true);
    }
  }, [tx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    if (!tx || !cat) return;
    actions.setCategory(tx.id, cat, remember);
    actions.toast(remember ? `Gemerkt: ${tx.merchant} → ${nameOf(cat)}` : `Kategorie: ${nameOf(cat)}`);
  };

  return (
    <Sheet
      open={!!tx}
      onClose={onClose}
      title="Kategorie ändern"
      subtitle={tx ? `${tx.merchant}` : undefined}
      footer={<SaveButton onSave={save} onDone={onClose} disabled={!cat || cat === tx?.category} />}
    >
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Kategorie">
        {CATEGORY_ORDER.map((id) => {
          const c = CATEGORIES[id];
          const Icon = c.icon;
          const active = cat === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setCat(id)}
              className={`relative flex items-center gap-2.5 rounded-2xl border px-3 py-3 text-left text-sm font-medium transition-colors ${
                active ? 'border-transparent bg-surface-3' : 'border-line bg-surface-2/60 hover:bg-surface-2'
              }`}
            >
              {active && (
                <motion.span layoutId="cat-pick" className="absolute inset-0 rounded-2xl ring-2" style={{ '--tw-ring-color': c.color } as CSSProperties} />
              )}
              <span className="grid size-8 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${c.color} 20%, transparent)`, color: c.color }}>
                <Icon size={16} strokeWidth={2.2} />
              </span>
              <span className="flex-1 truncate">{nameOf(id)}</span>
              {active && <Check size={16} className="text-fg" />}
            </button>
          );
        })}
      </div>
      {tx && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface-2/60 px-4 py-3">
          <div className="flex-1 text-sm">
            <p className="font-medium">Für {tx.merchant} merken</p>
            <p className="text-xs text-muted">
              Gilt für künftige Zahlungen{sameMerchant > 1 ? ` und ${sameMerchant - 1} bisherige` : ''}.
            </p>
          </div>
          <Switch checked={remember} onChange={setRemember} label={`Kategorie für ${tx.merchant} merken`} />
        </div>
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------ Notiz

const NOTE_SUGGESTIONS = ['Geschenk', 'Urlaub', 'Geschäftlich', 'Mit Freunden geteilt', 'Einmalig'];

function NoteSheet({ txId, onClose }: { txId: string | null; onClose: () => void }) {
  const tx = useStore((s) => (txId ? s.data?.transactions.find((t) => t.id === txId) : undefined));
  const [note, setNote] = useState('');
  useEffect(() => {
    if (tx) setNote(tx.note ?? '');
  }, [tx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet
      open={!!tx}
      onClose={onClose}
      title="Notiz"
      subtitle={tx?.merchant}
      footer={<SaveButton onSave={() => tx && actions.setNote(tx.id, note)} onDone={onClose} disabled={note === (tx?.note ?? '')} />}
    >
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        placeholder="Wofür war das?"
        aria-label="Notiz"
        className="w-full resize-none rounded-2xl border border-line bg-surface-2 px-4 py-3 text-[15px] placeholder:text-subtle focus:border-accent/60 focus:outline-none"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {NOTE_SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setNote((n) => (n ? `${n}, ${s}` : s))}
            className="rounded-full border border-line bg-surface-2/60 px-3 py-1.5 text-xs font-medium text-muted hover:text-fg"
          >
            + {s}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------ TAN-Freigabe (Demo des Ablaufs aus Phase 4)

type TanStep = 'intro' | 'waiting' | 'done';

/**
 * So wird später die „decoupled“ TAN-Freigabe aussehen:
 * Backend startet den Abruf → Bank schickt Auftrag an VR SecureGo plus →
 * die App fragt alle paar Sekunden nach, bis du freigegeben hast.
 */
function TanSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const reduce = useReducedMotion();
  const today = useToday();
  const [step, setStep] = useState<TanStep>('intro');

  useEffect(() => {
    if (open) setStep('intro');
  }, [open]);

  useEffect(() => {
    if (step !== 'waiting') return;
    // Demo: nach 4,5 Sekunden „freigegeben“
    const t = setTimeout(() => {
      actions.renewTan();
      setStep('done');
    }, 4500);
    return () => clearTimeout(t);
  }, [step]);

  return (
    <Sheet open={open} onClose={onClose} title="Bankzugang erneuern" subtitle="LIGA Bank · FinTS">
      <AnimatePresence mode="wait" initial={false}>
        {step === 'intro' && (
          <motion.div key="intro" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="pb-2">
            <div className="flex gap-3 rounded-2xl bg-surface-2/60 p-4">
              <ShieldCheck className="mt-0.5 shrink-0 text-accent-ink" size={22} />
              <p className="text-sm text-muted">
                Banken verlangen alle <span className="font-medium text-fg">180 Tage</span> eine neue Freigabe, damit Kontofluss deine Umsätze
                weiter abrufen darf. Das dauert nur einen Moment in der App <span className="font-medium text-fg">VR SecureGo plus</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep('waiting')}
              className="mt-5 h-12 w-full rounded-full bg-accent font-semibold text-on-accent shadow-[0_8px_24px_-8px_rgb(61_220_151/0.6)]"
            >
              Freigabe anfordern
            </button>
          </motion.div>
        )}

        {step === 'waiting' && (
          <motion.div key="wait" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="flex flex-col items-center pt-2 pb-4 text-center">
            <div className="relative grid size-28 place-items-center">
              {!reduce &&
                [0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="absolute inset-0 rounded-full border-2 border-accent/50"
                    initial={{ scale: 0.55, opacity: 0.8 }}
                    animate={{ scale: 1.25, opacity: 0 }}
                    transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.7, ease: 'easeOut' }}
                  />
                ))}
              <span className="grid size-16 place-items-center rounded-2xl bg-accent/15 text-accent-ink">
                <Smartphone size={30} />
              </span>
            </div>
            <p className="mt-4 text-lg font-semibold" role="status">
              Bitte in SecureGo plus freigeben
            </p>
            <p className="mt-1 max-w-xs text-sm text-muted">Öffne die App auf deinem iPhone und bestätige den Auftrag „Kontofluss – Umsatzabruf“. Wir machen danach automatisch weiter.</p>
            <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="size-1.5 rounded-full bg-muted"
                  animate={reduce ? undefined : { opacity: [0.25, 1, 0.25] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
                />
              ))}
            </div>
            <button type="button" onClick={() => setStep('intro')} className="mt-5 text-sm font-medium text-muted hover:text-fg">
              Abbrechen
            </button>
          </motion.div>
        )}

        {step === 'done' && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center pt-2 pb-4 text-center">
            <AnimatedCheck size={72} className="text-accent" />
            <p className="mt-4 text-lg font-semibold">Freigegeben!</p>
            <p className="mt-1 text-sm text-muted">Der Zugang gilt jetzt bis {formatDate(addDays(today, 180))}. Wir erinnern dich 7 Tage vorher.</p>
            <button type="button" onClick={onClose} className="mt-5 h-12 w-full rounded-full bg-surface-2 font-semibold">
              Fertig
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}
