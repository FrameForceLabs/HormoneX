import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import type { Food, Recipe, RecipeItem } from '../../db/types';
import { Empty, PageTitle, SectionHead } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { FoodEditor } from './AddFood';
import { useToast } from '../../ui/toast';
import { fmtNum, round } from '../../lib/num';
import { NumField, NumberInput, TextField, SearchField } from '../../ui/fields';
import { uid } from '../../lib/id';
import { useGuard } from '../../lib/hooks';
import { sumMacros } from '../../lib/nutrition';

export default function Foods() {
  const foods = useLiveQuery(() => db.foods.orderBy('name').toArray(), []) ?? [];
  const recipes = useLiveQuery(() => db.recipes.toArray(), []) ?? [];
  const [q, setQ] = useState('');
  const [pop, setPop] = useState<string | null>(null);
  const [edit, setEdit] = useState<Food | 'new' | null>(null);
  const [recipe, setRecipe] = useState<Recipe | 'new' | null>(null);
  const toast = useToast();
  const list = foods.filter((f) => f.source !== 'rezept' && (!q.trim() || f.name.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <Page title="Lebensmittel" back="/ernaehrung">
      <div className="stack loose">
        <PageTitle action={<button className="btn tinted pill" onClick={() => setEdit('new')}><Icon name="plus" size={20} /> Lebensmittel</button>}>Lebensmittel und Rezepte</PageTitle>
        <section className="section">
          <SectionHead title="Rezepte" action={<button className="btn ghost sm" onClick={() => setRecipe('new')}><Icon name="plus" size={18} /> Rezept</button>} />
          {recipes.length ? (
            <ul className="list">{recipes.map((r) => <li key={r.id}><button className="li" onClick={() => setRecipe(r)}><Icon name="list" className="silver" /><div className="li-main"><div className="li-title">{r.name}</div><div className="li-sub">{r.items.length} Zutaten · {fmtNum(r.totalGrams, 0)} g gesamt</div></div><Icon name="chevR" size={18} className="muted" /></button></li>)}</ul>
          ) : <p className="small muted">Rezepte aus eigenen Lebensmitteln zusammenstellen; sie erscheinen dann wie ein Lebensmittel mit Werten je 100 g.</p>}
        </section>
        <section className="section">
          <SectionHead title="Lebensmittel" />
          <SearchField placeholder="Suchen" value={q} onChange={setQ} ariaLabel="Lebensmittel suchen" />
          {list.length ? (
            <ul className="list">
              {list.map((f) => (
                <li key={f.id} className="li li-static">
                  <button className={'icon-btn' + (pop === f.id ? ' pop' : '')} aria-label={f.favorite ? `${f.name} nicht mehr Favorit` : `${f.name} als Favorit`} aria-pressed={f.favorite} onClick={() => { setPop(f.favorite ? null : f.id); void db.foods.update(f.id, { favorite: !f.favorite }); }}><Icon name="star" size={20} className={f.favorite ? 'warn' : 'muted'} /></button>
                  <button className="li-main" style={{ background: 'none', border: 0, color: 'inherit', textAlign: 'left', cursor: 'pointer', padding: 0 }} onClick={() => setEdit(f)}>
                    <div className="li-title">{f.name}</div><div className="li-sub">{f.brand ? `${f.brand} · ` : ''}{fmtNum(f.per100.kcal, 0)} kcal · E {fmtNum(f.per100.protein, 1)} · K {fmtNum(f.per100.carbs, 1)} · F {fmtNum(f.per100.fat, 1)}{f.source === 'openfoodfacts' ? ' · Open Food Facts' : ''}</div>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Empty text={foods.length ? 'Nichts gefunden.' : 'Noch keine Lebensmittel. Sie entstehen auch automatisch, wenn du etwas über die Suche oder den Scan hinzufügst.'} />}
        </section>
      </div>
      {edit ? (
        <Sheet title={edit === 'new' ? 'Neues Lebensmittel' : 'Lebensmittel bearbeiten'} onClose={() => setEdit(null)} footer={edit !== 'new' ? <button className="btn danger" onClick={async () => { const f = edit; await db.foods.delete(f.id); toast.show('Gelöscht', { undo: async () => { await db.foods.put(f); } }); setEdit(null); }}><Icon name="trash" /> Löschen</button> : undefined}>
          <FoodEditor initial={edit === 'new' ? undefined : edit} onSave={async (f) => { await db.foods.put(f); toast.show('Gespeichert'); setEdit(null); }} />
          {edit !== 'new' ? <p className="xs muted mt2">Bereits erfasste Mahlzeiten behalten ihre damaligen Werte.</p> : null}
        </Sheet>
      ) : null}
      {recipe ? <RecipeEditor recipe={recipe === 'new' ? undefined : recipe} foods={foods.filter((f) => f.source !== 'rezept')} onClose={() => setRecipe(null)} /> : null}
    </Page>
  );
}

function RecipeEditor({ recipe, foods, onClose }: { recipe?: Recipe; foods: Food[]; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(recipe?.name ?? '');
  const [items, setItems] = useState<RecipeItem[]>(recipe?.items ?? []);
  const [total, setTotal] = useState<number | null>(recipe?.totalGrams ?? null);
  const [q, setQ] = useState('');
  const raw = items.reduce((a, i) => a + i.grams, 0);
  const mac = sumMacros(items);
  const weight = total && total > 0 ? total : raw;
  const per100 = useMemo(() => weight > 0 ? { kcal: round(mac.kcal / weight * 100, 0), protein: round(mac.protein / weight * 100, 1), carbs: round(mac.carbs / weight * 100, 1), fat: round(mac.fat / weight * 100, 1) } : null, [mac, weight]);
  const matches = q.trim() ? foods.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  const [id] = useState(() => recipe?.id ?? uid());
  const [save, busy] = useGuard(async () => {
    if (!name.trim() || !items.length || !per100) { toast.show('Bitte Namen und mindestens eine Zutat angeben.', { error: true }); return; }
    await db.transaction('rw', db.recipes, db.foods, async () => {
      await db.recipes.put({ id, name: name.trim(), items, totalGrams: weight, createdAt: recipe?.createdAt ?? Date.now() });
      const existing = await db.foods.filter((f) => f.recipeId === id).first();
      await db.foods.put({ id: existing?.id ?? uid(), name: name.trim(), per100, servingG: null, source: 'rezept', favorite: existing?.favorite ?? false, recipeId: id, createdAt: existing?.createdAt ?? Date.now() });
    });
    toast.show('Rezept gespeichert');
    onClose();
  });
  return (
    <Sheet title={recipe ? 'Rezept bearbeiten' : 'Neues Rezept'} onClose={onClose} footer={<>
      {recipe ? <button className="btn danger" onClick={async () => { const f = await db.foods.filter((x) => x.recipeId === recipe.id).first(); await db.recipes.delete(recipe.id); if (f) await db.foods.delete(f.id); toast.show('Rezept gelöscht', { undo: async () => { await db.recipes.put(recipe); if (f) await db.foods.put(f); } }); onClose(); }}><Icon name="trash" /> Löschen</button> : <button className="btn" onClick={onClose}>Abbrechen</button>}
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        <TextField label="Name" value={name} onChange={setName} maxLength={80} />
        <div className="field"><label htmlFor="rq">Zutat hinzufügen</label><input id="rq" className="input" placeholder="Eigene Lebensmittel durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {matches.length ? <ul className="list">{matches.map((f) => <li key={f.id}><button className="li" onClick={() => { setItems([...items, { foodId: f.id, name: f.name, grams: 100, per100: f.per100 }]); setQ(''); }}><span className="li-main li-title">{f.name}</span><Icon name="plus" size={18} className="accent" /></button></li>)}</ul> : null}
        {!foods.length ? <p className="small muted">Lege zuerst Lebensmittel an.</p> : null}
        {items.length ? (
          <ul className="list">
            {items.map((i, idx) => (
              <li key={idx} className="li li-static" style={{ gap: 8 }}>
                <span className="li-main li-title">{i.name}</span>
                <div style={{ width: 110 }}><NumberInput value={i.grams} unit="g" decimals={0} ariaLabel={`Menge ${i.name}`} onChange={(g) => setItems(items.map((x, j) => (j === idx ? { ...x, grams: g ?? 0 } : x)))} /></div>
                <button className="icon-btn" aria-label={`${i.name} entfernen`} onClick={() => setItems(items.filter((_, j) => j !== idx))}><Icon name="close" size={18} /></button>
              </li>
            ))}
          </ul>
        ) : null}
        <NumField label="Gewicht nach dem Kochen (optional)" unit="g" value={total} onChange={setTotal} decimals={0} hint={`Ohne Angabe zählt die Summe der Zutaten: ${fmtNum(raw, 0)} g.`} />
        {per100 ? <p className="silver num">Je 100 g: {fmtNum(per100.kcal, 0)} kcal · E {fmtNum(per100.protein, 1)} · K {fmtNum(per100.carbs, 1)} · F {fmtNum(per100.fat, 1)}</p> : null}
      </div>
    </Sheet>
  );
}
