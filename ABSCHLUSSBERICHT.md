# HormoneX – Abschlussbericht

Stand: 10.12.2026 · Version 1.0.0

## Kurzfassung

HormoneX ist als installierbare, vollständig offline lauffähige Web-App gebaut: React 19, TypeScript (strict), Vite und
Dexie/IndexedDB mit versioniertem Schema. Alle sechs Phasen aus dem Bau-Prompt sind umgesetzt.

Getestet:
- Typprüfung fehlerfrei
- 54 Unit-Tests grün, alle Pflicht-Testfälle eingeschlossen
- 9 Playwright-Tests grün
- Produktions-Build erfolgreich

Die BodybuildingTracker-Analyse diente nur als Funktionsvorlage. Texte, Grafiken und Code sind eigenständig.

## Was gebaut wurde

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

## Was getestet wurde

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

## Was nicht enthalten ist oder nicht geprüft werden konnte

- **Push-Erinnerungen:** Nicht eingebaut, weil sie ohne Server auf dem iPhone nicht zuverlässig ankommen. Stattdessen gibt es den .ics-Export mit Alarm; der Kalender des Geräts erinnert dann zuverlässig.
- **Konto, Synchronisation, Coach-Link, Kalender-Feed:** Wie im Prompt nur auf späteren Wunsch.
- **Open Food Facts:** Die API ist nach dem bekannten Schema angebunden (Produkt per Barcode, Suche). Aus der Testumgebung war der Dienst gesperrt; die Anbindung ist deshalb nur mit gemockten Antworten getestet, nicht gegen den Live-Dienst und nicht gegen die aktuelle Dokumentation. Bitte nach dem Hosting einmal Suche und Barcode ausprobieren.
- **Barcode-Kamera und Foto-Kamera:** Gebaut, aber nicht automatisiert getestet, weil die Testumgebung keine Kamera hat.
- **Echtes iPhone:** Nicht getestet. Geprüft wurde in Chromium mit iPhone-Maßen. Safe Areas, 100dvh, 16-px-Eingaben und das Freihalten der Tastatur sind umgesetzt, sollten aber einmal auf dem Gerät angesehen werden. Dauerhafter Speicher wird auf dem iPhone in der Regel erst nach „Zum Home-Bildschirm“ gewährt.
- **Excel:** Unterstützt wird .xlsx. Das alte Format .xls wird mit verständlicher Meldung abgelehnt.
- **Bundle:** Der Hauptteil ist 174 kB groß (gzip), der Barcode-Leser lädt erst beim Scannen (125 kB gzip). Vite meldet die Größe als Hinweis; für eine offline gecachte PWA ist das unkritisch.
- **npm audit:** 4 Funde mittlerer Schwere in Build-Werkzeugen (workbox-build → minimatch). Sie betreffen nur den Build, nicht die ausgelieferte App.
