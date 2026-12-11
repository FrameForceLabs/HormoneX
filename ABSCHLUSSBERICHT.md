# HormoneX – Abschlussbericht

Stand: 11.12.2026 · Version 6.0.0

## Version 6.0.0: Aufgeräumtes Design in Weiß, Gesten und Einstellungen als Liste

### Auftrag

- Die App sollte übersichtlicher werden, minimalistisch und modern, ohne eine Funktion einzuschränken.
- Die Stichpunkte des Auftraggebers: klare Optik mit dunklem Design und Glas; Bedienung mit dem Daumen, Gesten und
  kleine Animationen; überall dieselben Bausteine.
- Das Leuchten sollte bleiben.
- Ein Entwurf des Auftraggebers für „Heute“ gab die Menge an Text und Information vor. Die anderen Hauptseiten folgen
  derselben Menge.
- Dazu sollte es Farbvarianten geben. Gezeigt wurden sechs (Neon, Eisblau, Indigo, Violett, Graphit, Champagner);
  gewählt wurde Weiß, die Variante „Graphit“.

### Was gebaut wurde

- **Aufbau der Hauptseiten** (`src/styles/calm.css`):
  - Jede Hauptseite hat einen großen Titel und darüber in der Kopfzeile einen kurzen Untertitel, etwa das Datum.
    Darunter folgen eine Hauptkarte und einzeilige Zeilen. Details stehen eine Ebene tiefer und öffnen sich beim Antippen.
  - Die Logo-Leiste über jeder Seite entfällt; das Logo steht jetzt unten im Menü.
  - Lange Erklärtexte sind kürzer oder stecken in aufklappbaren Abschnitten, etwa „Warum über Apple Health?“.
- **Heute** nach dem Entwurf:
  - Oben stehen Datum, großer Titel und der Zähler „X von Y“.
  - „Als Nächstes“ zeigt die Dosis sehr groß; die Spritze erscheint nur bei dokumentiertem Volumen.
  - Die Einnahmen sind einzeilige Zeilen, dazu kommen „Vorschau auf morgen“, der Überblick als Zeilen und der
    14-Tage-Streifen.
  - Unbestätigte Einnahmen der letzten 14 Tage werden in einem ganzen Satz genannt. Nichts gilt als genommen, bevor
    du es bestätigst.
- **Protokoll:**
  - Die Phase ist die Hauptkarte.
  - Die Einträge stehen als Zeilen unter „Aktiv“, „Geplant“ und „Beendet“. Kenndaten, „Einzeldosis“ und das
    Rechenmodell findest du auf der Seite des Eintrags.
  - Die Wochensummen zeigen „bestätigt / geplant“.
- **Training, Ernährung und Gesundheit** sind gleich aufgebaut: Hauptkarte, Zeilen, „Mehr anzeigen“. In „Körper“
  kommen weitere Werte über „+ Eintragen“ dazu. Fehlende Werte erscheinen nie als 0.
- **Injektionsstellen:**
  - Die Übersicht zeigt zuerst die genutzten Stellen, die übrigen unter „Noch nicht genutzt“.
  - Die Reihenfolge ist immer die feste Liste, nie nach Zeit sortiert. Das Leuchten bleibt mit „Keine Empfehlung“.
- **Einstellungen:** Sie sind jetzt eine Liste nach Gruppen wie auf dem iPhone. Jeder Punkt zeigt seinen aktuellen Wert
  und öffnet eine eigene Seite mit „Zurück“ (`/einstellungen/…`).
- **Gesten** (`src/ui/gestures.tsx`), jede mit einem gleichwertigen Knopf:
  - Auf „Heute“ eine Einnahme nach rechts wischen: genommen. Nach links: ausgelassen. Beides mit „Rückgängig“.
  - Ein Blatt nach unten ziehen schließt es; ein kurzer Zug federt zurück.
  - Am Seitenanfang nach unten ziehen sucht nach einer neuen App-Version.
  - Seitlich wischen wechselt in Ernährung den Tag, in Gesundheit den Bereich, im Kalender den Monat und im
    Protokoll die Woche.
  - Wischen und das Ziehen am Blatt gehen mit Finger und Maus, das Ziehen am Seitenanfang nur mit dem Finger.
    Senkrechtes Scrollen über den Zeilen bleibt möglich.
- **Kleine Animationen:**
  - Beim Bestätigen läuft ein Ring um den Haken, und der Zähler hüpft kurz.
  - Das Symbol des gewählten Tabs springt auf, ebenso der Favoriten-Stern.
  - Bei „Bewegung reduzieren“ entfällt alles.
- **Suchfeld** mit Lupe bei Lebensmitteln, Übungen, Notizen und Laborwerten.
- **Querformat:** Die installierte App dreht sich mit und hat dafür ein eigenes, flacheres Layout.
- **Farbe:**
  - Der Akzent ist jetzt Weiß („Graphit“) statt Neon-Cyan.
  - Alle Akzentfarben kommen aus `src/styles/tokens.css`, auch in Diagrammen, der Zeitachse, der Spritze und der Figur.
    Vorher standen viele Farben fest im Code. Eine andere Farbe ist damit eine Änderung an einer Stelle.
  - Grün, Gelb und Rot bleiben dem Status vorbehalten.
- **Behobene Fehler:**
  - Notiz auf dem iPad: Das Blatt setzte 30 ms nach dem Öffnen den Fokus neu. Hattest du schon ins Textfeld getippt,
    landete der Text nicht im Feld. Ein Test, der gelegentlich fehlschlug, hat das gezeigt.
  - Rechner: Der Platzhalter lag über der Einheit „nmol/L“. Der Platz rechts im Feld richtet sich jetzt nach der
    Länge der Einheit.
- **Kompatibel:** Die Datenbank braucht keine neue Version. Vorhandene Einträge und Backups bleiben gültig.

### Was getestet wurde

- Typprüfung (`tsc -b`) ohne Fehler, Produktions-Build ohne Warnungen.
- Unit-Tests (Vitest): 150 Tests in 15 Dateien, alle grün.
- End-to-End (Playwright, Chromium): alle 29 Tests grün, davon 5 neu:
  - Wischen auf „Heute“ mit Finger und Maus, mit „Rückgängig“.
  - Blatt nach unten ziehen; seitlich wischen in Ernährung, Gesundheit und Kalender; am Seitenanfang nach unten ziehen.
  - Einstellungen als Liste mit Unterseite und „Zurück“.
  - Zusätzlich mit der Ersatzschrift von GitHub (DejaVu Sans): ebenfalls alle 29 grün. Auch der Lauf auf GitHub war grün.
  - Der Test mit zwei Geräten lief nach der Fokus-Korrektur zehnmal hintereinander fehlerfrei.
- Gesten-Prüfung mit Touch und Maus: 27 von 27 Prüfungen bestanden. Geprüft wurden:
  - Wischen und ein kurzer Zug, der zurückfedert
  - senkrechtes Scrollen über den Wischzeilen
  - Ziehen am Blatt
  - seitliches Wischen in vier Bereichen
  - Ziehen am Seitenanfang
  - keine Konsolenfehler
- Barrierefreiheit:
  - Alle Tippflächen sind mindestens 44 px groß, alle Knöpfe haben einen Namen, nichts scrollt seitlich.
  - Das Prüfskript meldet bei 7 Knöpfen mit Farbverlauf zu wenig Kontrast, weil es Verläufe nicht lesen kann.
  - Nachgerechnet: Die Schrift hat auch auf dem dunkelsten Teil des Verlaufs 10,5 : 1.
- Kein seitliches Scrollen und keine Konsolenfehler auf allen Seiten bei 390 px (End-to-End-Test). Die sechs
  Hauptseiten habe ich zusätzlich im Querformat, auf einem kleinen iPhone (320 px) und auf dem iPad hoch und quer
  geprüft: alle 24 Ansichten ohne seitliches Scrollen und ohne Konsolenfehler.
- Kontrast: Akzentschrift mindestens 10,2 : 1, Schrift auf dem Akzent 16,8 : 1 (Werte in `DESIGN.md`).
- Screenshots der fünf Hauptseiten in allen sechs Farbvarianten und zwei Videos (Rundgang und Farbwechsel) habe ich
  angesehen und dem Auftraggeber geschickt.

### Was nicht geprüft werden konnte

- In der Testumgebung gibt es kein echtes iPhone. Die Gesten wurden im Test-Browser (Chromium) mit Touch-Emulation und
  mit der Maus geprüft. Wie sich das Ziehen auf dem iPhone anfühlt, bitte einmal selbst ausprobieren.
- Die veröffentlichte Seite konnte ich aus der Testumgebung nicht aufrufen. Geprüft habe ich den Lauf auf GitHub:
  Tests und Veröffentlichung.

### Grenzen

- Es gibt eine feste Akzentfarbe; die anderen Varianten sind in der App nicht wählbar.
- Am Seitenanfang nach unten ziehen lädt keine Daten nach, denn sie liegen ohnehin auf dem Gerät. Es sucht nur nach
  einer neuen Version der App.
- Wischen zum Bestätigen gibt es nur bei den Einnahmen auf „Heute“.

## Version 5.0.0: Muskelfigur aus Bildern, Labor, Fotos und Einführung im neuen Stil

### Auftrag

- Labor, Fotos und Einführung sollten den Stil von Version 4 bekommen. Der Menüpunkt „Sofort Hilfe holen“ sollte weg.
- Die Injektionsstellen sollten eine realistische Muskelfigur von allen Seiten zeigen, so wie die bereitgestellte Bildvorlage.
  Beim Antippen einer Stelle zoomt die Ansicht, etwa auf den Oberkörper, und die Stelle ist markiert.
- Die Bilder sollten genau so verwendet werden, wie sie bereitgestellt wurden: keine neuen Bilder, kein Freistellen.
  Eine 3D-Figur aus einer Zwischenrunde wurde auf Wunsch wieder entfernt und nie veröffentlicht.

### Was gebaut wurde

- **Muskelfigur aus Bildern** (`src/ui/anatomy/pictures.ts`, `src/ui/anatomy/BodyPictures.tsx`, `public/anatomy/`):
  - Die Bilder hat der Auftraggeber selbst erstellt. Die acht Ansichten (vorne, hinten, links und rechts, je ganz und nah)
    sind nur ausgeschnitten und sonst Pixel für Pixel unverändert, samt weißem Hintergrund.
  - Sie liegen als verlustfreies WebP vor (zusammen etwa 1 MB) und werden für den Offline-Betrieb vorgeladen.
  - Oben wählst du die Ansicht. Seitliches Wischen dreht zur nächsten (vorne, links, hinten, rechts).
  - Stelle wählen, per Punkt auf der Figur oder mit Körperseite und Stelle darunter: Die Ansicht dreht bei Bedarf und zoomt
    auf den Oberkörper (die scharfe Nahansicht blendet am Ende ein) oder auf die Oberschenkel. Die Stelle bekommt eine
    halbtransparente, sanft pulsierende Scheibe. „Ganzer Körper“ zoomt zurück.
  - Das Leuchten zeigt weiter nur, wie kürzlich eine Stelle dokumentiert wurde, mit „Keine Empfehlung“.
    Die Körperseite wird nie aus dem Verlauf vorbelegt.
  - Die Protokoll-Seite zeigt eine kleine Vorschau (vorne und hinten) mit Leuchten.
- **Stelle in einer Einnahme:** Antippen wählt die Stelle und zoomt. Erst „Speichern“ übernimmt sie, mit „Rückgängig“.
  „Entfernen“ löscht eine gesetzte Stelle. Vorher schloss schon der erste Tipp das Blatt, sodass der Zoom nie zu sehen war.
- **Seitenanfang:** Eine neu geöffnete Seite beginnt oben, „Zurück“ behält die Position. Vorher öffnete sich zum Beispiel
  „Injektionsstellen“ halb heruntergescrollt.
- **Labor:**
  - Eine Überblick-Karte zeigt den nächsten geplanten Bluttest, sonst den letzten Befund.
  - „Marker im Verlauf“ sind Kacheln mit letztem Wert, Einheit, Veränderung zum vorigen Wert (nur bei gleicher Einheit)
    und Mini-Verlauf.
  - „über Laborbereich“ oder „unter Laborbereich“ erscheint nur, wenn dieser Hinweis in den Einstellungen an ist, nur mit
    dem Bereich des Labors und immer mit Symbol und Wort.
  - Die Befund-Seite hat eine Kopfkarte. Die Einnahmen am Testtag stehen als Zeilen mit Status.
- **Fotos:** Überblick-Karte, Hinweis zum Datenschutz, Karte „Zwei Fotos vergleichen“ und die Fotos nach Monaten im Raster.
- **Einführung:** Fortschritt „Schritt 1 von 2“, Logo, Übersicht der Bereiche und eigene Karten für Zustimmung, Module
  und Profil.
- **Menü:** „Sofort Hilfe holen“ ist aus dem Menü entfernt. Die Notfallseite bleibt über die Einstellungen erreichbar,
  vor der Einrichtung über den Hinweis in der Einführung.
- **Kompatibel:** Die Kennungen der Stellen sind gleich geblieben. Die Datenbank braucht keine neue Version, vorhandene
  Einträge und Backups bleiben gültig.

### Was getestet wurde

- Typprüfung (`tsc -b`) ohne Fehler, Produktions-Build ohne Warnungen. Die acht Bilder sind im Offline-Speicher.
- Pixelvergleich: Die ausgeschnittenen Bilder stimmen Pixel für Pixel mit der Vorlage überein.
- Unit-Tests (Vitest): 150 Tests in 15 Dateien, davon 9 neu:
  - Die Bildgrößen im Code stimmen mit den Dateien überein.
  - Jede Stelle gibt es links und rechts. Jede liegt auf dem Bild und auf der richtigen Körperseite.
  - Die ganze Figur passt in die Bühne, auf dem Handy wie auf größeren Bildschirmen.
  - Der Zoom vergrößert mindestens 1,3-fach, die Stelle liegt mindestens 22 px innerhalb des Rands, und kein Bild wird
    mehr als 1,21-fach über seine Auflösung vergrößert.
- End-to-End (Playwright, Chromium): alle 24 Tests grün, davon 2 neu:
  - Ansichten, Wischen, Stelle wählen mit Zoom und Markierung, Körperseite wechseln, „Ganzer Körper“.
  - Stelle in einer Einnahme: Antippen zoomt, ohne das Blatt zu schließen. Erst „Speichern“ übernimmt die Stelle,
    auch bei Doppeltipp.
  - Zusätzlich mit der Ersatzschrift von GitHub (DejaVu Sans).
- Tippflächen sind mindestens 44 px groß. Einzige Ausnahme ist der Link „112“ im Fließtext der Hilfe-Seite; für Links
  im Text gilt die Mindestgröße nicht.
- Keine Konsolenfehler. Screenshots und ein Video bei 390 × 844 in doppelter Auflösung.

### Was nicht geprüft werden konnte

- In der Testumgebung gibt es kein echtes iPhone. Wischen, Zoom und Überblendung wurden nur im Test-Browser (Chromium)
  mit Maus-Gesten geprüft.

### Grenzen

- Die Muskelfigur gibt es in einer Ausführung. Die Auswahl Mann/Frau gilt weiter für die Messband-Figur unter Körper.
- Der erste Aufruf lädt etwa 1 MB mehr (die Bilder). Danach läuft alles ohne Netz.

## Version 4.0.0: Neues Design

### Auftrag

HormoneX sollte so aussehen und sich so anfühlen, dass man es für eine native iPhone-App hält. Die Vorlage waren
zwei Bildschirmaufnahmen der App TRT+ und ein ausführlicher Design-Prompt. Den Anfang machten das Design-System und
die wichtigsten Seiten: Heute, Gesundheit › Körper und Protokoll.

### Was gebaut wurde

- **Design-System** (`src/styles/tokens.css`, `src/ui/tokens.ts`, beschrieben in `DESIGN.md`):
  - tiefes Schwarz (#050505) mit Neon-Cyan (#00E5FF) als Akzent; jeder Eintrag hat eine feste eigene Farbe
  - Glasflächen mit Unschärfe, feine Körnung im Hintergrund, Leuchten statt harter Rahmen
  - Federkurven für Bewegungen; bei „Bewegung reduzieren“ läuft alles ohne Animation
  - Schrift vom System (auf Apple-Geräten SF Pro); das Schrift-Paket Archivo entfällt
  - `DESIGN.md` enthält auch die Bausteine, eine Tabelle der Mikro-Interaktionen und die Bezüge zu den Stellen in den Videos
- **Bausteine** (`src/ui/viz.tsx`, `src/ui/anatomy/`): Ring, Donut, Mini-Verlauf, Spritze mit Skala, Funkenregen
  und eine selbst gezeichnete Körperfigur (Mann und Frau, vorne und hinten).
- **Heute:**
  - Oben Datum, Titel und der Zähler „0 von 4“ mit Fortschrittslinie.
  - Eine Karte „Als Nächstes“ zeigt Dosis, Spritze, Applikationsweg und die zuletzt genutzte Stelle, dazu die Knöpfe „Bestätigen“ und „Details“.
  - Darunter liegen Schnellaktionen (Gewicht, Check-in, Einzeldosis, Blutdruck) und Kacheln: Gewicht mit Verlauf, Ernährung, Training,
    Check-in, Schritte, nächster Bluttest und ein Streifen für die letzten 14 Tage.
  - Sind alle Einnahmen bestätigt, erscheint ein grüner Ring „Alles erledigt“ mit kurzem Funkenregen.
- **Gesundheit › Körper:**
  - Gewicht groß mit Verlauf (30 T, 90 T, 1 J) und Veränderung im Zeitraum.
  - Körperfett als Ring (fettfrei und Fett) und FFMI als eigene Karte.
  - Figur mit leuchtenden Maßbändern für die erfassten Umfänge; Antippen öffnet Verlauf und Eintragen. Fehlende Werte erscheinen als „–“, nie als 0.
- **Protokoll:**
  - Die Phase ist eine große Karte mit der Tageszahl.
  - Jeder Eintrag hat eine eigene Karte mit Dosis, Rhythmus, nächster Einnahme und letzter Stelle.
  - Stacks liegen als gestapelte Kartendecks da.
- **Eintrag:** Plan-Karte mit Spritze und Konzentration („nur Anzeige“). Die Änderungen sind eine Zeitleiste.
- **Injektionsstellen:** Körperansicht vorne und hinten. Eine Stelle leuchtet umso heller, je kürzer ihre letzte Nutzung
  zurückliegt (bis 28 Tage), mit dem Hinweis „Keine Empfehlung“. Darunter steht der Verlauf als nummerierte Liste.
- **Überall:** große Titel, die beim Scrollen in die Kopfzeile wandern, eine schwebende Tab-Leiste mit gleitender Markierung,
  ein neuer Startbildschirm, Hinweise mit „Rückgängig“, Blätter aus Glas, Diagramme und Zeitachse in den neuen Farben.
- **Zwei neue, freiwillige Felder:**
  - „Volumen (ml)“ je Plan-Version und „Konzentration“ je Eintrag, reine Dokumentation.
  - Die Spritze zeigt nur ein Volumen, das du selbst dokumentiert hast: entweder die Einheit ml oder das Feld „Volumen“.
  - HormoneX rechnet nichts um, auch nicht über die Konzentration.
- **Kompatibel:** Die Datenbank braucht keine neue Version. Vorhandene Daten bleiben unverändert.

### Bewusst nicht übernommen

Diese Punkte des Prompts widersprechen den Regeln „Logbuch, kein Arzt“ und „nichts kopieren“:

- Dosis-Rechner, +/− an der Spritze und Umrechnung über die Konzentration
- simulierte Testosteron-Kurve; das vorhandene Rechenmodell bleibt getrennt und beschriftet
- Labor-Score, Rotations-Empfehlung, Wissens- und Technik-Texte
- Grafiken, Texte und Name von TRT+; „TRT+“ kommt in der App nicht vor
- Tailwind und Framer Motion: Stattdessen gibt es eigenes CSS mit gleichwertigen Federkurven, ohne neue Pakete.

### Was getestet wurde

- Typprüfung (`tsc -b`) ohne Fehler, Produktions-Build ohne Warnungen.
- Unit-Tests (Vitest): 141 Tests in 14 Dateien, davon 12 neu:
  - Das Volumen kommt nur aus eigener Dokumentation; es wird nie umgerechnet.
  - Nächste Einnahme und letzte Stelle; das Leuchten der Körperkarte.
  - Eintragsfarben, Verlaufskurve ohne Überschwingen, Spritzenskala.
  - Die neuen Felder überstehen Backup und Update; ältere Einträge ohne die Felder bleiben gültig.
- End-to-End (Playwright, Chromium): alle 22 Tests grün auf dem endgültigen Stand.
  - Ein Test wurde genauer: Für kurze Zeit können zwei „Rückgängig“-Knöpfe gleichzeitig sichtbar sein.
  - Der Gerätewechsel-Test schlug in einem frühen Lauf einmal fehl. In gezielten Wiederholungen und drei vollen Läufen
    danach trat das nicht mehr auf.
  - Zusätzlich mit der breiteren Ersatzschrift von Linux (DejaVu Sans) wie auf GitHub. Dabei ragten auf der Hilfe-Seite
    die langen Nummern der TelefonSeelsorge über den Rand. Jetzt rutschen sie bei Platzmangel in eine eigene Zeile.
- Kontraste nachgemessen: Text erreicht auf allen Flächen mindestens 4,5 : 1 (WCAG AA). Tippflächen sind mindestens 44 px groß.
- Screenshots bei 390 × 844 und 1280 × 820, auch mit „Bewegung reduzieren“. Keine Konsolenfehler.

### Was nicht geprüft werden konnte

- In der Testumgebung gibt es kein echtes iPhone. Glas-Unschärfe, Federbewegungen und Flüssigkeit wurden nur im
  Test-Browser (Chromium) geprüft. Kennt ein Browser die Federkurven nicht, nimmt er normale Übergänge.

### Grenzen

- Labor, Foto-Vergleich und Einführung haben den neuen Grundstil, aber noch keinen eigenen Umbau.
  Eine Labor-Grafik ist möglich, ein Score bleibt ausgeschlossen.

## Version 3.0.0: Knopf „Anderes Gerät“ für iPhone und iPad

### Auftrag

iPhone und iPad sollten denselben Stand haben, ohne Konto und ohne Server. Gewünscht war ein kleiner Knopf neben
den drei Strichen: Auf dem einen Gerät drücken sichert den neuen Stand, auf dem anderen drücken lädt ihn. Das
Passwort sollte sich mit Face ID eingeben lassen.

### Wie es gelöst ist

- Eine Website kann nicht selbst in iCloud speichern und kein eigenes Face-ID-Fenster zeigen. Zwei Wege stehen ihr aber offen:
  - Über das Teilen-Fenster lässt sich eine Datei in iCloud Drive sichern und dort wieder öffnen.
  - Safari speichert Passwörter im iCloud-Schlüsselbund und füllt sie nach Face ID aus.
- Daraus ergibt sich der Ablauf:
  1. Auf dem einen Gerät: Knopf → „Für anderes Gerät sichern“. Es entsteht die verschlüsselte Datei `HormoneX-Geraetewechsel.json`.
  2. Im Teilen-Fenster: „In Dateien sichern“ → iCloud Drive.
  3. Auf dem anderen Gerät: Knopf → „Von anderem Gerät laden“ → Datei wählen → Passwort per Face ID → Vorschau → Übernehmen.
- Das sind ein paar Fingertipps mehr als bei einem echten Abgleich, dafür ohne Konto, ohne Server und ohne Kosten.

### Was gebaut wurde

- **Knopf neben dem Menü** auf allen Seiten: Symbol mit zwei Geräten, 44 × 44 px.
  - Ein Punkt zeigt, dass es seit der letzten Sicherung neue Einträge oder Änderungen gibt.
  - Den Punkt gibt es erst nach dem ersten Sichern oder Laden; vorher gibt es nichts zu vergleichen.
  - Laden und Einstellungen lösen den Punkt nicht aus, nur eigene Einträge.
- **Sichern:**
  - Die Datei ist immer verschlüsselt (AES-256-GCM wie verschlüsselte Backups). Sie trägt den Gerätenamen (z. B. „iPhone“) und eine Kennung.
  - Erstes Mal: Formular mit Benutzername „HormoneX-Backup“ und einem Feld für ein neues Passwort mit Passwortregeln.
    Safari schlägt ein starkes Passwort vor und speichert es im Schlüsselbund.
  - Danach: Feld für das gespeicherte Passwort. Safari zeigt es über der Tastatur und füllt es nach Face ID aus.
  - Ein Prüfwert (PBKDF2) erkennt Tippfehler: „Das Passwort passt nicht zu deiner letzten Sicherung.“
    Er kommt in keine Sicherung. Ein neues Passwort lässt sich jederzeit festlegen.
  - Das Teilen-Fenster bekommt nur die Datei. Geht es nicht direkt auf (das Verschlüsseln dauert manchmal zu lange) oder
    bricht man ab, gibt es „Teilen“ und „Herunterladen“ für einen neuen Versuch. Ohne Teilen-Funktion (Computer) wird die
    Datei heruntergeladen.
  - Fotos und Anhänge lassen sich weglassen. Das Sichern zählt auch als Backup („Letztes Backup“ auf der Daten-Seite).
- **Laden:**
  - Vorschau vor dem Übernehmen:
    - von welchem Gerät und von wann die Datei ist
    - drei Zahlen: neu / anders als hier / nur auf diesem Gerät
    - neue Einträge je Bereich
    - ob die Einstellungen abweichen
  - Hinweise:
    - Die Datei wurde schon geladen (iCloud Drive braucht manchmal einen Moment).
    - Sie ist älter als die zuletzt geladene.
    - Sie stammt von diesem Gerät.
  - „Neue Einträge ergänzen“: Nur Fehlendes kommt dazu. Nichts wird geändert oder gelöscht.
  - „Genau diesen Stand übernehmen“: Daten und Einstellungen kommen wie in der Datei.
    - PIN, Sperre und der Gerätewechsel-Zustand dieses Geräts bleiben.
    - Es gibt eine Rückfrage. Eine zweite folgt, wenn Einträge verloren gehen, die nur hier liegen.
  - Der Vorschlag lautet „Genau übernehmen“, wenn dabei nichts verloren geht, was nur hier liegt, und es mehr bringt:
    - bei geänderten Einträgen
    - auf einem frisch eingerichteten Gerät; dann kommen auch Einheiten, Ziele und Profil mit
    - Sonst lautet er „Ergänzen“.
  - Beides lässt sich direkt danach rückgängig machen, samt Vermerk „zuletzt geladen“.
  - Dieselbe geplante Einnahme, auf beiden Geräten bestätigt, zählt nicht doppelt.
- **Karte „Anderes Gerät“** auf der Seite Daten mit beiden Knöpfen; im Fenster eine Anleitung „So funktioniert’s“.
- **Kompatibel:**
  - Das Dateiformat bleibt Version 1. Ältere HormoneX-Versionen lesen die Datei als normales verschlüsseltes Backup.
  - Die Datenbank braucht keine neue Version.
  - Die neuen Einstellungen bekommen beim Update Standardwerte.

### Was getestet wurde

- Typprüfung (`tsc -b`) ohne Fehler, Produktions-Build erfolgreich.
- Unit-Tests (Vitest): 129 Tests in 13 Dateien, davon 17 für den Gerätewechsel:
  - Standardwerte nach dem Update von Version 2.
  - Datei: Gerät und Kennung, verschlüsselt, ohne Gerätewechsel-Zustand, falsches Passwort.
  - Vergleich: neu, anders, nur hier, gleicher Stand.
    - geplante Einnahmen mit anderer Kennung
    - Felder ohne Wert und andere Reihenfolge der Schlüssel
    - Einstellungen ohne Zeitstempel
  - Vorschlag zwischen „Ergänzen“ und „Genau übernehmen“.
  - Ergänzen und Rückgängig.
  - Ersetzen behält PIN, Sperre und Zustand. Rückgängig per Schnappschuss, auch mit lesbaren Fotos.
  - Datei ohne Fotos oder ohne Einstellungen.
  - Punkt am Knopf: eigene Einträge ja, Laden und Einstellungen nein; erst nach dem ersten Sichern.
  - Gerätename und Zeitangaben.
- End-to-End (Playwright, Chromium): 22 Tests, davon 6 für den Gerätewechsel.
  Zwei getrennte Browser stehen für iPhone (390 × 844) und iPad (820 × 1180):
  - iPhone sichert, iPad ergänzt und behält die eigene Notiz, danach in die andere Richtung.
  - Neues iPad ohne Einträge übernimmt alles samt Einstellungen.
  - Ersetzen: falsches Passwort, zwei Rückfragen, Rückgängig.
  - Nachgebildetes Teilen-Fenster: geht nicht direkt auf, abgebrochen, erfolgreich.
    Dazu die Formularfelder für den Schlüsselbund und die Erkennung von Tippfehlern.
  - Knopf 44 px direkt neben dem Menü, Punkt, Karte auf der Daten-Seite.
  - Ergänzen und Rückgängig.
  - Offline öffnet das Fenster „Anderes Gerät“ ebenfalls.
- Gegenprobe: Mit absichtlich eingebauten Fehlern schlugen die Tests an.
- Keine Konsolenfehler. Layout bei 390 px (iPhone) und 820 px (iPad) per Screenshot geprüft.

### Was nicht geprüft werden konnte

- In der Testumgebung gibt es kein echtes iPhone oder iPad. Nur nachgebildet bzw. über die Formular-Merkmale geprüft, die Safari auswertet:
  - Teilen-Fenster
  - „In Dateien sichern“ und iCloud Drive
  - Passwortvorschlag von Safari
  - Ausfüllen mit Face ID
- Wie schnell iCloud Drive eine neue Datei auf das andere Gerät bringt, hängt von Apple ab.

### Grenzen

- Es gibt keinen automatischen Abgleich: Du tippst auf beiden Geräten.
- „Ergänzen“ bringt keine Änderungen und keine Löschungen mit. „Genau übernehmen“ ersetzt den Stand des Geräts.
- HormoneX speichert nicht, wann ein einzelner Eintrag geändert wurde. Bei zwei geänderten Fassungen desselben
  Eintrags entscheidest du über die Wahl beim Laden, welche gilt.
- Der iCloud-Schlüsselbund muss auf beiden Geräten eingeschaltet sein, sonst tippst du das Passwort von Hand ein.

## Version 2.0.0: Apple Health, YAZIO, Lyfta und StepsApp

### Auftrag

YAZIO, Apple Health, Lyfta und StepsApp sollten sich mit HormoneX verbinden lassen:
- Die Apps direkt aus HormoneX öffnen.
- Die Daten der Apps in HormoneX sehen, etwa Kalorien und Makros oder Workouts.
- Gewicht, Blutdruck und Blutzucker in HormoneX eintragen und mit Apple Health abgleichen.

Vorher galt es herauszufinden, ob das über Konten oder die Apple-ID geht oder wie sonst.

### Was möglich ist und was nicht

- **Apple Health hat keine Web-Schnittstelle.** Lesen und Schreiben geht nur in einer echten iPhone-App mit HealthKit.
  Eine Website bekommt keinen Zugriff, auch nicht über „Mit Apple anmelden“: Diese Anmeldung liefert keine Gesundheitsdaten.
- **YAZIO hat keine öffentliche Schnittstelle.** Es gibt nur inoffizielle, nachgebaute Zugänge; HormoneX nutzt sie nicht.
  YAZIO schreibt aber Kalorien und Makros in Apple Health, wenn man das in YAZIO einschaltet.
- **Lyfta** speichert Workouts in Apple Health. Lyfta bietet zusätzlich eine API mit persönlichem Schlüssel. Die Seite
  dazu war aus der Testumgebung nicht erreichbar, deshalb ist nicht geprüft, ob ein Browser sie direkt nutzen darf.
- **StepsApp** gleicht Schritte mit Apple Health ab. Einen dokumentierten Direktlink in die App gibt es nicht.
- **Kurzbefehle sind der Weg für eine Website.** Ein Link `shortcuts://run-shortcut?name=…&input=text&text=…` startet einen
  Kurzbefehl und übergibt ihm Text. Kurzbefehle können Apple Health lesen („Health-Messwerte suchen“) und
  beschreiben („Health-Messwert protokollieren“). Fertige Kurzbefehl-Dateien kann eine Website nicht installieren, daher
  legt man die Kurzbefehle einmal nach Anleitung selbst an.

Deshalb dient Apple Health als Drehscheibe. HormoneX braucht dafür kein Konto, keinen Schlüssel und keinen Server.

### Was gebaut wurde

- **Seite „Apple Health & Apps“** (Menü und Einstellungen):
  - „Öffnen“-Links für YAZIO, Lyfta, StepsApp und Apple Health.
  - Werte holen und eintragen.
  - Anleitung für vier Kurzbefehle mit Schalter „ist eingerichtet“.
  - Übersicht und Löschen übernommener Daten mit „Rückgängig“.
- **Werte holen, schnell:** Der Kurzbefehl „HX Health holen“ legt Kalorien, Makros und Schritte der letzten 7 Tage in die
  Zwischenablage. HormoneX liest den Text ein, als Rückfall auch per Einfügen von Hand.
  - Datumsformate auf Deutsch, auf Englisch und nach ISO werden erkannt.
  - Ebenso Komma und Punkt, Tausendertrennzeichen, kJ, lb und mmol/L.
- **Werte holen, vollständig:** Die Export-Datei aus Apple Health (Export.zip oder export.xml) wird stückweise im Browser
  gelesen, auch sehr große Dateien und ZIP64. Übernommen werden:
  - Ernährung je Tag
  - Workouts
  - Gewicht, Körperfett, Blutdruck, Blutzucker, Ruhepuls und Schritte
- **Vorschau vor dem Übernehmen:** Je Bereich gibt es einen Schalter und die Anzeige „neu / aktualisiert / schon vorhanden“.
  - Schon vorhandene Werte werden erkannt, auch selbst erfasste und an Apple Health gesendete.
  - Jede Übernahme lässt sich rückgängig machen.
- **Eintragen in Apple Health:** Nach dem Speichern von Gewicht, Blutdruck oder Blutzucker erscheint „An Health senden“.
  - HormoneX fragt danach, ob der Wert angekommen ist. Erst nach „Ja“ gilt er als „in Apple Health“.
  - Eine Website kann den Erfolg nicht selbst feststellen.
  - Status immer als Symbol plus Wort: „nicht in Apple Health“, „in Apple Health“, „aus Apple Health“.
- **Blutzucker** ist neu als Körperwert:
  - Anzeige in mg/dL oder mmol/L (umstellbar in den Einstellungen).
  - Messzeitpunkt nur zur Dokumentation, ohne Bewertung.
- **In den Bereichen:**
  - Ernährung: Karte „Aus Apple Health“ mit Kalorien und Makros. Sie ist getrennt von den eigenen Einträgen, damit nichts doppelt zählt. Dazu der Wochenschnitt und „YAZIO öffnen“.
  - Training: Workouts aus Apple Health und „Lyfta öffnen“.
  - Gesundheit: Herkunft je Wert, „Apple Health öffnen“, „StepsApp öffnen“.
  - Bericht und CSV enthalten die neuen Daten.
- **Datenbank Version 2:** Nur angehängt, also ohne Datenverlust. Neu sind ein Index für die Duplikat-Erkennung und
  getrennte Tabellen für Tageswerte und Workouts aus Apple Health. Backups enthalten sie automatisch.
- **Vorbereitung für eine spätere iPhone-App:** Alles rund um Apple Health liegt gebündelt in `src/lib/health/`
  und `src/features/connect/`. Eine native App (z. B. Capacitor mit HealthKit) kann den Kurzbefehl-Weg ersetzen.
  - Datenmodell und Duplikat-Erkennung bleiben dabei gleich.
  - Dafür bräuchte man einen Mac mit Xcode, eine kostenpflichtige Mitgliedschaft im Apple-Entwicklerprogramm und die
    Prüfung durch Apple.

### Was getestet wurde

- Typprüfung fehlerfrei, Produktions-Build erfolgreich.
- **112 Unit-Tests in 12 Dateien, alle grün** (58 neu). Neu geprüft wird:
  - Kurzbefehl-Links: Wert, Datum und Kodierung, z. B. `84,2` auf deutschem und `84.2` auf englischem iPhone.
  - Blutdruck und Blutzucker als ganze Zahlen.
  - Datum und Uhrzeit in allen Formaten, die Kurzbefehle ausgeben: relative Angaben, ISO mit Zeitzone in Winter- und
    Sommerzeit, deutsche und englische Monatsnamen, AM/PM. Ungültige Daten werden abgelehnt.
  - Kurzbefehl-Text: Blöcke und Zeilen, deutsche und englische Namen, Einheiten, mehrdeutige Tausenderpunkte.
  - Verständliche Hinweise statt stiller Fehler.
  - Health-Export:
    - ein realistischer Export
    - Blutdruck und Lebensmittel nicht doppelt gezählt
    - Schritte von iPhone und Uhr nicht addiert
    - Zeitraum und Einheiten
    - gleiches Ergebnis bei jeder Teilung der Datei
    - Umlaute an der Grenze zweier Stücke
  - ZIP:
    - Standard-ZIP, Data Descriptors und ZIP64
    - zwei echte Dateien des Programms Info-ZIP
    - beschädigte und falsche Dateien
  - Abgleich:
    - zweiter Import ergibt nichts Neues
    - gesendete Werte kommen nicht doppelt zurück
    - Schritte werden aktualisiert, von Hand erfasste bleiben
    - Rückgängig stellt den alten Stand her
  - Migration einer Datenbank aus Version 1 auf Version 2 mit Körperwerten; Backup mit den neuen Tabellen.
- **16 Playwright-Tests, alle grün** (7 neu, Chromium, 390 × 844, de-DE):
  - Auf einem iPhone (simulierter Browser):
    - App-Links haben die richtigen Ziele.
    - Gewicht senden erzeugt genau den erwarteten Kurzbefehl-Link.
    - „Noch nicht“ und „Ja, ist eingetragen“ funktionieren, offene Werte stehen in der Liste.
    - Blutdruck und Blutzucker werden gesendet, Blutzucker als mg/dL, auch bei Anzeige in mmol/L.
  - Blutzucker mit Messzeitpunkt: Doppeltipp erzeugt einen Eintrag, die Umstellung auf mmol/L und die Grenzen stimmen.
  - Kurzbefehl-Text über die echte Zwischenablage:
    - Die Vorschau erscheint, die Übernahme klappt.
    - Ernährungskarte, Wochenschnitt und Schritte sind sichtbar.
    - Der zweite Import zeigt „Nichts Neues“.
  - Export.zip:
    - Workouts erscheinen unter Training, Blutdruck und Blutzucker unter Gesundheit, alles auch im Bericht.
    - Löschen mit „Rückgängig“ funktioniert.
    - Eine falsche Datei gibt eine verständliche Meldung.
  - Ohne iPhone gibt es keinen Senden-Link.
  - Die neue Seite ist in der Prüfung aller Routen enthalten: kein seitliches Scrollen, keine Konsolenfehler.
- **Sichtprüfung:** Ich habe Screenshots der neuen Seiten und Fenster bei 390 × 844 angesehen.

**Durch die Tests gefundene und behobene Fehler:**
- Workouts ohne Angabe „duration“ im Export gingen verloren. Eine fehlende Angabe wurde als 0 Minuten gelesen.
- Der Wochenschnitt der Ernährung zählte fehlende Makros als 0 und senkte so den Schnitt.
- Hinweise lagen über geöffneten Fenstern und verdeckten deren Text. Sie erscheinen jetzt oben, solange ein Fenster offen ist.
- Abschnittsnamen aus mehreren Wörtern wie „#Body Mass“ wurden nicht erkannt.
- Die Ende-Kennung einer ZIP-Datei wird jetzt auch dann richtig gefunden, wenn ein Kommentar sie enthält.
- „1 Tage“ und ähnliche Wortformen korrigiert.
- Lange Wertelisten zeigen jetzt erst 100 Einträge, dann „Weitere anzeigen“. So bleibt die Seite nach einem großen Import schnell.

### Was nicht geprüft werden konnte

- **Echtes iPhone mit Kurzbefehlen:** Die Anleitung für die Kurzbefehle folgt den Aktionen der Kurzbefehle-App. Ich konnte
  sie aber nicht auf einem Gerät nachbauen. Geprüft ist, dass HormoneX genau die beschriebenen Links erzeugt und den
  Text in allen üblichen Formaten liest. Bitte einmal je Kurzbefehl ausprobieren.
- **App-Store-Links:** Die IDs stammen aus der Recherche. Der App Store war aus der Testumgebung nicht erreichbar. Bitte
  auf dem iPhone einmal „Öffnen“ tippen.
- **Gesperrte Seiten:** Die Hilfeseiten von YAZIO und Apple sowie die Lyfta-API-Seite waren aus der Testumgebung gesperrt.
  Die Angaben dazu stammen aus Suchergebnissen.

### Quellen

- Apple: [Kurzbefehl über eine URL ausführen](https://support.apple.com/guide/shortcuts/apd624386f42/ios)
- Apple: [HealthKit (nur für Apps)](https://developer.apple.com/documentation/healthkit)
- YAZIO: [YAZIO und Apple Health](https://help.yazio.com/hc/en-us/articles/360018833998-YAZIO-and-Apple-Health)
- YAZIO: [Wunsch nach einer öffentlichen API](https://yazioen.featureupvote.com/suggestions/28294/expose-public-api)
- Lyfta: [API mit persönlichem Schlüssel](https://my.lyfta.app/community/api)
- Matthew Cassinelli: [Aktion „Find Health Samples“](https://matthewcassinelli.com/actions/find-health-samples/)
- Capgo: [Capacitor-Plugin für Health](https://capgo.app/docs/plugins/health/getting-started/)
- Capawesome: [Capacitor-Plugin für Health](https://capawesome.io/docs/sdks/capacitor/health/)
- Apple: [Apple Developer Program](https://developer.apple.com/programs/)

---

## Version 1.0.0


### Kurzfassung

HormoneX ist als installierbare, vollständig offline lauffähige Web-App gebaut: React 19, TypeScript (strict), Vite und
Dexie/IndexedDB mit versioniertem Schema. Alle sechs Phasen aus dem Bau-Prompt sind umgesetzt.

Getestet:
- Typprüfung fehlerfrei
- 54 Unit-Tests grün, alle Pflicht-Testfälle eingeschlossen
- 9 Playwright-Tests grün
- Produktions-Build erfolgreich

Die BodybuildingTracker-Analyse diente nur als Funktionsvorlage. Texte, Grafiken und Code sind eigenständig.

### Was gebaut wurde

**Grundlage (Phase 1)**
- Design-Tokens nach Vorgabe: Schwarz, Silber und Electric Blue; Archivo lokal gebündelt; Messwerte breiter mit tabellarischen Ziffern.
- App-Icon, maskierbares Icon, Apple-Touch-Icon, Header-Marke und Splash, abgeleitet aus dem Logo (`scripts/make-icons.py`).
- Navigation:
  - Mobil: Tabbar mit 5 Tabs, Plus-Button und Menü.
  - Ab 1024 px: Seitenleiste.
  - Lazy Loading für alle großen Bereiche.
- Datenbank:
  - Dexie mit Schema-Historie, nur anhängend.
  - Dauerhafter Speicher wird angefordert.
  - Einstellungen kommen über einen Kontext, der erst nach dem Laden rendert. So startet kein Formular mit falschen Standard-Einheiten.
- Backup:
  - JSON mit Formatversion und Migration.
  - Optional mit Passwort verschlüsselt (AES-256-GCM).
  - Fotos und Anhänge wahlweise enthalten.
- Import: Vorschau, dann Zusammenführen (überschreibt nie) oder Ersetzen (doppelte Bestätigung).
- Erster Start: Altersbestätigung 18+ und „kein Arzt“ sind Pflicht.
- Die Seite „Sofort Hilfe holen“ ist immer erreichbar, auch vor dem Onboarding. Sie enthält alle Symptome aus dem Prompt sowie Direktwahl für 112, die TelefonSeelsorge (0800 111 0 111, 0800 111 0 222, 116 123) und 116 117.

**Protokoll, Heute, Injektionsstellen (Phase 2)**
- Einträge mit Versionen „gilt ab Datum“. Die Änderungshistorie bleibt erhalten.
- Frequenzen: täglich, alle N Tage, bestimmte Wochentage, X-mal pro Woche.
- Phasen, Stacks als Vorlagen, Einzeldosen, Wochensummen. Unterschiedliche Einheiten werden nie addiert.
- Einnahmen sind offen, genommen oder ausgelassen. Vergangene offene heißen „unbestätigt“ und zählen nirgends als genommen: nicht auf Heute, nicht in Zeitachse, Kalender, Bericht oder CSV.
- Eine Dosis zu ändern (Menge, Uhrzeit, Tageszeit, Stelle) betrifft nur diese eine Einnahme.
- Heute zeigt:
  - Plan nach Tageszeit mit Abhaken und „Rückgängig“
  - Nachtrag für unbestätigte Einnahmen und Vorschau auf morgen
  - Training, Ernährung, Gewicht, Check-in, nächster Bluttest und eine Mini-Zeitachse
- Körperkarte vorne und hinten mit 20 Stellen. Sie dokumentiert nur („zuletzt vor X Tagen“) und gibt keine Empfehlung.
- Rechenmodell je Eintrag (Halbwertszeit mit Quelle). Es ist klar als „Modellierte Restmenge, kein Blutspiegel“ gekennzeichnet und von Laborwerten getrennt, optisch wie im Datenmodell.

**Labor, Körper, Befinden, Fotos (Phase 3)**
- Labor:
  - Befunde mit Werten wie gedruckt (auch „<20“) und Referenz wie gedruckt. Der Katalog enthält bewusst keine Referenzbereiche.
  - Hinweis „außerhalb des Laborbereichs, ärztlich besprechen“ nur anhand des Bereichs auf dem Befund.
  - Verlauf je Marker mit sicherer Einheitenumrechnung und sichtbarem Faktor. Nicht umrechenbare Werte werden ausgewiesen.
  - Bluttest-Planung mit gemerkten Preisen, „Was lief am Testtag“ und Anhänge (PDF oder Foto).
- Körperwerte:
  - Gewicht, Körperfett mit Messmethode, 8 Umfänge, Blutdruck, Ruhepuls, Schlaf, Schritte
  - 7-Tage-Mittel und FFMI
- Befinden: Skalen 1–5 mit festen Wortbeschreibungen; optional Nebenwirkungen und Erektion. „Nicht erfasst“ ist nie 0.
- Fotos:
  - Kamera mit Hilfslinien und halbtransparentem letzten Foto, Selbstauslöser
  - Vergleich mit Überblend-Regler, optional unscharfe Vorschauen

**Training (Phase 4)**
- 114 Übungen plus eigene Übungen. Pläne mit Push/Pull/Beine-Vorlage.
- Laufendes Training:
  - Arbeits-, Aufwärm- und Dropsätze, Gewicht, Wiederholungen, RIR
  - Abhaken übernimmt die letzten Werte und startet den Pausentimer
  - Übersteht Neuladen
- Rekorde mit e1RM, Volumen und Sätze pro Muskel, Cardio.

**Ernährung (Phase 5)**
- Eigene Lebensmittel und Rezepte.
- Online-Suche und Barcode über Open Food Facts. Gesendet wird nur der Suchbegriff oder Barcode, und das steht in der App.
- Suchtreffer laufen vor dem Speichern durch einen Prüfschritt mit Makro-Plausibilität.
- Mahlzeiten, Wasser, „gestern kopieren“, Trainings- und Ruhetag.
- Ziele mit sichtbarer Formel (Mifflin-St Jeor × PAL) und Hinweis, wenn ein Ziel unter dem Grundumsatz liegt.

**Zeitachse, Berichte, Rechner, Feinschliff (Phase 6)**
- Zeitachse:
  - Spuren für Phasen, Einnahmen und Dosisänderungen, Bluttests, Gewicht, Volumen, Kalorien und Stimmung
  - Zoom von 4 Wochen bis „Alles“
  - Tippen auf einen Tag zeigt alles von diesem Tag
- Kalender:
  - Monats- und Wochenansicht
  - .ics-Export mit Erinnerung und standardmäßig neutralen Texten (ohne Substanznamen)
- Notizen mit Suche und Löschen mit „Rückgängig“.
- Rechner: Laboreinheiten mit sichtbarem Faktor, e1RM, Scheiben, FFMI, Grundumsatz. Bewusst keine Rechner zu Substanzen oder Dosen.
- Daten:
  - Backup und Einspielen
  - CSV-Export für 8 Bereiche
  - CSV- und Excel-Import (.xlsx) für Körper- und Laborwerte mit Spaltenzuordnung, Vorschau und Prüfung je Zeile; Duplikate werden übersprungen
  - Speicherstatus, alles löschen mit doppelter Bestätigung
- Bericht für Arzt oder Coach:
  - Zeitraum und Abschnitte wählbar, weiß, druckbar beziehungsweise als PDF
  - Unbestätigte Einnahmen sind ausdrücklich gekennzeichnet; Rechenmodelle sind nicht enthalten
- Einstellungen:
  - Bereiche, Einheiten, Tageszeiten, Profil, Check-in-Extras, Laborhinweis, Pause, Stange, Scheiben
  - PIN-Sperre mit dem Hinweis „Sichtschutz, keine Verschlüsselung“
- Barrierefreiheit:
  - Alle Bedienelemente benannt, Touch-Ziele ab 44 px, Status immer als Symbol plus Wort
  - Sprunglink zum Inhalt, Fokusfalle in Dialogen, `prefers-reduced-motion`

### Was getestet wurde

**Unit-Tests (Vitest, 54 Tests in 6 Dateien, alle grün)**
- Alle Pflicht-Testfälle:
  - Testosteron 20 nmol/L = 576,8 ng/dL
  - Östradiol 100 pg/mL = 367,1 pmol/L
  - Vitamin D 75 nmol/L = 30,05 ng/mL
  - Cholesterin 5,0 mmol/L = 193 mg/dL
  - e1RM 100 kg × 5 = 116,7 kg
  - Grundumsatz = 1.830 kcal
  - FFMI = 22,3
  - 100 kg = 25 + 15 je Seite
  - Modell: nach 10 Tagen = 25
  - 00:30 Uhr landet am neuen Tag
  - „alle 3 Tage“ stimmt über beide Zeitumstellungen
- Zahlen mit Komma und Punkt, Laborwerte mit „<“ und „>“, Einheiten-Aliasse, HbA1c nichtlinear.
- Einnahmen:
  - Vergangene sind unbestätigt
  - Versionen gelten ab Datum
  - Keine Duplikate, Einzeldosen
  - Wochensummen je Einheit
- Datenbank:
  - Eindeutiger planKey (Doppeltipp)
  - Einheiten-Einstellung bleibt
  - Neuöffnen behält Daten
  - Migration einer Schema-v1-Datenbank
- Backup:
  - Verschlüsselter Roundtrip mit Fotos
  - Zusammenführen überschreibt nie
  - Altes Format wird gelesen, neuere oder fremde Dateien werden abgelehnt
- Import: Datumsformate, Excel-Seriennummern, Referenz wie gedruckt, Fehler je Zeile.
- Open Food Facts (gemockt): Es werden nur Suchbegriff oder Barcode gesendet; Mapping der Nährwerte.

**End-to-End (Playwright, Chromium, 390 × 844, de-DE, Europe/Berlin, 9 Tests, alle grün)**
1. Erster Start: 18+ und „kein Arzt“ sind Pflicht; die Notfallseite mit Telefonlinks ist vorher erreichbar; der Zustand übersteht Neuladen.
2. Eintrag anlegen:
   - Doppeltipp auf Speichern erzeugt genau einen Eintrag
   - Drei vergangene Tage erscheinen als „unbestätigt“
   - Bestätigen, „Rückgängig“ und erneutes Bestätigen übersteht Neuladen
3. Gewicht „84,2“ mit Komma bleibt nach Neuladen. Ein Laborbefund mit Testosteron 20 nmol/L zeigt umgerechnet 576,8 ng/dL.
4. Training: Ein erledigter Satz übersteht Neuladen, der Pausentimer läuft.
5. Ernährung: eigenes Lebensmittel, 200 g, ergibt 126 kcal in der Mahlzeit.
6. Alle 31 Routen mit realistischen Daten: kein seitliches Scrollen bei 390 px, keine Konsolenfehler, nirgends „TRT+“.
7. Unbestätigte Einnahmen erscheinen nie als genommen: geprüft auf Heute, im Bericht und in der CSV.
8. Verschlüsseltes Backup:
   - Die Datei enthält keinen Klartext
   - Danach alles löschen und neu einrichten
   - Falsches Passwort wird abgelehnt
   - Import stellt die Daten wieder her, Fotos eingeschlossen
9. Offline: Nach dem ersten Besuch startet die App mit Service Worker ohne Netz, und die Daten sind da.

**Sichtprüfung:** Screenshots aller Seiten bei 390 × 844 und der Desktop-Seitenleiste bei 1280 px habe ich angesehen. Gefundene Fehler sind behoben:
- Überlappende Achsenbeschriftung
- Abgeschnittene Spurnamen
- Unsichtbare Gewichtsbeschriftung in der Zeitachse
- Zu lange Tabellen im Bericht
- Zu kleine Touch-Ziele
- Ein Sprunglink, der mit dem Hash-Router kollidierte

### Was nicht enthalten ist oder nicht geprüft werden konnte

- **Push-Erinnerungen:** Nicht eingebaut, weil sie ohne Server auf dem iPhone nicht zuverlässig ankommen. Stattdessen gibt es den .ics-Export mit Alarm; der Kalender des Geräts erinnert dann zuverlässig.
- **Konto, Synchronisation, Coach-Link, Kalender-Feed:** Wie im Prompt nur auf späteren Wunsch.
- **Open Food Facts:** Die API ist nach dem bekannten Schema angebunden (Produkt per Barcode, Suche). Aus der Testumgebung war der Dienst gesperrt; die Anbindung ist deshalb nur mit gemockten Antworten getestet, nicht gegen den Live-Dienst und nicht gegen die aktuelle Dokumentation. Bitte nach dem Hosting einmal Suche und Barcode ausprobieren.
- **Barcode-Kamera und Foto-Kamera:** Gebaut, aber nicht automatisiert getestet, weil die Testumgebung keine Kamera hat.
- **Echtes iPhone:** Nicht getestet. Geprüft wurde in Chromium mit iPhone-Maßen. Safe Areas, 100dvh, 16-px-Eingaben und das Freihalten der Tastatur sind umgesetzt, sollten aber einmal auf dem Gerät angesehen werden. Dauerhafter Speicher wird auf dem iPhone in der Regel erst nach „Zum Home-Bildschirm“ gewährt.
- **Excel:** Unterstützt wird .xlsx. Das alte Format .xls wird mit verständlicher Meldung abgelehnt.
- **Bundle:** Der Hauptteil ist 174 kB groß (gzip), der Barcode-Leser lädt erst beim Scannen (125 kB gzip). Vite meldet die Größe als Hinweis; für eine offline gecachte PWA ist das unkritisch.
- **npm audit:** 4 Funde mittlerer Schwere in Build-Werkzeugen (workbox-build → minimatch). Sie betreffen nur den Build, nicht die ausgelieferte App.
