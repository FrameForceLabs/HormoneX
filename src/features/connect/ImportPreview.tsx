import { useEffect, useMemo, useState } from 'react';
import { Sheet } from '../../ui/Sheet';
import { Switch } from '../../ui/fields';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/toast';
import { fmtDate } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { CATEGORY_LABEL, IMPORT_CATEGORIES, type HealthBatch, type ImportCategory } from '../../lib/health/model';
import { applyHealthImport, batchCounts, loadExisting, planHealthImport, type Existing } from '../../lib/health/merge';

/** Bei sehr vielen Werten (z. B. Blutzucker-Sensor) wird der Bereich nicht vorausgewählt */
const MANY = 2000;

export function ImportPreview({ batch, onClose, onDone }: { batch: HealthBatch; onClose: () => void; onDone?: () => void }) {
  const toast = useToast();
  const [now] = useState(() => Date.now());
  const [existing, setExisting] = useState<Existing | null>(null);
  const [busy, setBusy] = useState(false);
  const available = useMemo(() => batchCounts(batch), [batch]);
  const [cats, setCats] = useState<Set<ImportCategory>>(() => new Set(IMPORT_CATEGORIES.filter((c) => available[c] > 0 && available[c] <= MANY)));
  useEffect(() => { void loadExisting().then(setExisting); }, []);
  const plan = useMemo(() => (existing ? planHealthImport(batch, existing, { now, categories: cats }) : null), [batch, existing, now, cats]);

  const dates = [...batch.body.map((b) => b.date), ...batch.days.map((d) => d.date), ...batch.workouts.map((w) => w.date)].sort();
  const shown = IMPORT_CATEGORIES.filter((c) => available[c] > 0);

  const apply = async () => {
    if (!plan || busy) return;
    setBusy(true);
    try {
      const undo = await applyHealthImport(plan, batch.via, now);
      const parts = [plan.bodyAdd.length + plan.workoutsAdd.length + plan.daysPut.filter((d) => !d.before).length, plan.bodyUpdate.length + plan.daysPut.filter((d) => d.before).length];
      toast.show(`Aus Apple Health übernommen: ${parts[0]} neu${parts[1] ? `, ${parts[1]} aktualisiert` : ''}`, { undo });
      onDone?.();
      onClose();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Übernehmen fehlgeschlagen', { error: true });
    } finally { setBusy(false); }
  };

  return (
    <Sheet title="Aus Apple Health übernehmen" onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Abbrechen</button>
      <button className="btn primary" disabled={!plan || !plan.total || busy} onClick={() => void apply()}>{plan && plan.total ? `${fmtNum(plan.total, 0)} übernehmen` : 'Nichts Neues'}</button>
    </>}>
      <div className="stack">
        {dates.length ? <p className="small silver">Gefunden für {fmtDate(dates[0]!)} bis {fmtDate(dates[dates.length - 1]!)} · gelesen über {batch.via === 'export' ? 'Health-Export' : 'Kurzbefehl'}</p> : <p className="silver">Im Text oder in der Datei wurden keine passenden Werte gefunden.</p>}
        {shown.length ? (
          <ul className="list">
            {shown.map((c) => {
              const k = plan?.counts[c];
              const sub = !cats.has(c) ? 'wird nicht übernommen' : k ? [k.neu ? `${fmtNum(k.neu, 0)} neu` : null, k.geaendert ? `${fmtNum(k.geaendert, 0)} aktualisiert` : null, k.vorhanden ? `${fmtNum(k.vorhanden, 0)} schon vorhanden` : null].filter(Boolean).join(' · ') || 'nichts Neues' : '…';
              return (
                <li key={c} className="li li-static">
                  <Switch label={<>{CATEGORY_LABEL[c]} <span className="muted small num">({fmtNum(available[c], 0)})</span></>}
                    hint={<>{sub}{available[c] > MANY ? <><br />Sehr viele Werte (z. B. von einem Sensor) – nur bei Bedarf einschalten.</> : null}</>}
                    checked={cats.has(c)} onChange={(v) => setCats((x) => { const n = new Set(x); if (v) n.add(c); else n.delete(c); return n; })} />
                </li>
              );
            })}
          </ul>
        ) : null}
        {batch.warnings.map((w) => <div key={w} className="notice warn"><Icon name="alert" className="warn" /><span>{w}</span></div>)}
        <p className="xs muted">Schon vorhandene Werte (auch solche, die du in HormoneX erfasst und an Apple Health gesendet hast) werden erkannt und nicht doppelt gespeichert. Tageswerte der Ernährung werden durch den neuen Stand ersetzt. Übernommene Werte erscheinen als „aus Apple Health“ und lassen sich mit „Rückgängig“ wieder entfernen.</p>
      </div>
    </Sheet>
  );
}
