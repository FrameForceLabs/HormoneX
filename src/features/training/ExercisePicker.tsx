import { useMemo, useState } from 'react';
import { Sheet } from '../../ui/Sheet';
import { useExercises } from './data';
import { MUSCLES, EQUIPMENT, type Exercise, type Muscle, type Equipment } from '../../db/types';
import { Icon } from '../../ui/Icon';
import { SelectField, TextField } from '../../ui/fields';
import { db } from '../../db/db';
import { uid } from '../../lib/id';
import { useGuard } from '../../lib/hooks';
import { useToast } from '../../ui/toast';

export function ExercisePicker({ onPick, onClose, title = 'Übung wählen' }: { onPick: (e: Exercise) => void; onClose: () => void; title?: string }) {
  const { list } = useExercises();
  const [q, setQ] = useState('');
  const [m, setM] = useState<Muscle | ''>('');
  const [create, setCreate] = useState(false);
  const filtered = useMemo(() => list.filter((e) => (!m || e.muscle === m) && (!q.trim() || e.name.toLowerCase().includes(q.trim().toLowerCase()))), [list, q, m]);
  if (create) return <ExerciseForm initialName={q} onClose={() => setCreate(false)} onSaved={(e) => { onPick(e); }} />;
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <input className="input" placeholder="Übung suchen" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Übung suchen" />
        <div className="chips scroll">
          <button className="chip" aria-pressed={!m} onClick={() => setM('')}>Alle</button>
          {MUSCLES.map((x) => <button key={x} className="chip" aria-pressed={m === x} onClick={() => setM(x)}>{x}</button>)}
        </div>
        <ul className="list">
          {filtered.slice(0, 120).map((e) => (
            <li key={e.id}><button className="li" onClick={() => onPick(e)}><div className="li-main"><div className="li-title">{e.name}</div><div className="li-sub">{e.muscle} · {e.equipment}{e.custom ? ' · eigene' : ''}</div></div><Icon name="plus" size={18} className="accent" /></button></li>
          ))}
        </ul>
        {!filtered.length ? <p className="small muted">Keine Übung gefunden.</p> : null}
        <button className="btn" onClick={() => setCreate(true)}><Icon name="plus" /> Eigene Übung anlegen</button>
      </div>
    </Sheet>
  );
}

export function ExerciseForm({ existing, initialName = '', onClose, onSaved }: { existing?: Exercise; initialName?: string; onClose: () => void; onSaved?: (e: Exercise) => void }) {
  const toast = useToast();
  const [name, setName] = useState(existing?.name ?? initialName);
  const [muscle, setMuscle] = useState<Muscle>(existing?.muscle ?? 'Brust');
  const [equipment, setEquipment] = useState<Equipment>(existing?.equipment ?? 'Langhantel');
  const [id] = useState(() => existing?.id ?? 'c-' + uid());
  const [save, busy] = useGuard(async () => {
    if (!name.trim()) return;
    const e: Exercise = { id, name: name.trim(), muscle, equipment, custom: true, secondary: existing?.secondary };
    await db.exercises.put(e);
    toast.show('Übung gespeichert');
    onSaved?.(e);
    onClose();
  });
  return (
    <Sheet title={existing ? 'Übung bearbeiten' : 'Eigene Übung'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy || !name.trim()} onClick={() => void save()}>Speichern</button></>}>
      <div className="stack">
        <TextField label="Name" value={name} onChange={setName} maxLength={80} error={!name.trim() ? 'Bitte einen Namen eingeben.' : null} />
        <SelectField label="Muskelgruppe" value={muscle} onChange={setMuscle} options={MUSCLES.map((x) => ({ value: x, label: x }))} />
        <SelectField label="Gerät" value={equipment} onChange={setEquipment} options={EQUIPMENT.map((x) => ({ value: x, label: x }))} />
      </div>
    </Sheet>
  );
}
