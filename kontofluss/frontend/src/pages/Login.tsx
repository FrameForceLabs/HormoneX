import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { KeyRound, ScanFace } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Aurora } from '../components/ui/Aurora';
import { AnimatedCheck } from '../components/ui/Check';
import { actions } from '../data/store';

/**
 * Anmeldung. In Phase 1 nur das Aussehen – jede Eingabe funktioniert.
 * Ab Phase 2: Passwort + sichere Session, zusätzlich Passkey/Face ID (WebAuthn).
 */
export default function Login() {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<'start' | 'scan' | 'ok' | 'password'>('start');
  const [pw, setPw] = useState('');

  const faceId = () => {
    setMode('scan');
    setTimeout(() => setMode('ok'), reduce ? 200 : 1300);
    setTimeout(() => actions.login(), reduce ? 400 : 2100);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMode('ok');
    setTimeout(() => actions.login(), 800);
  };

  return (
    <motion.main
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh]" aria-hidden="true">
        <Aurora />
      </div>
      <div className="relative flex w-full max-w-sm flex-col items-center text-center">
        <motion.img
          src="./icons/logo.svg"
          alt=""
          className="size-20 rounded-[22px] shadow-[0_20px_50px_-15px_rgb(61_220_151/0.5)]"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 18 }}
        />
        <h1 className="mt-6 text-3xl font-bold tracking-tight">Kontofluss</h1>
        <p className="mt-1 text-muted">Willkommen zurück.</p>

        <div className="mt-10 h-48 w-full">
          <AnimatePresence mode="wait">
            {mode === 'start' && (
              <motion.div key="start" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-3">
                <button
                  type="button"
                  onClick={faceId}
                  className="flex h-13 w-full items-center justify-center gap-2.5 rounded-full bg-accent py-3.5 font-semibold text-on-accent shadow-[0_10px_30px_-10px_rgb(61_220_151/0.7)]"
                >
                  <ScanFace size={20} /> Mit Face ID anmelden
                </button>
                <button
                  type="button"
                  onClick={() => setMode('password')}
                  className="flex h-13 w-full items-center justify-center gap-2.5 rounded-full border border-line bg-surface/70 py-3.5 font-semibold backdrop-blur"
                >
                  <KeyRound size={18} /> Mit Passwort
                </button>
              </motion.div>
            )}
            {mode === 'password' && (
              <motion.form key="pw" onSubmit={submit} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-3">
                <input
                  type="password"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder="Passwort"
                  aria-label="Passwort"
                  autoFocus
                  autoComplete="current-password"
                  className="h-13 w-full rounded-full border border-line bg-surface/80 px-5 py-3.5 text-[15px] backdrop-blur focus:border-accent/60 focus:outline-none"
                />
                <button type="submit" className="h-13 w-full rounded-full bg-accent py-3.5 font-semibold text-on-accent">
                  Anmelden
                </button>
                <button type="button" onClick={() => setMode('start')} className="text-sm text-muted">
                  Zurück
                </button>
              </motion.form>
            )}
            {mode === 'scan' && (
              <motion.div key="scan" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center" role="status">
                <motion.span
                  className="grid size-20 place-items-center rounded-3xl bg-accent/12 text-accent"
                  animate={reduce ? undefined : { scale: [1, 1.06, 1] }}
                  transition={{ duration: 1, repeat: Infinity }}
                >
                  <ScanFace size={40} strokeWidth={1.6} />
                </motion.span>
                <p className="mt-3 text-sm text-muted">Face ID …</p>
              </motion.div>
            )}
            {mode === 'ok' && (
              <motion.div key="ok" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center" role="status">
                <AnimatedCheck size={72} className="text-accent" />
                <p className="mt-3 text-sm text-muted">Angemeldet</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-6 text-xs text-subtle">Demo: Die echte Anmeldung mit Passkey kommt in Phase 2.</p>
      </div>
    </motion.main>
  );
}
