import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { parseNum, fmtNum } from '../lib/num';
import { Icon } from './Icon';

export function Field({ label, hint, error, children, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <span className="err" role="alert">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

/** Zahlenfeld: hält den Text selbst, akzeptiert Komma und Punkt. value = Zahl oder null. */
export function NumberInput({ value, onChange, unit, id, placeholder, decimals = 2, ariaLabel, invalid, integer, className }: {
  value: number | null; onChange: (v: number | null) => void; unit?: string; id?: string; placeholder?: string;
  decimals?: number; ariaLabel?: string; invalid?: boolean; integer?: boolean; className?: string;
}) {
  const [text, setText] = useState(value === null || value === undefined ? '' : fmtNum(value, decimals).replace(/\./g, ''));
  // externe Änderungen übernehmen, ohne laufende Eingabe zu zerstören
  useEffect(() => {
    const cur = parseNum(text);
    if (value === null && text !== '' && cur === null) return;
    if (value !== cur) setText(value === null || value === undefined ? '' : fmtNum(value, decimals).replace(/\./g, ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const input = (
    <input id={id} className={'input num ' + (className ?? '')} inputMode={integer ? 'numeric' : 'decimal'} autoComplete="off" enterKeyHint="done"
      value={text} placeholder={placeholder} aria-label={ariaLabel} aria-invalid={invalid || (text !== '' && parseNum(text) === null) || undefined}
      onChange={(e) => { const t = e.target.value; setText(t); const n = parseNum(t); onChange(n === null ? null : integer ? Math.round(n) : n); }} />
  );
  if (!unit) return input;
  // Platz rechts richtet sich nach der Länge der Einheit (z. B. „nmol/L“), damit Zahl und Einheit nie überlappen
  return <div className="input-unit" style={{ '--u': unit.length } as CSSProperties}>{input}<span className="unit">{unit}</span></div>;
}

export function NumField({ label, hint, error, ...rest }: { label: ReactNode; hint?: ReactNode; error?: string | null } & Parameters<typeof NumberInput>[0]) {
  const id = useId();
  return <Field label={label} hint={hint} error={error} htmlFor={id}><NumberInput id={id} {...rest} /></Field>;
}

export function TextField({ label, value, onChange, hint, error, placeholder, maxLength = 200, autoFocus, list }: { label: ReactNode; value: string; onChange: (v: string) => void; hint?: ReactNode; error?: string | null; placeholder?: string; maxLength?: number; autoFocus?: boolean; list?: string }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <input id={id} className="input" value={value} placeholder={placeholder} maxLength={maxLength} autoFocus={autoFocus} list={list}
        aria-invalid={!!error || undefined} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function TextArea({ label, value, onChange, placeholder, maxLength = 4000 }: { label: ReactNode; value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <textarea id={id} className="textarea" value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function DateField({ label, value, onChange, max, min, error }: { label: ReactNode; value: string; onChange: (v: string) => void; max?: string; min?: string; error?: string | null }) {
  const id = useId();
  // Wert nur übernehmen, wenn vollständig – verhindert das "zu frühe Schließen" durch Re-Render
  return (
    <Field label={label} htmlFor={id} error={error}>
      <input id={id} type="date" className="input" value={value} max={max} min={min} onChange={(e) => { if (e.target.value) onChange(e.target.value); }} />
    </Field>
  );
}

export function TimeField({ label, value, onChange, optional }: { label: ReactNode; value: string; onChange: (v: string) => void; optional?: boolean }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input id={id} type="time" className="input" value={value} required={!optional} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options, hint }: { label: ReactNode; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hint?: ReactNode }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label} data-none={options.some((o) => o.value === value) ? undefined : ''}
      style={{ '--n': options.length, '--i': Math.max(0, options.findIndex((o) => o.value === value)) } as CSSProperties}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ label, checked, onChange, hint }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="switch-row">
      <label htmlFor={id} className="grow" style={{ cursor: 'pointer' }}>
        <div>{label}</div>
        {hint ? <div className="small muted">{hint}</div> : null}
      </label>
      <span className="switch"><input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span /></span>
    </div>
  );
}

/** Skala mit festen Worten. null = nicht erfasst (nie 0). Erneutes Tippen hebt die Auswahl auf. */
export function ScaleInput({ label, words, value, onChange, start = 1 }: { label: string; words: string[]; value: number | null | undefined; onChange: (v: number | null) => void; start?: number }) {
  const v = value ?? null;
  return (
    <div className="field" role="group" aria-label={label}>
      <div className="row between"><span className="label">{label}</span><span className="scale-word">{v === null ? 'nicht erfasst' : words[v - start]}</span></div>
      <div className={'scale' + (words.length === 4 ? ' four' : '')}>
        {words.map((w, i) => {
          const n = i + start;
          return (
            <button key={n} type="button" aria-pressed={v === n} aria-label={`${label}: ${n} – ${w}`} onClick={() => onChange(v === n ? null : n)}>
              <b>{n}</b><span>{w}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Chips<T extends string>({ value, onChange, options, label, scroll }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; scroll?: boolean }) {
  return (
    <div className={'chips' + (scroll ? ' scroll' : '')} role="group" aria-label={label}>
      {options.map((o) => <button key={o.value} type="button" className="chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

/** Suchfeld mit Lupe – das vertraute Zeichen für „Suchen“; die Tastatur zeigt „Suchen“ statt „Return“ */
export function SearchField({ value, onChange, placeholder, ariaLabel, id, className }: { value: string; onChange: (v: string) => void; placeholder?: string; ariaLabel?: string; id?: string; className?: string }) {
  return (
    <div className={'search-field' + (className ? ' ' + className : '')}>
      <Icon name="search" size={18} />
      <input id={id} className="input" type="search" enterKeyHint="search" autoComplete="off" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel} />
    </div>
  );
}
