import type { ReactNode } from 'react';
import { SHORTCUT_NAMES } from '../../lib/health/shortcuts';

/**
 * Schritt-für-Schritt-Anleitungen für die Kurzbefehle. Aktionsnamen auf Deutsch, in Klammern der
 * englische Name (für iPhones mit englischer Sprache).
 */
const A = ({ de, en }: { de: string; en: string }) => <><b>„{de}“</b> <span className="muted">({en})</span></>;

export interface Guide { key: 'weight' | 'bp' | 'glucose' | 'import'; title: string; intro: ReactNode; steps: ReactNode[]; payload?: ReactNode }

const common = (name: string): ReactNode => <>Kurzbefehle-App öffnen, mit „+“ einen neuen Kurzbefehl anlegen und ihn exakt <b>„{name}“</b> nennen (oben auf den Namen tippen).</>;

const NO_INPUT: ReactNode = <>Kommt im Kurzbefehl kein Wert an, oben bei <b>„Empfängt … Eingabe“</b> den Typ <b>„Text“</b> erlauben (oder unter ⓘ „Im Share-Sheet anzeigen“ einschalten und „Text“ wählen).</>;

export const WRITE_GUIDES: Guide[] = [
  {
    key: 'weight', title: `Kurzbefehl „${SHORTCUT_NAMES.weight}“`,
    intro: 'Trägt ein Gewicht aus HormoneX in Apple Health ein.',
    steps: [
      common(SHORTCUT_NAMES.weight),
      <>Aktion <A de="Text teilen" en="Split Text" /> hinzufügen. Als Text <b>„Kurzbefehleingabe“</b> wählen, Trennzeichen „Neue Zeilen“ lassen.</>,
      <>Aktion <A de="Objekt aus Liste abrufen" en="Get Item from List" /> hinzufügen: <b>„Erstes Objekt“</b> aus „Geteilter Text“ – das ist das Gewicht.</>,
      <>Noch einmal <A de="Objekt aus Liste abrufen" en="Get Item from List" />: <b>„Letztes Objekt“</b> aus „Geteilter Text“ – das ist Datum und Uhrzeit.</>,
      <>Aktion <A de="Health-Messwert protokollieren" en="Log Health Sample" />: Typ <b>„Gewicht“</b>, Wert = Ergebnis aus Schritt 3, Einheit <b>„kg“</b>, Datum = Ergebnis aus Schritt 4.</>,
      <>Fertig. Beim ersten Lauf fragt iOS, ob der Kurzbefehl in Apple Health schreiben darf – erlauben.</>,
      NO_INPUT
    ],
    payload: <>HormoneX übergibt zwei Zeilen: das Gewicht in kg (mit Komma oder Punkt wie auf deinem iPhone) und Datum mit Uhrzeit, z. B. <code>84,2</code> und <code>2026-12-10 08:00</code>.</>
  },
  {
    key: 'bp', title: `Kurzbefehl „${SHORTCUT_NAMES.bp}“`,
    intro: 'Trägt einen Blutdruckwert (oben und unten) in Apple Health ein.',
    steps: [
      common(SHORTCUT_NAMES.bp),
      <>Aktion <A de="Text teilen" en="Split Text" /> mit <b>„Kurzbefehleingabe“</b>, Trennzeichen „Neue Zeilen“.</>,
      <><A de="Objekt aus Liste abrufen" en="Get Item from List" />: <b>„Erstes Objekt“</b> – oberer Wert (systolisch).</>,
      <><A de="Objekt aus Liste abrufen" en="Get Item from List" />: <b>„Objekt am Index“</b> mit Index <b>2</b> – unterer Wert (diastolisch).</>,
      <><A de="Objekt aus Liste abrufen" en="Get Item from List" />: <b>„Letztes Objekt“</b> – Datum und Uhrzeit.</>,
      <><A de="Health-Messwert protokollieren" en="Log Health Sample" />: Typ <b>„Blutdruck“</b>, systolisch = Schritt 3, diastolisch = Schritt 4, Datum = Schritt 5.</>,
      NO_INPUT
    ],
    payload: <>HormoneX übergibt drei Zeilen, z. B. <code>128</code>, <code>82</code> und <code>2026-12-10 08:00</code>.</>
  },
  {
    key: 'glucose', title: `Kurzbefehl „${SHORTCUT_NAMES.glucose}“`,
    intro: 'Trägt einen Blutzuckerwert in Apple Health ein.',
    steps: [
      common(SHORTCUT_NAMES.glucose),
      <>Aktion <A de="Text teilen" en="Split Text" /> mit <b>„Kurzbefehleingabe“</b>, Trennzeichen „Neue Zeilen“.</>,
      <><A de="Objekt aus Liste abrufen" en="Get Item from List" />: <b>„Erstes Objekt“</b> – der Wert.</>,
      <><A de="Objekt aus Liste abrufen" en="Get Item from List" />: <b>„Letztes Objekt“</b> – Datum und Uhrzeit.</>,
      <><A de="Health-Messwert protokollieren" en="Log Health Sample" />: Typ <b>„Blutzucker“</b>, Wert = Schritt 3, Einheit <b>„mg/dL“</b>, Datum = Schritt 4.</>,
      NO_INPUT
    ],
    payload: <>HormoneX übergibt immer mg/dL als ganze Zahl (auch wenn du mmol/L eingestellt hast) und Datum mit Uhrzeit, z. B. <code>97</code> und <code>2026-12-10 07:30</code>. Apple Health rechnet bei Bedarf selbst um.</>
  }
];

export const IMPORT_TEMPLATE = `HX1
#kcal
[Startdatum der Suche „Nahrungsenergie“]
--
[Wert der Suche „Nahrungsenergie“]
#eiweiss
[Startdatum „Protein“]
--
[Wert „Protein“]
#kohlenhydrate
[Startdatum „Kohlenhydrate“]
--
[Wert „Kohlenhydrate“]
#fett
[Startdatum „Fett gesamt“]
--
[Wert „Fett gesamt“]
#schritte
[Startdatum „Schritte“]
--
[Wert „Schritte“]`;

export const IMPORT_GUIDE: Guide = {
  key: 'import', title: `Kurzbefehl „${SHORTCUT_NAMES.import}“`,
  intro: 'Holt Kalorien und Makros (z. B. von YAZIO) und Schritte (z. B. von StepsApp) der letzten 7 Tage aus Apple Health und legt sie in die Zwischenablage.',
  steps: [
    common(SHORTCUT_NAMES.import),
    <>Aktion <A de="Health-Messwerte suchen" en="Find Health Samples" />: Typ <b>„Nahrungsenergie“</b> (Dietary Energy), Filter <b>„Startdatum“ – „liegt in den letzten“ – „7 Tage“</b>, <b>„Gruppieren nach: Tag“</b>. Falls angeboten: leere Tage <b>nicht</b> auffüllen.</>,
    <>Dieselbe Suche noch viermal anlegen (lange drücken → „Duplizieren“ und den Typ ändern): <b>„Protein“</b>, <b>„Kohlenhydrate“</b>, <b>„Fett gesamt“</b> (Total Fat) und <b>„Schritte“</b> (Steps).</>,
    <>Aktion <A de="Text" en="Text" /> hinzufügen und wie in der Vorlage unten aufbauen. Variable einfügen: ins Textfeld tippen → „Variable auswählen“ → die passende Suche antippen → die eingefügte Variable noch einmal antippen und <b>„Startdatum“</b> bzw. <b>„Wert“</b> wählen.</>,
    <>Tipp: Beim Startdatum unter „Datumsformat“ <b>„ISO 8601“</b> wählen. Andere Datumsformate liest HormoneX aber auch.</>,
    <>Aktion <A de="In Zwischenablage kopieren" en="Copy to Clipboard" /> mit dem Text aus Schritt 4.</>,
    <>So holst du die Werte: hier „Kurzbefehl ausführen“ tippen, nach dem Lauf zu HormoneX zurückwechseln (oben links „◀︎ HormoneX“) und „Aus Zwischenablage einfügen“ tippen.</>
  ],
  payload: <>Zeigt Apple Health deine Energie in kJ, schreibe <code>#kcal kJ</code> – HormoneX rechnet dann um. Optional lassen sich weitere Abschnitte anhängen, z. B. <code>#gewicht kg</code>, <code>#blutzucker mg/dL</code> oder <code>#ruhepuls</code> – jeweils mit einer Suche ohne „Gruppieren“. Bereits vorhandene Werte werden beim Einfügen erkannt und nicht doppelt gespeichert.</>
};

export const EXPORT_STEPS: ReactNode[] = [
  <>Apple Health öffnen und oben rechts auf dein Profilbild tippen.</>,
  <>Ganz unten <b>„Alle Gesundheitsdaten exportieren“</b> und dann „Exportieren“ wählen. Das kann einige Minuten dauern.</>,
  <><b>„In Dateien sichern“</b> wählen, z. B. „Auf meinem iPhone“.</>,
  <>Hier „Export-Datei wählen“ tippen und die ZIP-Datei des Exports auswählen (meist <b>„Export.zip“</b>) – oder die daraus entpackte „export.xml“.</>
];

export const APP_STEPS: ReactNode[] = [
  <>In YAZIO, Lyfta und StepsApp jeweils die Verbindung zu <b>Apple Health</b> einschalten (meist in den Einstellungen der App).</>,
  <>In der Abfrage von iOS erlauben, dass die App ihre Daten in Apple Health <b>schreiben</b> darf (YAZIO: Nahrungsenergie, Protein, Kohlenhydrate, Fett; Lyfta: Workouts; StepsApp: Schritte).</>,
  <>Prüfen kannst du das in Apple Health: Profilbild → „Apps“ → App auswählen.</>
];
