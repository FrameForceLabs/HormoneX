# HormoneX – Design-System „Noir“

Stand: Version 6. Ziel: eine Web-App, die sich auf dem iPhone wie eine native App anfühlt – tiefschwarz, ruhig, präzise und aufgeräumt, mit einem weißen Akzent („Graphit“) und sanftem Leuchten. Bis Version 5 war der Akzent Neon-Cyan.

Version 6 räumt auf: Jede Hauptseite hat einen großen Titel, eine Hauptkarte und einzeilige Zeilen. Details stehen eine Ebene tiefer und erscheinen beim Antippen. Dazu kommen Gesten wie in iOS. Keine Funktion ist dabei weggefallen.

Die TRT+-App (zwei Bildschirmaufnahmen vom 22.11.2026) diente als **Anregung für Anmutung und Bewegung**. Aus ihr ist nichts übernommen: keine Grafiken, Texte, Symbole oder Abläufe. Spritze, Symbole, Illustrationen und die Messband-Figur sind eigene SVGs. Die Muskelfigur bei den Injektionsstellen besteht aus Bildern, die der Auftraggeber selbst erstellt und bereitgestellt hat (unverändert eingebunden, siehe Abschnitt 5 „Injektionsstellen“). Wo TRT+ Funktionen zeigt, die der HormoneX-Bau-Prompt ausschließt, wurde bewusst anders gebaut (siehe „Bewusste Abweichungen“).

Dateien:

| Datei | Inhalt |
| --- | --- |
| `src/styles/tokens.css` | alle Design-Tokens als CSS-Variablen (eine Quelle) |
| `src/ui/tokens.ts` | dieselben Farben für SVG und Diagramme, Eintragsfarben, `svgId()` |
| `src/styles/app.css` | Grundlagen und Bausteine (Shell, Karten, Knöpfe, Formulare, Blätter, Hinweise …) |
| `src/styles/screens.css` | Screens Heute, Protokoll, Eintrag, Injektionsstellen, Körper |
| `src/styles/calm.css` | Version 6: große Titel, Hauptkarten, einzeilige Zeilen, ruhigere Beschriftungen, Tab-Leiste ohne Markierung |
| `src/ui/gestures.tsx` | Gesten: Zeilen wischen, Blatt nach unten ziehen, am Seitenanfang nach unten ziehen, seitlich wischen |
| `src/ui/viz.tsx` | Ring, Donut, Verlauf (Spark), Spritze, Leer-Illustration, Partikel |
| `src/ui/anatomy/` | eigene stilisierte Figur (Mann/Frau, vorne/hinten), Messband-Positionen; `pictures.ts` und `BodyPictures.tsx`: Muskelfigur aus Bildern für die Injektionsstellen |
| `public/anatomy/` | die acht Bilder der Muskelfigur (je Ansicht ganz und nah), verlustfrei als WebP |
| `src/lib/protocolView.ts` | reine Anzeige-Logik (dokumentiertes Volumen, nächster Termin, zuletzt genutzte Stelle) |

---

## 1. Tokens

### Flächen (von hinten nach vorne)

| Token | Wert | Verwendung |
| --- | --- | --- |
| `--bg` | `#050505` | Canvas (Deep Black), Statusleiste, PWA-Hintergrund |
| `--bg-2` | `#0A0A0B` | Seitenleiste |
| `--surface` | `#111113` | Karte |
| `--surface-2` | `#161618` | angehobene Karte, gedrückte Zeile |
| `--elevated` | `#1C1C1F` | Blätter, Hinweise |
| `--well` | `#0B0B0D` | Eingabefelder (vertieft) |
| `--glass` / `--glass-strong` | `rgba(20,20,23,.72)` / `rgba(26,26,30,.9)` | Tab-Leiste, Blatt, Hinweis (mit `backdrop-filter`) |
| `--line` / `--line-strong` / `--line-faint` | Weiß 8 % / 14 % / 5 % | Haarlinien, wirken auf jeder Fläche gleich |

Hintergrund: eine feste Ebene (`body::before`) mit drei weichen Lichtflecken (Akzent oben links, Grau oben rechts und unten, alle aus den Akzent-Tokens) und darüber feines Korn (`body::after`, SVG-Rauschen, 3,5 %). Sie wird beim Scrollen nicht neu gezeichnet.

### Text

| Token | Wert | Einsatz |
| --- | --- | --- |
| `--text` | `#F5F5F7` | primär |
| `--silver` | `#D4D4D8` | betont sekundär |
| `--muted` | `#A1A1AA` | sekundär |
| `--subtle` | `#8E8E96` | tertiär, Fußnoten |
| `--faint` | `#6B6B74` | nur Bedienelemente und Platzhalter, nie Fließtext |

### Akzent und Status

| Token | Wert | Einsatz |
| --- | --- | --- |
| `--accent` | `#EDEDF0` | Weiß „Graphit“: aktive Elemente, Hauptknopf, Fokus, Messwerte, Diagramme |
| `--accent-rgb` | `237 237 240` | dieselbe Farbe als Kanäle, für Leuchten und Flächen mit Deckkraft |
| `--accent-text` | Akzent 45 % mit `--silver` | ruhigere Akzentschrift: Datum oben, Zähler, Textknöpfe, aktiver Tab |
| `--accent-2` | `#8E8E96` | Grau, nur in Verläufen |
| `--accent-deep` | `#BDBDC4` | untere Kante des Hauptknopfs |
| `--accent-alt` | `#A1A1AA` | Überschrift in Hauptkarten (Training, Ernährung, Phase), zweite Linie in Diagrammen |
| `--accent-ink` | `#0B0B0D` | Schrift auf dem Akzent |
| `--ok` | `#34D399` | genommen, erledigt |
| `--warn` | `#FBBF24` | unbestätigt, ausgelassen |
| `--danger` | `#FF6B7A` | Löschen, Notfall |

Status steht nie nur als Farbe: immer Symbol **und** Wort („✓ genommen“, „? unbestätigt“).

Alle Akzentfarben der App kommen aus diesen Tokens, auch in SVG-Grafiken und Diagrammen: `src/ui/tokens.ts` verweist mit `var(--…)` darauf, und die Grafiken setzen Farben über `style`. Eine andere Akzentfarbe ist damit eine Änderung an einer Stelle. Grün, Gelb und Rot bleiben dem Status vorbehalten und sind deshalb nie Akzentfarbe.

### Eintragsfarben

Jeder Eintrag bekommt eine feste Farbe aus seiner ID (FNV-1a über sechs Farbtöne). Sie dient nur der Wiedererkennung (Symbol-Kachel, Punkt, Balken), nie einer Wertung, und vermeidet die Statusfarben:
Akzent · `#A78BFA` · `#60A5FA` · `#F472B6` · `#FB923C` · `#818CF8` (der erste Farbton folgt dem Akzent).

### Schrift

`-apple-system, SF Pro Text/Display, Inter, system-ui …` – auf Apple-Geräten SF Pro, sonst Inter oder die Systemschrift. Es wird keine Schrift mitgeliefert (schneller Start, offline, kein Abruf fremder Server). Ziffern immer `tabular-nums`, damit Werte beim Ändern nicht springen.

| Stil | Größe | Einsatz |
| --- | --- | --- |
| Large Title | 34 px; auf den Hauptseiten 38–50 px (wächst mit der Breite) | Seitentitel |
| Title 1–3 | 28 / 22 / 20 px | Karten-Hauptwerte, Abschnitte |
| Headline | 17 px | Namen in Karten |
| Body | 16 px | Text, **alle Eingabefelder** (kein Zoom unter iOS) |
| Callout / Subhead / Footnote / Caption | 15 / 14 / 13 / 12 px | Zusatzinfos, Großbuchstaben-Labels (12–13 px, +0,11 em) |
| Hero-Zahl | 68 px auf Heute, sonst 42–50 px | Dosis, Kalorien, Gewicht, Phasentag |

### Abstand und Radius

Abstand `4 · 8 · 12 · 16 · 24 · 32 · 48` (`--sp-1 … --sp-7`). Radius `12 · 16 · 20 · 28` und Pille (`--r-sm … --r-xl`, `--r-pill`): Zeilen und Felder 12–14, Karten 20, Hero-Karten und Blätter 28.

### Tiefe und Leuchten

| Token | Wirkung |
| --- | --- |
| `--hi` | 1-px-Lichtkante oben (Glas) |
| `--shadow-1…3` | Schatten für Karte, schwebende Elemente, Dialog |
| `--glow-sm/md/lg` | Leuchten in der Akzentfarbe (Hauptknopf, aktive Elemente) |
| `--focus-ring` | leuchtender Fokusring, nur bei Tastatur (`:focus-visible`) |

### Bewegung

| Token | Wert |
| --- | --- |
| `--spring` | echte Federkurve k = 380, d = 26 (6 % Überschwingen) über `linear()`; Ersatz `cubic-bezier(.34,1.4,.64,1)` |
| `--spring-soft` | Feder k = 500, d = 34 (2,5 %) für Segmente, Linien, Blätter |
| `--ease-out` | `cubic-bezier(.22,1,.36,1)` für Füllstände (kein Überschwingen bei Messwerten) |
| `--dur-1 … --dur-5` | 120 / 200 / 280 / 350 / 480 ms |
| `--stagger` | 40 ms zwischen Listenelementen |

Alle Bewegungen stehen in `@media (prefers-reduced-motion: no-preference)`; bei „Bewegung reduzieren“ gibt es keine Federn, kein Schimmern, kein Pulsieren, und nichts bleibt unsichtbar.

---

## 2. Kontrast (WCAG AA, gemessen)

Kontrastverhältnis Text zu Fläche. Letzte Spalte: ungünstigster Fall auf der getönten Hero-Karte (14 % der Farbe über `#111113`).

| Farbe | Wert | `#050505` | `#111113` | `#161618` | `#1C1C1F` | getönt |
| --- | --- | --- | --- | --- | --- | --- |
| text | `#F5F5F7` | 18,7 | 17,3 | 16,6 | 15,6 | 11,9 |
| silver | `#D4D4D8` | 13,8 | 12,8 | 12,2 | 11,5 | 9,4 |
| muted | `#A1A1AA` | 8,0 | 7,4 | 7,1 | 6,6 | 6,0 |
| subtle | `#8E8E96` | 6,3 | 5,8 | 5,6 | 5,2 | 4,8 |
| faint (nur UI) | `#6B6B74` | 3,9 | 3,6 | 3,4 | 3,2 | 3,2 |
| accent | `#EDEDF0` | 17,4 | 16,1 | 15,5 | 14,5 | 11,3 |
| accent-text | `#DFDFE3` | 15,3 | 14,2 | 13,6 | 12,8 | 10,2 |
| ok | `#34D399` | 10,6 | 9,8 | 9,4 | 8,8 | 7,7 |
| warn | `#FBBF24` | 12,2 | 11,3 | 10,8 | 10,2 | 8,6 |
| danger | `#FF6B7A` | 7,4 | 6,9 | 6,6 | 6,2 | 5,7 |
| Eintrag violett | `#A78BFA` | 7,5 | 6,9 | 6,6 | 6,2 | 5,7 |
| Eintrag blau | `#60A5FA` | 8,0 | 7,4 | 7,1 | 6,7 | 6,0 |
| Eintrag pink | `#F472B6` | 7,7 | 7,1 | 6,8 | 6,4 | 5,8 |
| Eintrag orange | `#FB923C` | 9,0 | 8,3 | 8,0 | 7,5 | 6,7 |
| Eintrag indigo | `#818CF8` | 6,8 | 6,3 | 6,1 | 5,7 | 5,2 |

Schrift auf dem Akzent (`#0B0B0D` auf `#EDEDF0`): 16,8 : 1. Haken auf Grün: 8,9 : 1. Alle Texte ≥ 4,5 : 1; `faint` wird nur für Rahmen, Pfeile und Platzhalter genutzt (≥ 3 : 1 für Bedienelemente).

Tippziele: mindestens 44 × 44 px (kleinere Knöpfe wie das Schließen-Kreuz bekommen eine unsichtbare 44-px-Fläche).

---

## 3. Bausteine

| Baustein | Aufbau |
| --- | --- |
| **Karte** | `--surface` mit 3,5 % Lichtverlauf von oben, Haarlinie, Lichtkante, Radius 20 |
| **Hero-Karte** | Radius 28, Licht in der Eintragsfarbe von oben rechts, oben eine leuchtende Kante in der Eintragsfarbe, die nach unten ausläuft |
| **Glas** | Tab-Leiste, Blatt, Hinweis: halbtransparent mit `blur(24–30px) saturate(180%)` |
| **Symbol-Kachel** | 44 px (60 px groß), Glasfläche, Symbol in der Eintragsfarbe mit leichtem Leuchten |
| **Hauptknopf** | Verlauf in der Akzentfarbe mit dunkler Schrift, Lichtkante und Leuchten; beim Drücken 97 % und stärkeres Leuchten |
| **Tab-Leiste** | schwebende Glas-Pille über dem Home-Indikator; der aktive Tab zeigt ein leuchtendes Symbol und die Beschriftung in der Akzentfarbe, ohne weitere Markierung |
| **Seitenleiste (≥ 1024 px)** | Glas, aktiver Eintrag mit leuchtendem Strich links |
| **Segmente** | iOS-Segment mit gleitendem Schieber |
| **Ring / Donut** | Fortschritt bzw. Anteile, füllt sich beim Erscheinen, Leuchten in der Ringfarbe |
| **Verlauf (Spark)** | monotone Kurve (kein Überschwingen über Messwerte), Fläche mit Farbverlauf, leuchtender letzter Punkt; Lücken werden nie als 0 gezeichnet |
| **Spritze** | eigene SVG: Glaszylinder, Skala (1/2/3/5/10/20 ml je nach Volumen), Flüssigkeit in der Eintragsfarbe, Stopfen gleitet. Zeigt **nur ein dokumentiertes Volumen** |
| **Figur** | eigene stilisierte Silhouette (Mann/Frau, vorne/hinten), Glasfüllung, Leuchtkante |
| **Kartenstapel** | Stacks als Stapel aus drei Karten; beim Zeigen fächern sie auf |
| **Blatt** | von unten mit Feder, Griff, Glas; ab 720 px als Dialog in der Mitte |
| **Hinweis (Toast)** | Glas mit leuchtender Kante und Punkt; Fehler mit roter Kante und Symbol; „Rückgängig“ immer dabei, wenn etwas gelöscht oder geändert wurde |
| **Leerer Zustand** | eigene Illustration (Orbit mit Symbol), Titel, kurzer Text, ein klarer Knopf |
| **Laden** | Schimmer-Platzhalter in Kartenform statt leerer Seite |
| **Großer Titel** | wie in iOS: der kleine Titel in der Kopfzeile erscheint erst, wenn der große aus dem Bild gescrollt ist; darüber steht in der Kopfzeile ein kurzer Untertitel in Großbuchstaben (z. B. das Datum) |
| **Hauptkarte** | eine je Hauptseite: kleine Überschrift in Großbuchstaben, ein großer Wert, eine Hauptaktion |
| **Zeilen** | einzeilig: Symbol oder Kreis, Name, Wert, Pfeil; Details erst beim Antippen |
| **Mehr-Zeile** | ganze Karte als Knopf mit Pfeil (z. B. „Vorschau auf morgen“, „Mehr anzeigen“) |
| **Suchfeld** | Lupe im Feld, die Tastatur zeigt „Suchen“ |
| **Einstellungen** | Liste nach Gruppen wie in den iPhone-Einstellungen; jeder Punkt öffnet eine eigene Unterseite mit „Zurück“ |

---

## 4. Mikro-Interaktionen

| Auslöser | Was passiert | Dauer / Kurve |
| --- | --- | --- |
| Tab wechseln | Symbol leuchtet auf, Beschriftung wechselt in die Akzentfarbe | 200 ms |
| Segment wählen | Schieber gleitet | 280 ms, `--spring-soft` |
| Knopf drücken | auf 97 % (Tab 92 %, runde Knöpfe 90 %) | 120–200 ms, `--spring` |
| Einnahme abhaken | Kreis springt auf (60 % → 100 %), Haken zeichnet sich von links | 350 ms Feder / 280 ms |
| Letzte offene Einnahme bestätigt | Ring füllt sich grün, 14 Partikel fliegen aus der Mitte, Zähler wird grün | 900 ms / 950 ms |
| Seite öffnen | Inhalt gleitet 6 px nach oben und blendet ein | 350 ms |
| Listen und Karten | erscheinen nacheinander (40 ms Versatz) | 350 ms |
| Spritze erscheint | Stopfen gleitet auf das dokumentierte Volumen, Flüssigkeit füllt sich | 900 ms, ohne Überschwingen |
| Verlauf erscheint | Kurve wird von links aufgedeckt, dann springt der letzte Punkt auf | 900 ms, Punkt ab 720 ms |
| Messbänder (Körper) | Bänder zeichnen sich nacheinander um die Figur, erfasste Bänder leuchten nach | 700 ms, 60 ms Versatz |
| Beschriftung an der Figur berühren | zugehöriges Band wird dicker und heller | 200 ms |
| Injektionsstelle wählen | Bild zoomt auf Oberkörper (scharfe Nahansicht blendet am Ende ein) oder Oberschenkel, die Stelle bekommt eine halbtransparente Scheibe, die sanft pulsiert | Zoom 460 ms, Puls 1,8 s |
| Blatt öffnen | gleitet von unten (mobil) bzw. wächst aus 96 % (Dialog) | 480 ms / 350 ms Feder |
| Hinweis erscheint | steigt 14 px auf und wächst aus 96 % | 350 ms, `--spring` |
| Kartenstapel berühren | hintere Karten fächern weiter auf | 280 ms, `--spring` |
| Laden | Schimmer läuft über die Platzhalter | 1,4 s, wiederholt |

### Gesten (ab Version 6)

| Geste | Wo | Was passiert |
| --- | --- | --- |
| Zeile nach rechts wischen | Einnahmen auf Heute | genommen, mit „Rückgängig“ |
| Zeile nach links wischen | Einnahmen auf Heute | ausgelassen, mit „Rückgängig“ |
| Blatt am Griff oder Kopf nach unten ziehen | alle Blätter | schließt; ein kurzer Zug federt zurück |
| am Seitenanfang nach unten ziehen | alle Seiten | sucht nach einer neuen App-Version (die Daten liegen auf dem Gerät und sind nie veraltet) |
| seitlich wischen | Ernährung (Tag), Gesundheit (Bereich), Kalender (Monat), Protokoll (Wochensummen) | blättert weiter |

Jede Geste hat einen gleichwertigen Knopf. Wischen und das Ziehen am Blatt funktionieren auch mit der Maus; das Ziehen am Seitenanfang gibt es nur mit dem Finger.

---

## 5. Screens

### Heute
- Kopf: Datum als kurzer Untertitel in Großbuchstaben, großer Titel „Heute“, Zähler „X von Y“ (grün, sobald alles erledigt ist).
- Hero „Als Nächstes“: Tageszeit und Uhrzeit, Name, sehr große Dosis, Anwendungsweg (mit „in X ml dokumentiert“, wenn selbst eingetragen) und zuletzt dokumentierte Stelle; bei Injektionen mit dokumentiertem Volumen die Spritze mit Skala. Knöpfe „Bestätigen“ und „Details“. Sonst „Alles erledigt“ (Ring, Partikel) oder „Heute nichts geplant“ mit dem nächsten Termin.
- Hinweis auf unbestätigte Einnahmen der letzten 14 Tage als ganzer Satz.
- Einnahmen nach Tageszeit als einzeilige Zeilen (Kreis, Name, Dosis); Wischen bestätigt oder lässt aus.
- „Vorschau auf morgen“ als eine Zeile.
- Überblick als einzeilige Zeilen: Gewicht (mit „+“), Ernährung mit Ring, Training, Check-in, Schritte, nächster Bluttest. Schnelles Erfassen über den runden Plus-Knopf.
- 14-Tage-Streifen mit Symbol je Tag und Trainingsmarke.

### Protokoll
- Phase als Hauptkarte mit großem „Tag X“ und Fortschritt bei festem Ende; darunter „Neue Phase“.
- Einträge als einzeilige Zeilen, getrennt nach „Aktiv“, „Geplant“ und „Beendet“: Symbol, Name, Rhythmus und Tageszeit, Menge. Antippen öffnet die Eintragsseite mit allen Kenndaten, „Einzeldosis“ und dem Rechenmodell.
- Injektionsstellen-Vorschau (kleine Muskelfigur vorne und hinten mit Leuchten).
- Wochensummen als „bestätigt / geplant“ mit Fortschrittsbalken in der Eintragsfarbe; Einheiten werden nie addiert.
- Stacks als einzeilige Zeilen; ohne Stacks ein Knopf „Aktive Einträge als Stack speichern“.

### Eintrag
- Kopf mit großer Symbol-Kachel; Plan-Karte mit großer Dosis, dokumentiertem Volumen, Konzentration (antippen zum Ändern) und Spritze mit Skala („nur Anzeige“).
- Kenndaten (Menge je Einnahme, Rhythmus, Konzentration laut Etikett, dokumentiertes Volumen), Knöpfe „Ändern ab Datum“ und „Einzeldosis“.
- Änderungshistorie als Zeitleiste. Die Halbwertszeit gibt es nur, wenn selbst eingetragen; das Rechenmodell ist unverändert gestrichelt und deutlich als Modell markiert.

### Injektionsstellen
- Muskelfigur aus der bereitgestellten Bildvorlage, Ansichten vorne, hinten, links und rechts (Wischen dreht weiter). Die Bilder sind unverändert ausgeschnitten, samt weißem Hintergrund; je Ansicht ein Ganzkörperbild und eine Nahansicht des Oberkörpers.
- Stelle wählen (Punkt auf der Figur oder Körperseite plus Bereich darunter): die Ansicht dreht bei Bedarf und zoomt auf den Oberkörper (die scharfe Nahansicht blendet ein) oder auf die Oberschenkel; die Stelle bekommt eine halbtransparente, sanft pulsierende Scheibe. „Ganzer Körper“ zoomt zurück.
- In einer Einnahme übernimmt erst „Speichern“ die gewählte Stelle (mit „Rückgängig“).
- Leuchten zeigt nur, **wie kürzlich** eine Stelle dokumentiert wurde (28 Tage). Legende: „Keine Empfehlung“. Die Körperseite ist nie aus dem Verlauf vorbelegt.
- „Verlauf der Stellen“: die letzten acht dokumentierten Stellen als Zeitleiste, ausdrücklich „nur Rückblick, kein Plan“.
- Übersicht aller Stellen mit „zuletzt vor X Tagen“.

### Gesundheit › Körper
- Gewicht als Hero mit großer Zahl, Veränderung im Zeitraum, 7-Tage-Mittel und Verlauf; Zeitraum 30 T / 90 T / 1 J; „Verlauf“ öffnet die Detailansicht.
- Körperfett als Donut (antippen öffnet den Verlauf) und FFMI.
- Umfänge an der Figur (Mann/Frau umschaltbar): Messband an der Messstelle, leuchtend wenn erfasst, Beschriftung mit letztem Wert; antippen öffnet Verlauf und Eintragen.
- Erfasste Werte als Kacheln mit Mini-Verlauf; weitere Werte über „+ Eintragen“. Fehlende Werte werden nie als 0 gezeigt.
- Detailansicht mit Hero (letzter Wert, Veränderung), Diagramm und Liste.

### Training
- Hauptkarte: laufendes Training („Fortsetzen“), nächster Plantag („Starten“, „Andere“) oder freies Training.
- „Diese Woche“ mit Trainings, Volumen und Sätzen; antippen öffnet Sätze pro Muskel und das Volumen je Woche.
- Pläne, Verlauf (5 Einträge, „Mehr anzeigen“), Cardio und Übungen als einzeilige Zeilen.

### Ernährung
- Tag als Untertitel in der Kopfzeile (antippen springt zu heute); Pfeile und seitliches Wischen wechseln den Tag.
- Hauptkarte: Kalorien mit Ziel, Balken und Makros, „Ziele festlegen“, Tagesart (Trainingstag oder Ruhetag).
- Mahlzeiten in einer Karte, je Mahlzeit ein „+“; dazu „Gestern kopieren“, Wasser, Apple Health und das Wochenmittel.

### Einstellungen
- Liste nach Gruppen (App, Erfassen, Daten und Schutz) mit kurzer Zusammenfassung je Punkt; jeder Punkt öffnet eine eigene Seite mit „Zurück“.

---

## 6. Bezug zu TRT+ (Anregung, keine Übernahme)

| Aufnahme | Zeit | Gesehen | In HormoneX |
| --- | --- | --- | --- |
| Video 1 (14:21, 58 s) | 0:00–0:06 | Kopf „Today · Next …“, Zähler „0 of 2“, dünne Linie | Kopf von Heute mit Datum und Zähler |
| Video 1 | 0:00–0:58 | Dosis-Karten „50 mg in 0.20 mL“ mit Uhrzeit, Weg und Haken | Hero und Einnahmezeilen; Volumen nur, wenn du es dokumentierst |
| Video 1 | 0:00–0:58 | große Spritze rechts neben den Karten | eigene Spritzen-Grafik mit Skala im Hero und auf der Eintragsseite |
| Video 1 | 0:03–0:57 | Plus/Minus ändert die Dosis, Spritzen-Galerie (verschiedene Größen, Pen „in clicks“) | **nicht gebaut** (Dosisrechner) |
| Video 1 | durchgehend | „T Fluctuation“-Wellenlinie | **nicht gebaut** (simulierter Spiegel); das bestehende Rechenmodell bleibt getrennt und gekennzeichnet |
| Video 1 | durchgehend | schwebende Tab-Pille mit Leuchten hinter dem aktiven Tab | schwebende Glas-Tab-Leiste; der aktive Tab leuchtet |
| Video 1 | durchgehend | Kürzel der Stellen unter der Kurve | Zeitleiste „Verlauf der Stellen“ (nur Rückblick) |
| Video 2 (16:14, 32 s) | 0:00–0:03 | Blatt „Injection Rotation“: Reihenfolge-Chips, Raster der Stellen | Übersicht aller Stellen und Körperkarte; **keine** geplante Reihenfolge |
| Video 2 | 0:05–0:13, 0:27–0:32 | Muskel-Anatomie mit markierter Stelle, Muskel-Chips | Muskelfigur aus der bereitgestellten Bildvorlage; Bereich und Körperseite wählen, Zoom auf die Stelle mit Markierung |
| Video 2 | 0:15–0:25 | Wissenstexte zu Technik, Nadeln und Volumen je Stelle | **nicht gebaut** (keine Empfehlungen) |

---

## 7. Bewusste Abweichungen (Regeln aus dem Bau-Prompt gehen vor)

- **Kein Dosisrechner, kein Plus/Minus an der Spritze.** Die Spritze zeigt ausschließlich ein Volumen, das du selbst dokumentierst (Einheit ml oder Feld „Volumen je Einnahme“). Aus der Konzentration wird nie etwas umgerechnet.
- **Kein simulierter Hormonspiegel.** Das vorhandene Rechenmodell (eigene Halbwertszeit, „Modellierte Restmenge, kein Blutspiegel“) bleibt das einzige Modell und ist optisch getrennt (gestrichelt).
- **Keine Empfehlung für Injektionsstellen**, keine Rotationsreihenfolge, keine Technik- oder Volumentexte. Das Leuchten zeigt nur, wie kürzlich eine Stelle dokumentiert wurde.
- **Kein Gesamtscore** im Labor und nirgendwo sonst; Veränderungen (Pfeile) sind farblich neutral, ohne „gut“ oder „schlecht“.
- **Eigene Grafiken**: Spritze, Symbole, Illustrationen und die Messband-Figur sind selbst gezeichnete SVGs. Die Muskelfigur der Injektionsstellen hat der Auftraggeber selbst erstellt; sie ist auf ausdrücklichen Wunsch unverändert eingebunden.
- **CSS statt Tailwind und Framer Motion**: Federkurven über CSS `linear()`, Übergänge und Keyframes. Gleiche Wirkung, keine zusätzliche Bibliothek, schneller Start, offline.
- **Nur dunkel**, Deutsch, mobil zuerst; ab 720 px Dialoge statt Blätter, ab 1024 px Seitenleiste.
- **Eine feste Akzentfarbe** (Weiß „Graphit“), keine Farbwahl in der App. Grün, Gelb und Rot bleiben dem Status vorbehalten.

---

## 8. Qualität

- 60 fps: bewegt werden nur `transform` und `opacity` (plus Strichlängen in SVG); der Hintergrund ist eine feste Ebene. Dauerhaft läuft nur, was einen Zustand zeigt: Lade-Schimmer, der langsame gestrichelte Ring im Hero (wenn keine Spritze gezeigt wird), der Puls an einer gewählten Stelle und der Punkt am Geräte-Knopf.
- Barrierefreiheit: Kontrast siehe oben, Tippziele ≥ 44 px, leuchtender Fokusring bei Tastatur, alle Grafiken mit Beschriftung (z. B. „Spritze, 0,2 ml dokumentiert (Skala 1 ml)“), „Bewegung reduzieren“ wird beachtet.
- Datenschutz: keine Schriften, Bilder oder Skripte von fremden Servern; alles bleibt auf dem Gerät.
- Datenmodell: neue, optionale Felder (`Entry.concentration/concUnit`, `EntryVersion.volumeMl`, dieselben in Stacks). Alte Backups und Einträge ohne diese Felder bleiben gültig (Tests in `src/lib/protocolView.test.ts`).
