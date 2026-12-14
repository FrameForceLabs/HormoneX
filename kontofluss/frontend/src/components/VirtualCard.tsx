import { animate, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { Nfc } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { formatEuro } from '../lib/format';
import { Amount } from './ui/Amount';
import { ProgressBar } from './ui/ProgressRing';

interface Props {
  monthLabel: string;
  spent: number;
  budget: number;
}

/**
 * Virtuelle Karte wie im Wallet: neigt sich beim Berühren in 3D,
 * eine Holo-Reflexion wandert über die Oberfläche.
 */
export function VirtualCard({ monthLabel, spent, budget }: Props) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  // Zeigerposition 0…1 auf der Karte
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 180, damping: 18, mass: 0.6 };
  const rotateX = useSpring(useTransform(py, [0, 1], [9, -9]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-12, 12]), spring);

  // Glanz folgt dem Finger; ohne Berührung wandert er langsam von selbst
  const shine = useMotionValue(0);
  const touching = useMotionValue(0); // 1 = Finger/Maus auf der Karte
  const shineX = useTransform(() => (touching.get() ? px.get() * 100 : shine.get()));
  const shineY = useTransform(() => (touching.get() ? py.get() * 100 : 30 + Math.sin(shine.get() / 16) * 20));
  useEffect(() => touching.set(active ? 1 : 0), [active, touching]);
  const glare = useMotionTemplate`radial-gradient(circle at ${shineX}% ${shineY}%, rgb(255 255 255 / 0.28), transparent 45%)`;
  const holoPos = useMotionTemplate`${shineX}% ${shineY}%`;

  useEffect(() => {
    if (reduce || active) return;
    const c = animate(shine, [0, 100, 0], { duration: 9, ease: 'easeInOut', repeat: Infinity });
    return () => c.stop();
  }, [reduce, active, shine]);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduce || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    px.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    py.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  };
  const onLeave = () => {
    setActive(false);
    px.set(0.5);
    py.set(0.5);
  };

  const remaining = budget - spent;
  const ratio = budget > 0 ? spent / budget : 0;
  const over = remaining < 0;

  return (
    <div className="mx-auto w-full max-w-[420px]" style={{ perspective: 1100 }}>
      <motion.div
        ref={ref}
        data-testid="virtual-card"
        onPointerMove={onMove}
        onPointerEnter={() => !reduce && setActive(true)}
        onPointerDown={() => !reduce && setActive(true)}
        onPointerLeave={onLeave}
        onPointerUp={(e) => e.pointerType !== 'mouse' && onLeave()}
        onPointerCancel={onLeave}
        initial={reduce ? false : { opacity: 0, y: 24, rotateX: 18 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ type: 'spring', stiffness: 120, damping: 18 }}
        style={reduce ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative aspect-[1.586] w-full touch-pan-y overflow-hidden rounded-[24px] text-white shadow-[0_30px_60px_-24px_rgb(0_0_0/0.7),0_0_0_1px_rgb(255_255_255/0.08)_inset]"
      >
        {/* Grundfläche: tiefes Navy mit Mint-Schimmer */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 90% at 100% 0%, rgb(61 220 151 / 0.42), transparent 55%), radial-gradient(90% 80% at 0% 100%, rgb(49 156 252 / 0.35), transparent 60%), linear-gradient(135deg, #172238 0%, #0d1424 55%, #0a0f1b 100%)'
          }}
        />
        {/* Wellenlinien wie im Logo */}
        <svg className="absolute inset-0 h-full w-full opacity-[0.13]" viewBox="0 0 400 252" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: 7 }, (_, i) => (
            <path
              key={i}
              d={`M-20 ${150 + i * 16} C 80 ${90 + i * 16}, 160 ${210 + i * 16}, 250 ${150 + i * 16} S 380 ${90 + i * 16}, 430 ${140 + i * 16}`}
              fill="none"
              stroke="white"
              strokeWidth="1"
            />
          ))}
        </svg>
        {/* Holo-Reflexion: Regenbogenstreifen, die mit der Bewegung wandern */}
        <motion.div
          className="absolute inset-0 mix-blend-color-dodge"
          style={{
            backgroundImage:
              'linear-gradient(115deg, transparent 25%, rgb(255 255 255 / 0.10) 38%, rgb(61 220 151 / 0.22) 44%, rgb(120 160 255 / 0.20) 50%, rgb(255 120 200 / 0.14) 56%, transparent 68%)',
            backgroundSize: '250% 250%',
            backgroundPosition: holoPos,
            opacity: 0.9
          }}
        />
        <motion.div className="absolute inset-0" style={{ background: glare }} />

        {/* Inhalt */}
        <div className="relative flex h-full flex-col justify-between p-5 sm:p-6" style={{ transform: 'translateZ(30px)' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <img src="./icons/logo.svg" alt="" className="size-7 rounded-lg" />
              <span className="text-sm font-semibold tracking-tight text-white/90">Kontofluss</span>
            </div>
            <div className="flex items-center gap-2 text-white/70">
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium backdrop-blur">{monthLabel}</span>
              <Nfc size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium tracking-wide text-white/60 uppercase">Ausgaben diesen Monat</p>
            <Amount cents={spent} sign="none" className="mt-1 block text-[2.15rem] leading-none font-bold tracking-tight sm:text-[2.5rem]" duration={1.2} />
          </div>

          <div>
            <div className="mb-2 flex items-end justify-between text-sm">
              <div>
                <p className="text-[11px] font-medium tracking-wide text-white/55 uppercase">{over ? 'Über Budget' : 'Restbudget'}</p>
                <Amount
                  cents={Math.abs(remaining)}
                  sign="none"
                  className={`text-base font-semibold ${over ? 'text-[#FF8F8F]' : 'text-[#7DF0C0]'}`}
                  duration={1.2}
                />
              </div>
              <p className="num text-xs text-white/55">von {formatEuro(budget, { round: true })}</p>
            </div>
            <ProgressBar ratio={ratio} delay={0.3} />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
