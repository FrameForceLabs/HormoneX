import { useMemo, useState } from 'react';
import { Page } from '../shell/Page';
import { useExercises } from './data';
import { MUSCLES, type Muscle } from '../../db/types';
import { LinkRow, PageTitle } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { ExerciseForm } from './ExercisePicker';
import { SearchField } from '../../ui/fields';

export default function Exercises() {
  const { list } = useExercises();
  const [q, setQ] = useState('');
  const [m, setM] = useState<Muscle | ''>('');
  const [create, setCreate] = useState(false);
  const filtered = useMemo(() => list.filter((e) => (!m || e.muscle === m) && (!q.trim() || e.name.toLowerCase().includes(q.trim().toLowerCase()))), [list, q, m]);
  return (
    <Page title="Übungen" back="/training">
      <div className="stack">
        <PageTitle sub={`${list.length} Übungen`} action={<button className="btn" onClick={() => setCreate(true)}><Icon name="plus" /> Eigene</button>}>Übungen und Rekorde</PageTitle>
        <SearchField placeholder="Suchen" value={q} onChange={setQ} ariaLabel="Übung suchen" />
        <div className="chips scroll">
          <button className="chip" aria-pressed={!m} onClick={() => setM('')}>Alle</button>
          {MUSCLES.map((x) => <button key={x} className="chip" aria-pressed={m === x} onClick={() => setM(x)}>{x}</button>)}
        </div>
        <ul className="list">{filtered.map((e) => <li key={e.id}><LinkRow to={`/training/uebung/${e.id}`} title={e.name} sub={`${e.muscle} · ${e.equipment}${e.custom ? ' · eigene' : ''}`} /></li>)}</ul>
      </div>
      {create ? <ExerciseForm onClose={() => setCreate(false)} /> : null}
    </Page>
  );
}
