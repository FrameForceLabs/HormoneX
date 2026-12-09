import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import type { Note } from '../../db/types';
import { useDraft, useGuard, useToday } from '../../lib/hooks';
import { uid } from '../../lib/id';
import { fmtLong } from '../../lib/date';
import { Empty, PageTitle } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { DateField, TextArea } from '../../ui/fields';
import { useToast } from '../../ui/toast';
import { deleteRows } from '../../db/actions';

export default function Notes() {
  const notes = useLiveQuery(() => db.notes.orderBy('date').reverse().toArray(), []);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Note | 'new' | null>(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const all = [...(notes ?? [])].sort((a, b) => (b.date === a.date ? b.updatedAt - a.updatedAt : b.date.localeCompare(a.date)));
    return t ? all.filter((n) => n.text.toLowerCase().includes(t)) : all;
  }, [notes, q]);

  return (
    <Page title="Notizen">
      <div className="stack loose">
        <PageTitle sub="Freie Notizen mit Datum. Sie erscheinen auch in der Zeitachse." action={<button className="btn primary" onClick={() => setEdit('new')}><Icon name="plus" size={18} /> Notiz</button>}>Notizen</PageTitle>
        {notes && notes.length > 0 ? (
          <div className="field">
            <label htmlFor="note-q" className="sr-only">Notizen durchsuchen</label>
            <input id="note-q" className="input" type="search" placeholder="Notizen durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        ) : null}
        {notes === undefined ? null : list.length === 0 ? (
          <Empty text={q ? 'Keine Notiz enthält diesen Suchbegriff.' : 'Noch keine Notizen.'} action={q ? undefined : <button className="btn" onClick={() => setEdit('new')}>Erste Notiz schreiben</button>} />
        ) : (
          <ul className="list">
            {list.map((n) => (
              <li key={n.id}>
                <button className="li" onClick={() => setEdit(n)} style={{ alignItems: 'flex-start' }}>
                  <Icon name="note" className="silver" />
                  <div className="li-main">
                    <div className="li-title">{fmtLong(n.date, true)}</div>
                    <div className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{n.text}</div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {edit ? <NoteForm note={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} /> : null}
    </Page>
  );
}

export function NoteForm({ note, date, onClose }: { note?: Note; date?: string; onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const [d, setD, clear] = useDraft(note ? null : 'note-new', () => ({ id: note?.id ?? uid(), date: note?.date ?? date ?? today, text: note?.text ?? '', createdAt: note?.createdAt ?? Date.now() }));
  const [err, setErr] = useState<string | null>(null);
  const [save, busy] = useGuard(async () => {
    const text = d.text.trim();
    if (!text) { setErr('Bitte einen Text eingeben.'); return; }
    if (d.date > today) { setErr('Notizen können nicht in der Zukunft liegen.'); return; }
    await db.notes.put({ id: d.id, date: d.date, text, createdAt: d.createdAt, updatedAt: Date.now() });
    clear();
    toast.show(note ? 'Notiz gespeichert' : 'Notiz angelegt');
    onClose();
  });
  const [del] = useGuard(async () => {
    if (!note) return;
    const undo = await deleteRows(db.notes, [note.id]);
    toast.show('Notiz gelöscht', { undo });
    onClose();
  });
  return (
    <Sheet title={note ? 'Notiz bearbeiten' : 'Neue Notiz'} onClose={onClose}
      footer={<>{note ? <button className="btn danger" onClick={() => void del()} aria-label="Notiz löschen"><Icon name="trash" size={18} /></button> : null}<button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button></>}>
      <div className="stack">
        <DateField label="Datum" value={d.date} max={today} onChange={(v) => setD((p) => ({ ...p, date: v }))} />
        <TextArea label="Text" value={d.text} onChange={(v) => { setErr(null); setD((p) => ({ ...p, text: v })); }} placeholder="Was möchtest du festhalten?" />
        {err ? <p className="small danger" role="alert">{err}</p> : null}
      </div>
    </Sheet>
  );
}
