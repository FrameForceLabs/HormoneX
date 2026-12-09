import { describe, expect, it, vi, afterEach } from 'vitest';
import { mapProduct, productByBarcode, productUrl, searchFoods, searchUrl } from './off';

afterEach(() => vi.unstubAllGlobals());

describe('Open Food Facts', () => {
  it('sendet nur Suchbegriff bzw. Barcode', () => {
    const u = new URL(searchUrl('Haferflocken'));
    expect(u.searchParams.get('search_terms')).toBe('Haferflocken');
    expect([...u.searchParams.keys()].sort()).toEqual(['action', 'fields', 'json', 'page_size', 'search_simple', 'search_terms']);
    expect(productUrl('4000000000000')).toContain('/api/v2/product/4000000000000');
  });
  it('liest Nährwerte je 100 g, kJ als Rückfall', () => {
    const p = mapProduct({ code: '1', product_name: 'Test', brands: 'Marke, Zweit', nutriments: { 'energy-kj_100g': 418.4, proteins_100g: 10, carbohydrates_100g: '60,5', fat_100g: 7 } })!;
    expect(p.per100.kcal).toBe(100);
    expect(p.per100.carbs).toBe(60.5);
    expect(p.brand).toBe('Marke');
    expect(p.complete).toBe(true);
    expect(mapProduct({ code: '2', nutriments: {} })).toBeNull();
  });
  it('Suche und Barcode mit gemocktem fetch', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => url.includes('search.pl')
      ? { products: [{ code: '1', product_name: 'Skyr', nutriments: { 'energy-kcal_100g': 63, proteins_100g: 11, carbohydrates_100g: 4, fat_100g: 0.2 } }] }
      : { status: 1, product: { product_name: 'Quark', nutriments: { 'energy-kcal_100g': 67, proteins_100g: 12, carbohydrates_100g: 4, fat_100g: 0.3 } } } })));
    expect((await searchFoods('Skyr'))[0]!.per100.protein).toBe(11);
    expect((await productByBarcode('4011111111111'))!.name).toBe('Quark');
    await expect(productByBarcode('abc')).rejects.toThrow('Barcode');
  });
});
