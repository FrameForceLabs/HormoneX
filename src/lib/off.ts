/**
 * Open Food Facts. Es wird NUR der Suchbegriff bzw. der Barcode gesendet – keine weiteren Daten.
 * Endpunkte: Produkt per Barcode (API v2) und Volltextsuche (search.pl, JSON).
 * Werte werden vor dem Speichern angezeigt und sind änderbar.
 */
import type { Per100 } from '../db/types';

const BASE = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_de,brands,nutriments,serving_size,serving_quantity';

export interface OffProduct { code: string; name: string; brand?: string; per100: Per100; servingG: number | null; complete: boolean }

type Nutr = Record<string, number | string | undefined>;
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

export function mapProduct(p: Record<string, unknown>): OffProduct | null {
  const n = (p.nutriments ?? {}) as Nutr;
  const name = String(p.product_name_de || p.product_name || '').trim();
  if (!name) return null;
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null) { const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']); kcal = kj !== null ? kj / 4.184 : null; }
  const protein = num(n['proteins_100g']);
  const carbs = num(n['carbohydrates_100g']);
  const fat = num(n['fat_100g']);
  return {
    code: String(p.code ?? ''), name, brand: String(p.brands ?? '').split(',')[0]?.trim() || undefined,
    per100: { kcal: Math.round(kcal ?? 0), protein: protein ?? 0, carbs: carbs ?? 0, fat: fat ?? 0, fiber: num(n['fiber_100g']), sugar: num(n['sugars_100g']), salt: num(n['salt_100g']) },
    servingG: num(p.serving_quantity),
    complete: kcal !== null && protein !== null && carbs !== null && fat !== null
  };
}

async function getJson(url: string, ms = 12000): Promise<unknown> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json' } });
    if (r.status === 429) throw new Error('Open Food Facts begrenzt gerade die Anfragen. Bitte gleich noch einmal versuchen.');
    if (!r.ok) throw new Error(`Open Food Facts antwortet nicht (Fehler ${r.status}). Bitte später erneut versuchen oder Werte von Hand eingeben.`);
    return await r.json();
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw new Error('Zeitüberschreitung. Prüfe die Internetverbindung oder gib die Werte von Hand ein.');
    if (e instanceof TypeError) throw new Error('Keine Verbindung. Die Suche braucht Internet; eigene Lebensmittel funktionieren offline.');
    throw e;
  } finally { clearTimeout(t); }
}

export function searchUrl(term: string) {
  const q = new URLSearchParams({ search_terms: term.trim(), search_simple: '1', action: 'process', json: '1', page_size: '24', fields: FIELDS });
  return `${BASE}/cgi/search.pl?${q.toString()}`;
}
export function productUrl(code: string) {
  return `${BASE}/api/v2/product/${encodeURIComponent(code.trim())}?fields=${FIELDS}`;
}

export async function searchFoods(term: string): Promise<OffProduct[]> {
  if (term.trim().length < 2) return [];
  const j = (await getJson(searchUrl(term))) as { products?: Record<string, unknown>[] };
  return (j.products ?? []).map(mapProduct).filter((p): p is OffProduct => !!p);
}

export async function productByBarcode(code: string): Promise<OffProduct | null> {
  if (!/^\d{6,14}$/.test(code.trim())) throw new Error('Bitte einen gültigen Barcode (6–14 Ziffern) eingeben.');
  const j = (await getJson(productUrl(code))) as { status?: number; product?: Record<string, unknown> };
  if (!j.product || j.status === 0) return null;
  return mapProduct({ ...j.product, code });
}
