import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sheet } from '../../ui/Sheet';
import { Icon, type IconName } from '../../ui/Icon';
import type { Settings } from '../../db/types';
import { ExtraDoseForm } from '../protocol/forms';
import { BodyValueForm, CheckInForm } from '../health/forms';

type Kind = 'dose' | 'weight' | 'checkin' | 'bp' | 'glucose';

export function QuickAdd({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const nav = useNavigate();
  const [kind, setKind] = useState<Kind | null>(null);
  if (kind === 'dose') return <ExtraDoseForm onClose={onClose} />;
  if (kind === 'weight') return <BodyValueForm type="weight" onClose={onClose} />;
  if (kind === 'bp') return <BodyValueForm type="bp" onClose={onClose} />;
  if (kind === 'glucose') return <BodyValueForm type="glucose" onClose={onClose} />;
  if (kind === 'checkin') return <CheckInForm onClose={onClose} />;

  const items: { k: Kind | 'meal' | 'training'; label: string; sub: string; icon: IconName; on: boolean }[] = [
    { k: 'dose', label: 'Dosis', sub: 'Einzeldosis außerhalb des Plans', icon: 'syringe', on: settings.modules.protocol },
    { k: 'weight', label: 'Gewicht', sub: 'Körpergewicht eintragen', icon: 'scale', on: settings.modules.health },
    { k: 'meal', label: 'Mahlzeit', sub: 'Lebensmittel zum heutigen Tag', icon: 'nutrition', on: settings.modules.nutrition },
    { k: 'training', label: 'Training', sub: 'Workout starten', icon: 'training', on: settings.modules.training },
    { k: 'checkin', label: 'Check-in', sub: 'Stimmung, Energie, Schlaf …', icon: 'mood', on: settings.modules.health },
    { k: 'bp', label: 'Blutdruck', sub: 'Oberer und unterer Wert', icon: 'bp', on: settings.modules.health },
    { k: 'glucose', label: 'Blutzucker', sub: `Wert in ${settings.units.glucose}`, icon: 'drop', on: settings.modules.health }
  ];
  return (
    <Sheet title="Erfassen" onClose={onClose}>
      <ul className="list">
        {items.filter((i) => i.on).map((i) => (
          <li key={i.k}>
            <button className="li" onClick={() => {
              if (i.k === 'meal') { onClose(); nav('/ernaehrung?add=1'); return; }
              if (i.k === 'training') { onClose(); nav('/training?start=1'); return; }
              setKind(i.k);
            }}>
              <Icon name={i.icon} className="accent" />
              <div className="li-main"><div className="li-title">{i.label}</div><div className="li-sub">{i.sub}</div></div>
              <Icon name="chevR" size={18} className="muted" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
