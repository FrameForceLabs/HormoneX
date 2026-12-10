import { deflateSync } from 'fflate';

/**
 * Kleiner ZIP-Schreiber nur für Tests: erzeugt Archive so, wie sie in der Praxis vorkommen –
 * mit „Data Descriptors“ (Größen erst hinter den Daten, wie beim Schreiben in einen Stream),
 * mit ZIP64-Verzeichnis und mit zusätzlichen Extra-Feldern vor dem ZIP64-Feld.
 */
export interface ZipFileSpec { name: string; data: Uint8Array; method?: 0 | 8 }
export interface ZipBuildOptions { zip64?: boolean; dataDescriptor?: boolean; comment?: string; timestampExtra?: boolean }

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

class Writer {
  private parts: number[] = [];
  u16(v: number) { this.parts.push(v & 0xff, (v >>> 8) & 0xff); return this; }
  u32(v: number) { this.parts.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff); return this; }
  u64(v: number) { this.u32(v % 0x100000000); this.u32(Math.floor(v / 0x100000000)); return this; }
  bytes(b: Uint8Array) { for (const x of b) this.parts.push(x); return this; }
  get length() { return this.parts.length; }
  done() { return Uint8Array.from(this.parts); }
}

const DOS_TIME = (8 << 11) | (30 << 5); // 08:30
const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 9; // 2026-12-09
const enc = new TextEncoder();

export function buildZip(files: ZipFileSpec[], opts: ZipBuildOptions = {}): Uint8Array {
  const out = new Writer();
  const central = new Writer();
  const flags = (opts.dataDescriptor ? 0x0008 : 0) | 0x0800;
  const version = opts.zip64 ? 45 : 20;
  for (const f of files) {
    const method = f.method ?? 8;
    const comp = method === 8 ? deflateSync(f.data, { level: 6 }) : f.data;
    const crc = crc32(f.data);
    const name = enc.encode(f.name);
    const offset = out.length;
    const dd = !!opts.dataDescriptor;
    // Lokaler Kopf
    const localExtra = new Writer();
    if (opts.zip64) localExtra.u16(0x0001).u16(16).u64(dd ? 0 : f.data.length).u64(dd ? 0 : comp.length);
    const le = localExtra.done();
    out.u32(0x04034b50).u16(version).u16(flags).u16(method).u16(DOS_TIME).u16(DOS_DATE)
      .u32(dd ? 0 : crc)
      .u32(opts.zip64 ? 0xffffffff : dd ? 0 : comp.length)
      .u32(opts.zip64 ? 0xffffffff : dd ? 0 : f.data.length)
      .u16(name.length).u16(le.length).bytes(name).bytes(le).bytes(comp);
    if (dd) {
      out.u32(0x08074b50).u32(crc);
      if (opts.zip64) out.u64(comp.length).u64(f.data.length); else out.u32(comp.length).u32(f.data.length);
    }
    // Eintrag im Inhaltsverzeichnis
    const cdExtra = new Writer();
    if (opts.timestampExtra) cdExtra.u16(0x5455).u16(5).bytes(Uint8Array.of(1, 0x80, 0x5c, 0x57, 0x6a));
    if (opts.zip64) cdExtra.u16(0x0001).u16(24).u64(f.data.length).u64(comp.length).u64(offset);
    const ce = cdExtra.done();
    central.u32(0x02014b50).u16(0x031e).u16(version).u16(flags).u16(method).u16(DOS_TIME).u16(DOS_DATE).u32(crc)
      .u32(opts.zip64 ? 0xffffffff : comp.length)
      .u32(opts.zip64 ? 0xffffffff : f.data.length)
      .u16(name.length).u16(ce.length).u16(0).u16(0).u16(0).u32(0)
      .u32(opts.zip64 ? 0xffffffff : offset)
      .bytes(name).bytes(ce);
  }
  const cdOffset = out.length;
  const cd = central.done();
  out.bytes(cd);
  if (opts.zip64) {
    const z64At = out.length;
    out.u32(0x06064b50).u64(44).u16(0x031e).u16(45).u32(0).u32(0).u64(files.length).u64(files.length).u64(cd.length).u64(cdOffset);
    out.u32(0x07064b50).u32(0).u64(z64At).u32(1);
  }
  const comment = enc.encode(opts.comment ?? '');
  out.u32(0x06054b50).u16(0).u16(0)
    .u16(opts.zip64 ? 0xffff : files.length).u16(opts.zip64 ? 0xffff : files.length)
    .u32(opts.zip64 ? 0xffffffff : cd.length).u32(opts.zip64 ? 0xffffffff : cdOffset)
    .u16(comment.length).bytes(comment);
  return out.done();
}
