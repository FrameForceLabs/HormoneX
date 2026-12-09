import { Link } from 'react-router-dom';
import { Page } from '../shell/Page';
import { Icon } from '../../ui/Icon';
import { useSettings } from '../../lib/hooks';

const SYMPTOMS = [
  'Schmerzen, Druck oder Engegefühl in der Brust',
  'Atemnot',
  'Plötzlich geschwollenes oder schmerzendes Bein',
  'Lähmung oder Taubheit, z. B. einer Körperseite oder im Gesicht',
  'Sprachstörung oder plötzliche Sehstörung',
  'Plötzlicher, sehr starker Kopfschmerz'
];

function Call({ nr, tel, title, sub, sos }: { nr: string; tel: string; title: string; sub: string; sos?: boolean }) {
  return (
    <a className={'help-call' + (sos ? ' sos' : '')} href={`tel:${tel}`}>
      <span className="stack tight" style={{ gap: 2 }}>
        <strong>{title}</strong>
        <span className="small muted">{sub}</span>
      </span>
      <span className="row" style={{ flex: 'none' }}><span className="mid" style={{ fontSize: 19 }}>{nr}</span><Icon name="phone" className={sos ? 'danger' : 'accent'} /></span>
    </a>
  );
}

function Content() {
  return (
    <div className="stack loose">
      <div>
        <h1 className="danger row"><Icon name="sos" size={28} /> Sofort Hilfe holen</h1>
        <p className="silver mt1">HormoneX ist ein Logbuch und kann Notfälle weder erkennen noch beurteilen.</p>
      </div>
      <section className="card raised stack" aria-labelledby="h-112">
        <h2 id="h-112">Ruf sofort den Notruf 112, bei:</h2>
        <ul className="stack tight" style={{ paddingLeft: 20, margin: 0 }}>
          {SYMPTOMS.map((s) => <li key={s}>{s}</li>)}
        </ul>
        <Call sos nr="112" tel="112" title="Notruf" sub="Rettungsdienst, kostenlos, rund um die Uhr" />
        <p className="small muted">Warte nicht ab, ob es von selbst besser wird. Fahr nicht selbst. Nenne am Telefon, was du genommen hast – zeig dazu gern die Liste in der App.</p>
      </section>
      <section className="card stack" aria-labelledby="h-psy">
        <h2 id="h-psy">Bei Suizidgedanken</h2>
        <p>Du bist nicht allein. In akuter Gefahr ruf <a href="tel:112">112</a>. Anonym und kostenlos sprechen kannst du rund um die Uhr mit der TelefonSeelsorge:</p>
        <Call nr="0800 111 0 111" tel="08001110111" title="TelefonSeelsorge" sub="anonym, kostenlos, rund um die Uhr" />
        <Call nr="0800 111 0 222" tel="08001110222" title="TelefonSeelsorge" sub="zweite Nummer, gleiches Angebot" />
        <Call nr="116 123" tel="116123" title="TelefonSeelsorge" sub="dritte Nummer, gleiches Angebot" />
      </section>
      <section className="card stack" aria-labelledby="h-117">
        <h2 id="h-117">Nicht lebensbedrohlich, aber dringend</h2>
        <p className="small silver">Außerhalb der Praxis-Sprechzeiten hilft der ärztliche Bereitschaftsdienst.</p>
        <Call nr="116 117" tel="116117" title="Ärztlicher Bereitschaftsdienst" sub="kostenlos, bundesweit" />
      </section>
      <p className="small muted">Die Nummern gelten in Deutschland. Die 112 funktioniert in der gesamten EU, auch ohne Guthaben.</p>
    </div>
  );
}

/** Feste Notfallseite. Vor dem Onboarding ohne App-Rahmen erreichbar. */
export default function Help() {
  const s = useSettings();
  if (!s.onboarded) {
    return (
      <div className="fullscreen"><div className="inner" style={{ maxWidth: 560 }}>
        <Link to="/" className="btn ghost" style={{ alignSelf: 'flex-start', paddingLeft: 0 }}><Icon name="chevL" size={18} /> Zurück</Link>
        <Content />
      </div></div>
    );
  }
  return <Page title="Sofort Hilfe holen" back><Content /></Page>;
}
