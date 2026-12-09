/** AES-GCM-Verschlüsselung mit Passwort (PBKDF2-SHA-256). Nur Web Crypto, keine Fremdbibliothek. */
const enc = new TextEncoder();
const dec = new TextDecoder();
export const PBKDF2_ITERATIONS = 310_000;

export function b64encode(bytes: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}
export function b64decode(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}

export interface EncryptedEnvelope {
  format: 'hormonex-backup'; encrypted: true; cipher: 'AES-GCM-256'; kdf: 'PBKDF2-SHA-256';
  iterations: number; salt: string; iv: string; data: string;
}

export async function encryptText(plain: string, password: string, iterations = PBKDF2_ITERATIONS): Promise<EncryptedEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(plain)));
  return { format: 'hormonex-backup', encrypted: true, cipher: 'AES-GCM-256', kdf: 'PBKDF2-SHA-256', iterations, salt: b64encode(salt), iv: b64encode(iv), data: b64encode(ct) };
}

export async function decryptText(env: EncryptedEnvelope, password: string): Promise<string> {
  const key = await deriveKey(password, b64decode(env.salt), env.iterations);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64decode(env.iv) as BufferSource }, key, b64decode(env.data) as BufferSource);
    return dec.decode(pt);
  } catch {
    throw new Error('Passwort falsch oder Datei beschädigt.');
  }
}

/** PIN-Hash für die App-Sperre (Sichtschutz, keine Verschlüsselung der Daten) */
export async function hashPin(pin: string, saltB64?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltB64 ? b64decode(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 100_000 }, base, 256);
  return { hash: b64encode(new Uint8Array(bits)), salt: b64encode(salt) };
}
