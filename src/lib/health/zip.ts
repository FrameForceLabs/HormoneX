import { Inflate } from 'fflate';

/**
 * Minimaler ZIP-Leser für den Apple-Health-Export: liest das Inhaltsverzeichnis am Dateiende
 * (inklusive ZIP64) und entpackt genau einen Eintrag stückweise. Die Datei wird nie ganz in den
 * Speicher geladen. Über das Inhaltsverzeichnis sind die Größen exakt bekannt – auch wenn der
 * Export mit „Data Descriptors“ geschrieben wurde.
 */
export interface ZipEntry { name: string; method: number; compSize: number; size: number; localOffset: number }

const CHUNK = 1 << 20;

async function bytes(blob: Blob, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}
const u16 = (b: Uint8Array, o: number) => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number) => (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16)) + b[o + 3]! * 0x1000000;
const u64 = (b: Uint8Array, o: number) => u32(b, o) + u32(b, o + 4) * 0x100000000;

export class ZipError extends Error {}

export async function listZip(blob: Blob): Promise<ZipEntry[]> {
  const size = blob.size;
  const tailLen = Math.min(size, 65535 + 22 + 20);
  const tail = await bytes(blob, size - tailLen, size);
  // Ende-Kennung suchen. Passt die Kommentarlänge genau bis zum Dateiende, ist es die echte (nicht nur Text im Kommentar).
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail[i] !== 0x50 || tail[i + 1] !== 0x4b || tail[i + 2] !== 0x05 || tail[i + 3] !== 0x06) continue;
    if (eocd < 0) eocd = i;
    if (i + 22 + u16(tail, i + 20) === tail.length) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipError('Die ZIP-Datei ist unvollständig oder beschädigt.');
  let count = u16(tail, eocd + 10);
  let cdSize = u32(tail, eocd + 12);
  let cdOffset = u32(tail, eocd + 16);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const loc = eocd - 20;
    if (loc < 0 || u32(tail, loc) !== 0x07064b50) throw new ZipError('ZIP64-Verzeichnis nicht gefunden.');
    const z64At = u64(tail, loc + 8);
    const z = await bytes(blob, z64At, z64At + 56);
    if (u32(z, 0) !== 0x06064b50) throw new ZipError('ZIP64-Verzeichnis beschädigt.');
    count = u64(z, 32); cdSize = u64(z, 40); cdOffset = u64(z, 48);
  }
  const cd = await bytes(blob, cdOffset, cdOffset + cdSize);
  const dec = new TextDecoder();
  const out: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count && p + 46 <= cd.length; n++) {
    if (u32(cd, p) !== 0x02014b50) throw new ZipError('Inhaltsverzeichnis der ZIP-Datei beschädigt.');
    const method = u16(cd, p + 10);
    let compSize = u32(cd, p + 20);
    let usize = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28); const extraLen = u16(cd, p + 30); const commentLen = u16(cd, p + 32);
    let localOffset = u32(cd, p + 42);
    const name = dec.decode(cd.subarray(p + 46, p + 46 + nameLen));
    let e = p + 46 + nameLen;
    const extraEnd = e + extraLen;
    while (e + 4 <= extraEnd) {
      const id = u16(cd, e); const len = u16(cd, e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (usize === 0xffffffff) { usize = u64(cd, q); q += 8; }
        if (compSize === 0xffffffff) { compSize = u64(cd, q); q += 8; }
        if (localOffset === 0xffffffff) { localOffset = u64(cd, q); }
      }
      e += 4 + len;
    }
    out.push({ name, method, compSize, size: usize, localOffset });
    p = extraEnd + commentLen;
  }
  return out;
}

/** Entpackt einen Eintrag stückweise. onData bekommt die entpackten Bytes, onProgress den Anteil (0–1). */
export async function streamZipEntry(blob: Blob, entry: ZipEntry, onData: (chunk: Uint8Array, final: boolean) => void, onProgress?: (fraction: number) => void | Promise<void>): Promise<void> {
  const head = await bytes(blob, entry.localOffset, entry.localOffset + 30);
  if (u32(head, 0) !== 0x04034b50) throw new ZipError('Eintrag in der ZIP-Datei beschädigt.');
  const start = entry.localOffset + 30 + u16(head, 26) + u16(head, 28);
  const end = start + entry.compSize;
  if (entry.method !== 0 && entry.method !== 8) throw new ZipError('Diese ZIP-Komprimierung wird nicht unterstützt.');
  let inf: Inflate | null = null;
  if (entry.method === 8) {
    inf = new Inflate();
    inf.ondata = (d, final) => onData(d, final);
  }
  for (let o = start; o < end; o += CHUNK) {
    const chunk = await bytes(blob, o, Math.min(end, o + CHUNK));
    const last = o + CHUNK >= end;
    if (inf) inf.push(chunk, last); else onData(chunk, last);
    if (onProgress) await onProgress((Math.min(end, o + CHUNK) - start) / Math.max(1, entry.compSize));
  }
  if (entry.compSize === 0) { if (inf) inf.push(new Uint8Array(0), true); else onData(new Uint8Array(0), true); }
}
