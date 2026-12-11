import { useState } from 'react';
import { Link } from 'react-router-dom';
import { updateSettings } from '../../db/settings';
import { requestPersist } from '../../db/db';
import { Icon } from '../../ui/Icon';
import { NumField, Segmented, Switch } from '../../ui/fields';
import type { Settings } from '../../db/types';
import { useGuard } from '../../lib/hooks';

/** Erster Start: Altersbestätigung 18+, Hinweis "kein Arzt", dann optionale Grundeinstellungen */
export function Onboarding() {
  const [step, setStep] = useState<1 | 2>(1);
  const [adult, setAdult] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [modules, setModules] = useState<Settings['modules']>({ training: true, nutrition: true, protocol: true, health: true, lab: true, photos: true, timeline: true, calendar: true, notes: true });
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>('kg');
  const [sex, setSex] = useState<'m' | 'w' | ''>('');
  const [birthYear, setBirthYear] = useState<number | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const year = new Date().getFullYear();
  const byError = birthYear !== null && (birthYear > year - 18 || birthYear < year - 110) ? 'Bitte ein Geburtsjahr eingeben, das zu 18+ passt.' : null;

  const [finish, busy] = useGuard(async () => {
    if (byError) return;
    await updateSettings({
      onboarded: true, ageConfirmedAt: Date.now(), modules, units: { weight: weightUnit, length: 'cm', glucose: 'mg/dL' },
      profile: { sex: sex || null, birthYear, heightCm: height, pal: 1.55 }
    });
    const p = await requestPersist();
    await updateSettings({ persisted: p });
  });

  return (
    <div className="fullscreen onboard">
      <div className="inner">
        <div className="ob-progress">
          <span className="caps">Schritt {step} von 2</span>
          <span className="ob-bars" aria-hidden="true"><i className="on" /><i className={step === 2 ? 'on' : ''} /></span>
        </div>
        {step === 1 ? (
          <>
            <div className="ob-logo"><img src="./icons/splash-logo.jpg" alt="HormoneX – Track · Plan · Optimize" /></div>
            <div className="stack tight ob-head">
              <h1>Willkommen bei HormoneX</h1>
              <p className="silver">Dein Logbuch für Protokoll, Labor, Körper, Training und Ernährung. Alles bleibt auf diesem Gerät, ohne Konto, ohne Tracking.</p>
            </div>
            <ul className="ob-features" aria-label="Bereiche der App">
              {([['syringe', 'Protokoll'], ['flask', 'Labor'], ['health', 'Körper'], ['training', 'Training'], ['nutrition', 'Ernährung']] as const).map(([ic, t]) => (
                <li key={t}><Icon name={ic} size={16} />{t}</li>
              ))}
            </ul>
            <div className="card stack ob-consent">
              <label className="check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /><span>Ich bin mindestens 18 Jahre alt.</span></label>
              <label className="check"><input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
                <span>Ich habe verstanden: HormoneX ist ein Logbuch und ersetzt keine Ärztin und keinen Arzt. Die App gibt keine Empfehlungen zu Substanzen, Dosen oder Zyklen und stellt keine Diagnosen.</span></label>
            </div>
            <div className="notice danger">
              <Icon name="sos" className="danger" />
              <span>Bei Brustschmerz, Atemnot, Lähmung, Sprach- oder Sehstörung: sofort <a href="tel:112">112</a> rufen. <Link to="/hilfe">Alle Notfall-Hinweise</Link></span>
            </div>
            <button className="btn primary block" disabled={!adult || !understood} onClick={() => setStep(2)}>Weiter</button>
          </>
        ) : (
          <>
            <div className="stack tight ob-head">
              <h1>Kurz einrichten</h1>
              <p className="muted">Alles ist später in den Einstellungen änderbar. Nicht benötigte Bereiche kannst du ausblenden.</p>
            </div>
            <div className="card ob-modules">
              <Switch label="Protokoll" hint="Phasen, Einträge, Einnahmen, Injektionsstellen" checked={modules.protocol} onChange={(v) => setModules({ ...modules, protocol: v })} />
              <Switch label="Gesundheit" hint="Labor, Körper, Befinden, Fotos" checked={modules.health} onChange={(v) => setModules({ ...modules, health: v })} />
              <Switch label="Training" checked={modules.training} onChange={(v) => setModules({ ...modules, training: v })} />
              <Switch label="Ernährung" checked={modules.nutrition} onChange={(v) => setModules({ ...modules, nutrition: v })} />
            </div>
            <div className="card stack ob-profile">
              <div className="field"><span className="label">Gewichtseinheit</span>
                <Segmented label="Gewichtseinheit" value={weightUnit} onChange={setWeightUnit} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} /></div>
              <div className="field"><span className="label">Für Grundumsatz und FFMI (optional)</span>
                <Segmented label="Geschlecht" value={sex || 'x'} onChange={(v) => setSex(v === 'x' ? '' : (v as 'm' | 'w'))} options={[{ value: 'm', label: 'Mann' }, { value: 'w', label: 'Frau' }, { value: 'x', label: 'keine Angabe' }]} /></div>
              <div className="form-row">
                <NumField label="Geburtsjahr" value={birthYear} onChange={setBirthYear} integer decimals={0} error={byError} />
                <NumField label="Größe" unit="cm" value={height} onChange={setHeight} decimals={1} />
              </div>
            </div>
            <div className="btn-row ob-nav">
              <button className="btn" onClick={() => setStep(1)}>Zurück</button>
              <button className="btn primary" disabled={busy || !!byError} onClick={() => void finish()}>Los geht’s</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
