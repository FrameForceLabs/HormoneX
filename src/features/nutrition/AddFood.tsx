import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '../../ui/Sheet';
import { Field, NumField, NumberInput, Segmented, TextField, SearchField } from '../../ui/fields';
import { db } from '../../db/db';
import type { Food, Meal, MealItem, Per100 } from '../../db/types';
import { MEAL_LABEL } from '../../db/types';
import { fmtNum, round } from '../../lib/num';
import { Icon } from '../../ui/Icon';
import { C } from '../../ui/tokens';
import { useGuard } from '../../lib/hooks';
import { useToast } from '../../ui/toast';
import { uid } from '../../lib/id';
import { productByBarcode, searchFoods, type OffProduct } from '../../lib/off';
import { itemMacros, kcalFromMacros } from '../../lib/nutrition';

type Step = { kind: 'list' } | { kind: 'amount'; food: Food; isNew: boolean };

export function AddFoodSheet({ date, meal, onClose, existing }: { date: string; meal: Meal; onClose: () => void; existing?: MealItem }) {
  const [tab, setTab] = useState<'meine' | 'online' | 'scan' | 'manuell'>('meine');
  const [step, setStep] = useState<Step>({ kind: 'list' });
  const [m, setM] = useState<Meal>(meal);
  if (existing) return <EditItem item={existing} onClose={onClose} />;
  if (step.kind === 'amount') return <AmountStep food={step.food} isNew={step.isNew} date={date} meal={m} onBack={() => setStep({ kind: 'list' })} onClose={onClose} />;
  const pick = (food: Food, isNew = false) => setStep({ kind: 'amount', food, isNew });
  return (
    <Sheet title={`Zu ${MEAL_LABEL[m]} hinzufügen`} onClose={onClose}>
      <div className="stack">
        <div className="chips">{(Object.keys(MEAL_LABEL) as Meal[]).map((x) => <button key={x} className="chip" aria-pressed={x === m} onClick={() => setM(x)}>{MEAL_LABEL[x]}</button>)}</div>
        <Segmented label="Quelle" value={tab} onChange={setTab} options={[{ value: 'meine', label: 'Meine' }, { value: 'online', label: 'Suche' }, { value: 'scan', label: 'Scan' }, { value: 'manuell', label: 'Manuell' }]} />
        {tab === 'meine' ? <MyFoods onPick={(f) => pick(f)} /> : null}
        {tab === 'online' ? <OnlineSearch onPick={(p) => pick(offToFood(p), true)} /> : null}
        {tab === 'scan' ? <BarcodeTab onPick={(p) => pick(offToFood(p), true)} onManual={() => setTab('manuell')} /> : null}
        {tab === 'manuell' ? <FoodEditor onSave={(f) => pick(f, true)} submitLabel="Weiter zur Menge" /> : null}
      </div>
    </Sheet>
  );
}

export function offToFood(p: OffProduct): Food {
  return { id: uid(), name: p.name, brand: p.brand, barcode: p.code || null, per100: p.per100, servingG: p.servingG, source: 'openfoodfacts', favorite: false, createdAt: Date.now() };
}

function MyFoods({ onPick }: { onPick: (f: Food) => void }) {
  const foods = useLiveQuery(() => db.foods.toArray(), []) ?? [];
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return foods.filter((f) => !s || f.name.toLowerCase().includes(s) || f.brand?.toLowerCase().includes(s))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.lastUsed ?? 0) - (a.lastUsed ?? 0) || a.name.localeCompare(b.name, 'de'));
  }, [foods, q]);
  return (
    <div className="stack tight">
      <input className="input" placeholder="Meine Lebensmittel durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Meine Lebensmittel durchsuchen" />
      {list.length ? (
        <ul className="list">
          {list.slice(0, 60).map((f) => (
            <li key={f.id}><button className="li" onClick={() => onPick(f)}>
              {f.favorite ? <Icon name="star" size={18} className="warn" /> : <Icon name={f.source === 'rezept' ? 'list' : 'nutrition'} size={18} className="muted" />}
              <div className="li-main"><div className="li-title">{f.name}</div><div className="li-sub">{f.brand ? `${f.brand} · ` : ''}{fmtNum(f.per100.kcal, 0)} kcal · E {fmtNum(f.per100.protein, 1)} g je 100 g</div></div>
            </button></li>
          ))}
        </ul>
      ) : <p className="small muted">{foods.length ? 'Nichts gefunden.' : 'Noch keine eigenen Lebensmittel. Nutze die Suche, den Scan oder lege eines manuell an – es wird hier gemerkt.'}</p>}
    </div>
  );
}

function OnlineSearch({ onPick }: { onPick: (p: OffProduct) => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<OffProduct[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [run, busy] = useGuard(async () => {
    setErr(null);
    try { setRes(await searchFoods(q)); } catch (e) { setErr(e instanceof Error ? e.message : 'Suche fehlgeschlagen.'); }
  });
  return (
    <div className="stack tight">
      <form className="row" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <SearchField className="grow" placeholder="z. B. Skyr, Haferflocken" value={q} onChange={setQ} ariaLabel="Open Food Facts durchsuchen" />
        <button className="btn primary" disabled={busy || q.trim().length < 2} type="submit"><Icon name="search" size={18} /> Suchen</button>
      </form>
      <p className="xs muted">Suche über Open Food Facts. Es wird nur der Suchbegriff gesendet. Werte stammen aus einer offenen Datenbank – bitte vor dem Speichern prüfen.</p>
      {err ? <div className="notice warn"><Icon name="alert" className="warn" /><span>{err}</span></div> : null}
      {busy ? <p className="small muted">Suche läuft …</p> : null}
      {res && !res.length ? <p className="small muted">Keine Treffer. Anderen Begriff versuchen oder manuell anlegen.</p> : null}
      {res?.length ? (
        <ul className="list">
          {res.map((p) => (
            <li key={p.code + p.name}><button className="li" onClick={() => onPick(p)}>
              <div className="li-main"><div className="li-title">{p.name}</div><div className="li-sub">{p.brand ? `${p.brand} · ` : ''}{fmtNum(p.per100.kcal, 0)} kcal je 100 g{p.complete ? '' : ' · unvollständig'}</div></div>
            </button></li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Barcode-Scan mit Kamera (ZXing, läuft auch in iPhone-Safari); sonst Handeingabe */
function BarcodeTab({ onPick, onManual }: { onPick: (p: OffProduct) => void; onManual: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const controls = useRef<{ stop: () => void } | null>(null);

  const [lookup, busy] = useGuard(async (c: string) => {
    setErr(null); setNotFound(false);
    try {
      const p = await productByBarcode(c);
      if (p) onPick(p); else setNotFound(true);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Abfrage fehlgeschlagen.'); }
  });

  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setErr('Kamera nicht verfügbar. Bitte Barcode eintippen.'); setScanning(false); return; }
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        const c = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, videoRef.current!, (result) => {
          if (result && !cancelled) {
            const text = result.getText();
            controls.current?.stop(); setScanning(false); setCode(text); void lookup(text);
          }
        });
        if (cancelled) c.stop(); else controls.current = c;
      } catch {
        setErr('Kein Kamerazugriff. Erlaube die Kamera oder tippe den Barcode ein.');
        setScanning(false);
      }
    })();
    return () => { cancelled = true; controls.current?.stop(); controls.current = null; };
  }, [scanning, lookup]);

  return (
    <div className="stack tight">
      {scanning ? (
        <div className="camera" style={{ aspectRatio: '4 / 3' }}>
          <video ref={videoRef} playsInline muted />
          <svg className="guides" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><rect x="60" y="110" width="280" height="80" rx="10" fill="none" style={{ stroke: C.accent }} strokeWidth="2" /></svg>
        </div>
      ) : null}
      <button className="btn" onClick={() => { setErr(null); setScanning(!scanning); }}><Icon name="barcode" /> {scanning ? 'Scan beenden' : 'Kamera-Scan starten'}</button>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void lookup(code); }}>
        <input className="input grow" inputMode="numeric" placeholder="Barcode eintippen" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Barcode" />
        <button className="btn primary" type="submit" disabled={busy || code.length < 6}>Abrufen</button>
      </form>
      <p className="xs muted">Es wird nur der Barcode an Open Food Facts gesendet.</p>
      {err ? <div className="notice warn"><Icon name="alert" className="warn" /><span>{err}</span></div> : null}
      {notFound ? <div className="notice"><Icon name="info" className="muted" /><span>Produkt nicht gefunden. <button className="btn ghost sm" onClick={onManual}>Manuell anlegen</button></span></div> : null}
    </div>
  );
}

/** Lebensmittel-Werte je 100 g bearbeiten (auch zum Prüfen von Suchtreffern) */
export function FoodEditor({ initial, onSave, submitLabel = 'Speichern' }: { initial?: Food; onSave: (f: Food) => void; submitLabel?: string }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [p, setP] = useState<Per100>(initial?.per100 ?? { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: null, sugar: null, salt: null });
  const [serving, setServing] = useState<number | null>(initial?.servingG ?? null);
  const [err, setErr] = useState<string | null>(null);
  const macroKcal = kcalFromMacros(p.protein, p.carbs, p.fat);
  const off = p.kcal > 0 && Math.abs(macroKcal - p.kcal) / p.kcal > 0.2;
  const submit = () => {
    if (!name.trim()) { setErr('Bitte einen Namen eingeben.'); return; }
    if (p.kcal < 0 || p.kcal > 950 || p.protein + p.carbs + p.fat > 101) { setErr('Bitte die Werte je 100 g prüfen (max. 100 g Nährstoffe, max. 950 kcal).'); return; }
    onSave({ id: initial?.id ?? uid(), name: name.trim(), brand: brand.trim() || undefined, barcode: initial?.barcode ?? null, per100: p, servingG: serving, source: initial?.source ?? 'eigen', favorite: initial?.favorite ?? false, recipeId: initial?.recipeId ?? null, lastUsed: initial?.lastUsed, createdAt: initial?.createdAt ?? Date.now() });
  };
  return (
    <div className="stack">
      <TextField label="Name" value={name} onChange={setName} maxLength={100} error={err && !name.trim() ? err : null} />
      <TextField label="Marke (optional)" value={brand} onChange={setBrand} maxLength={60} />
      <div className="caps">Nährwerte je 100 g</div>
      <div className="form-row">
        <NumField label="Energie" unit="kcal" value={p.kcal} onChange={(v) => setP({ ...p, kcal: v ?? 0 })} decimals={0} />
        <NumField label="Eiweiß" unit="g" value={p.protein} onChange={(v) => setP({ ...p, protein: v ?? 0 })} decimals={1} />
        <NumField label="Kohlenhydrate" unit="g" value={p.carbs} onChange={(v) => setP({ ...p, carbs: v ?? 0 })} decimals={1} />
        <NumField label="Fett" unit="g" value={p.fat} onChange={(v) => setP({ ...p, fat: v ?? 0 })} decimals={1} />
        <NumField label="Ballaststoffe" unit="g" value={p.fiber ?? null} onChange={(v) => setP({ ...p, fiber: v })} decimals={1} />
        <NumField label="Zucker" unit="g" value={p.sugar ?? null} onChange={(v) => setP({ ...p, sugar: v })} decimals={1} />
        <NumField label="Salz" unit="g" value={p.salt ?? null} onChange={(v) => setP({ ...p, salt: v })} decimals={2} />
        <NumField label="Portion" unit="g" value={serving} onChange={setServing} decimals={0} />
      </div>
      {off ? <div className="notice warn"><Icon name="alert" className="warn" /><span>Aus den Makros ergeben sich etwa {fmtNum(macroKcal, 0)} kcal statt {fmtNum(p.kcal, 0)} kcal. Bitte die Angaben prüfen.</span></div> : null}
      {err && name.trim() ? <span className="err small danger" role="alert">{err}</span> : null}
      <button className="btn primary" onClick={submit}>{submitLabel}</button>
    </div>
  );
}

function AmountStep({ food, isNew, date, meal, onBack, onClose }: { food: Food; isNew: boolean; date: string; meal: Meal; onBack: () => void; onClose: () => void }) {
  const toast = useToast();
  const [f, setF] = useState(food);
  const [editing, setEditing] = useState(isNew && food.source === 'openfoodfacts');
  const [grams, setGrams] = useState<number | null>(food.servingG ?? 100);
  const [id] = useState(uid);
  const mac = itemMacros({ grams: grams ?? 0, per100: f.per100 });
  const [save, busy] = useGuard(async () => {
    if (!grams || grams <= 0 || grams > 5000) { toast.show('Bitte eine Menge zwischen 1 und 5000 g eingeben.', { error: true }); return; }
    await db.transaction('rw', db.foods, db.mealItems, async () => {
      await db.foods.put({ ...f, lastUsed: Date.now() });
      await db.mealItems.put({ id, date, meal, foodId: f.id, name: f.brand ? `${f.name} (${f.brand})` : f.name, grams, per100: f.per100, createdAt: Date.now() });
    });
    toast.show(`${f.name} hinzugefügt`);
    onClose();
  });
  if (editing) {
    return (
      <Sheet title="Werte prüfen" onClose={onClose}>
        <p className="small muted" style={{ marginBottom: 12 }}>Werte aus Open Food Facts. Bitte mit der Verpackung vergleichen und bei Bedarf korrigieren.</p>
        <FoodEditor initial={f} submitLabel="Werte übernehmen" onSave={(nf) => { setF(nf); setEditing(false); }} />
      </Sheet>
    );
  }
  return (
    <Sheet title={f.name} onClose={onClose} footer={<><button className="btn" onClick={onBack}>Zurück</button><button className="btn primary" disabled={busy} onClick={() => void save()}>Hinzufügen</button></>}>
      <div className="stack">
        <div className="row between"><span className="small muted">{f.brand ?? (f.source === 'rezept' ? 'Rezept' : 'eigenes Lebensmittel')} · je 100 g: {fmtNum(f.per100.kcal, 0)} kcal</span>
          <button className="btn ghost sm" onClick={() => setEditing(true)}><Icon name="edit" size={16} /> Werte</button></div>
        <Field label="Menge">
          <NumberInput value={grams} onChange={setGrams} unit="g" decimals={1} ariaLabel="Menge in Gramm" />
        </Field>
        {f.servingG ? <div className="chips">{[0.5, 1, 2].map((k) => <button key={k} className="chip" onClick={() => setGrams(round(f.servingG! * k, 1))}>{fmtNum(k, 1)} Portion ({fmtNum(f.servingG! * k, 0)} g)</button>)}</div> : null}
        <div className="kpis">
          <div className="kpi"><div className="label">Energie</div><div className="mid num">{fmtNum(mac.kcal, 0)} kcal</div></div>
          <div className="kpi"><div className="label">Eiweiß</div><div className="mid num">{fmtNum(mac.protein, 1)} g</div></div>
          <div className="kpi"><div className="label">Kohlenhydr.</div><div className="mid num">{fmtNum(mac.carbs, 1)} g</div></div>
          <div className="kpi"><div className="label">Fett</div><div className="mid num">{fmtNum(mac.fat, 1)} g</div></div>
        </div>
        <button className="btn ghost" onClick={() => setF({ ...f, favorite: !f.favorite })}><Icon name="star" size={18} className={f.favorite ? 'warn' : ''} /> {f.favorite ? 'Favorit' : 'Als Favorit merken'}</button>
      </div>
    </Sheet>
  );
}

function EditItem({ item, onClose }: { item: MealItem; onClose: () => void }) {
  const toast = useToast();
  const [grams, setGrams] = useState<number | null>(item.grams);
  const mac = itemMacros({ grams: grams ?? 0, per100: item.per100 });
  const [save, busy] = useGuard(async () => {
    if (!grams || grams <= 0) return;
    await db.mealItems.update(item.id, { grams });
    toast.show('Menge geändert');
    onClose();
  });
  return (
    <Sheet title={item.name} onClose={onClose} footer={<>
      <button className="btn danger" onClick={async () => { await db.mealItems.delete(item.id); toast.show('Entfernt', { undo: async () => { await db.mealItems.put(item); } }); onClose(); }}><Icon name="trash" /> Entfernen</button>
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        <Field label="Menge"><NumberInput value={grams} onChange={setGrams} unit="g" decimals={1} ariaLabel="Menge in Gramm" /></Field>
        <p className="silver num">{fmtNum(mac.kcal, 0)} kcal · E {fmtNum(mac.protein, 1)} g · K {fmtNum(mac.carbs, 1)} g · F {fmtNum(mac.fat, 1)} g</p>
      </div>
    </Sheet>
  );
}
