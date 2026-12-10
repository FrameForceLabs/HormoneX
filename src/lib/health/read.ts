import type { ISODate } from '../date';
import type { HealthBatch } from './model';
import { HealthXmlScanner } from './xml';
import { listZip, streamZipEntry } from './zip';

const CHUNK = 1 << 20;
const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

export interface ReadOptions { from?: ISODate | null; today: ISODate; onProgress?: (fraction: number) => void }

/**
 * Apple-Health-Export einlesen: die ZIP-Datei aus „Alle Gesundheitsdaten exportieren“
 * oder die daraus entpackte export.xml. Alles passiert lokal im Browser.
 */
export async function readHealthFile(file: Blob, opts: ReadOptions): Promise<HealthBatch> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const scanner = new HealthXmlScanner({ from: opts.from ?? null, today: opts.today });
  const decoder = new TextDecoder('utf-8');
  let n = 0;
  const progress = async (f: number) => {
    opts.onProgress?.(Math.min(1, f));
    if (++n % 4 === 0) await yieldToUi();
  };
  if (head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04) {
    const entries = await listZip(file);
    const xml = entries.find((e) => /(^|\/)export\.xml$/i.test(e.name)) ?? entries.find((e) => /\.xml$/i.test(e.name) && !/cda/i.test(e.name));
    if (!xml) throw new Error('In der ZIP-Datei wurde keine export.xml gefunden. Bitte die Datei aus „Alle Gesundheitsdaten exportieren“ wählen.');
    await streamZipEntry(file, xml, (chunk, final) => scanner.push(decoder.decode(chunk, { stream: !final })), progress);
  } else {
    const first = new TextDecoder().decode(head);
    if (!first.startsWith('<') && !first.startsWith('﻿')) throw new Error('Diese Datei ist weder ein Apple-Health-Export (ZIP) noch eine export.xml.');
    for (let o = 0; o < file.size; o += CHUNK) {
      const chunk = new Uint8Array(await file.slice(o, o + CHUNK).arrayBuffer());
      scanner.push(decoder.decode(chunk, { stream: o + CHUNK < file.size }));
      await progress((o + chunk.length) / Math.max(1, file.size));
    }
  }
  opts.onProgress?.(1);
  return scanner.finish();
}
