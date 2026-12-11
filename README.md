# HormoneX

Persönliches Logbuch für Protokoll, Labor, Körper, Training und Ernährung.
Installierbare Web-App (PWA), komplett offline, alle Daten bleiben auf dem Gerät.

**HormoneX ist ein Logbuch, kein Arzt.** Die App gibt keine Empfehlungen zu Substanzen, Dosen,
Kombinationen oder Zyklen und stellt keine Diagnosen.

## Starten

Voraussetzung: Node.js 20 oder neuer.

```bash
npm ci            # Abhängigkeiten installieren
npm run dev       # Entwicklungsserver (http://localhost:5173)
npm run build     # Typprüfung + Produktions-Build nach dist/
npm run preview   # Build lokal ansehen (http://localhost:4173)
```

## Tests

```bash
npm test          # Vitest: Rechenlogik, Datum/Zeitumstellung, Einheiten, Datenbank, Migrationen, Backup, Import, Apple Health, Gerätewechsel
npm run e2e       # Playwright: Hauptabläufe bei 390 × 844, Gesten, Gerätewechsel iPhone ↔ iPad (vorher npm run build)
```

## Veröffentlichen und aufs iPhone bringen

Bei jedem Push prüft der Workflow `.github/workflows/pages.yml` alles (Typprüfung, Unit-Tests, Build,
End-to-End-Tests). Nur bei einem Push auf `main` veröffentlicht er die App danach auf GitHub Pages:
**https://frameforcelabs.github.io/HormoneX/**

Gespeicherte Stände: Branch `v1` (Version 1.0.0), Branch `v2` (Version 2.0.0), Branch `v3` (Version 3.0.0), Branch `v4` (Version 4.0.0, neues Design), Branch `v5` (Version 5.0.0, Muskelfigur aus Bildern) und Branch `v6` (Version 6.0.0, aufgeräumtes Design in Weiß mit Gesten).

Einmalig nötig: unter *Settings → Pages* als Quelle „GitHub Actions“ wählen.

Der Ordner `dist/` ist eine statische Website. Er funktioniert auf jedem HTTPS-Hosting, auch in einem Unterordner
(z. B. GitHub Pages, Netlify, Cloudflare Pages). Danach:

1. Die Adresse in **Safari** öffnen.
2. Teilen → **Zum Home-Bildschirm**.
3. HormoneX vom Home-Bildschirm starten. Ab jetzt läuft die App auch ohne Netz.

Updates erscheinen in der App als Hinweis „Neue Version verfügbar“. Daten bleiben dabei erhalten.

## Apple Health, YAZIO, Lyfta und StepsApp (ab Version 2)

Eine Website darf Apple Health weder lesen noch beschreiben, auch nicht nach einer Anmeldung mit der Apple-ID.
YAZIO bietet keine öffentliche Schnittstelle. HormoneX nutzt deshalb Apple Health als Drehscheibe. YAZIO, Lyfta
und StepsApp tragen ihre Daten dort ein, und Kurzbefehle auf dem iPhone verbinden Apple Health mit HormoneX.

- **Apps öffnen:** Unter *Menü → Apple Health & Apps* stehen „Öffnen“-Links für alle Apps. Weitere Links gibt
  es in Ernährung (YAZIO), Training (Lyfta) und Gesundheit (Apple Health, StepsApp). Apple Health öffnet direkt,
  die anderen Apps über ihre Seite im App Store.
- **Werte holen:** Der Kurzbefehl „HX Health holen“ legt Kalorien, Makros und Schritte der letzten 7 Tage in die
  Zwischenablage. Mit „Aus Zwischenablage einfügen“ übernimmt HormoneX sie. Alles auf einmal liefert die
  Export-Datei aus Apple Health: auch Workouts, Gewicht, Blutdruck, Blutzucker und Ruhepuls.
- **Werte eintragen:** Gewicht, Blutdruck und Blutzucker gehen über die Kurzbefehle „HX Gewicht“, „HX Blutdruck“
  und „HX Blutzucker“ nach Apple Health. Als „in Apple Health“ gilt ein Wert erst, wenn du es bestätigst.
- Schon vorhandene Werte werden erkannt und nicht doppelt gespeichert. Jede Übernahme lässt sich rückgängig machen.

Die Kurzbefehle legst du einmal selbst an. Die Anleitung Schritt für Schritt steht in der App.
Der Code dafür liegt gebündelt in `src/lib/health/` und `src/features/connect/`. Eine spätere iPhone-App
(z. B. Capacitor mit HealthKit) kann diesen Teil ersetzen. Datenmodell und Duplikat-Erkennung bleiben dabei gleich.

## iPhone und iPad: Knopf „Anderes Gerät“ (ab Version 3)

HormoneX hat kein Konto und keinen Server. Damit iPhone und iPad trotzdem denselben Stand haben, bringt eine
verschlüsselte Datei in iCloud Drive die Einträge von einem Gerät zum anderen.

- **Der Knopf** sitzt oben rechts direkt neben dem Menü (Symbol mit zwei Geräten). Ein Punkt daran bedeutet: Seit der
  letzten Sicherung gibt es neue Einträge oder Änderungen, die das andere Gerät noch nicht hat. Den Punkt gibt es erst,
  wenn du einmal gesichert oder geladen hast. Dieselben zwei Knöpfe stehen auch unter *Menü → Daten*.
- **Sichern:** „Für anderes Gerät sichern“ verschlüsselt alles in die Datei `HormoneX-Geraetewechsel.json`. Im
  Teilen-Fenster „In Dateien sichern“ und iCloud Drive wählen. Liegt dort schon eine ältere Datei, fragt iOS, ob sie
  ersetzt werden soll: „Ersetzen“. Fotos und Anhänge lassen sich ausschalten, dann wird die Datei kleiner.
- **Laden:** Auf dem anderen Gerät „Von anderem Gerät laden“ und die Datei wählen. HormoneX zeigt vorher, was neu
  ist, was sich unterscheidet und was nur auf diesem Gerät liegt. Dann wählst du:
  - „Neue Einträge ergänzen“: Nur fehlende Einträge kommen dazu. Hier wird nichts geändert oder gelöscht.
  - „Genau diesen Stand übernehmen“: Das Gerät bekommt genau den Stand der Datei, mit Änderungen, Löschungen und
    Einstellungen. HormoneX fragt vorher nach; gibt es Einträge, die nur hier liegen, ein zweites Mal. PIN und Sperre
    dieses Geräts bleiben.
  - Beides lässt sich direkt danach rückgängig machen.
  - Auf einem frisch eingerichteten Gerät schlägt HormoneX „Genau diesen Stand übernehmen“ vor. Dann kommen auch
    Einheiten, Ziele und Profil mit.
- **Passwort mit Face ID:** Beim ersten Sichern schlägt Safari ein starkes Passwort vor und speichert es im
  iCloud-Schlüsselbund. Danach erscheint es über der Tastatur, und du bestätigst mit Face ID bzw. Touch ID. Dafür muss
  der iCloud-Schlüsselbund auf beiden Geräten eingeschaltet sein.

Grenzen: Es gibt keinen automatischen Abgleich, du tippst auf beiden Geräten. Hast du auf beiden Geräten neue Einträge
gemacht, nimm „Neue Einträge ergänzen“; Änderungen und Löschungen kommen dann nicht mit. HormoneX speichert nicht, wann
ein einzelner Eintrag geändert wurde, und kann deshalb bei zwei geänderten Fassungen nicht entscheiden, welche neuer ist.

## Bedienung (ab Version 6)

Jede Hauptseite zeigt oben einen großen Titel, darunter eine Hauptkarte und einzeilige Zeilen. Details öffnen sich beim
Antippen. Dazu gibt es Gesten; jede hat auch einen Knopf:

- Einnahme auf „Heute“ nach rechts wischen: genommen. Nach links: ausgelassen. Beides mit „Rückgängig“.
- Ein Blatt nach unten ziehen: es schließt.
- Am Seitenanfang nach unten ziehen: HormoneX sucht nach einer neuen Version.
- Seitlich wischen: in Ernährung den Tag wechseln, in Gesundheit den Bereich, im Kalender den Monat, im Protokoll die Woche.

Die Einstellungen sind eine Liste wie auf dem iPhone; jeder Punkt hat eine eigene Seite. Die App dreht sich auch ins
Querformat.

## Design

Dunkles Design „Noir“ mit Glas, sanftem Leuchten und Federbewegungen, angelehnt an native iOS-Apps. Seit Version 6 ist der
Akzent Weiß („Graphit“); bis Version 5 war er Neon-Cyan. Alle Akzentfarben kommen aus `src/styles/tokens.css`. Farben,
Schrift, Abstände, Bewegung, Gesten, Kontrastwerte und die bewussten Abweichungen von der Vorlage stehen in
[`DESIGN.md`](DESIGN.md).

## Datenschutz

- Kein Konto, kein Tracking, keine Werbung, kein Server.
- Daten liegen in IndexedDB im Browser; die App fordert dauerhaften Speicher an.
- Daten verlassen das Gerät nur über Export (Backup, Datei für das andere Gerät, CSV, Bericht, Kalenderdatei).
- Einzige Netzwerkanfrage: die freiwillige Lebensmittelsuche bei Open Food Facts. Gesendet wird nur
  der Suchbegriff oder der Barcode, ohne Cookies und ohne Referrer.
- Apple Health: Kurzbefehl-Links übergeben Werte an die Kurzbefehle-App auf demselben Gerät, nicht an einen Server.
  Die Export-Datei aus Apple Health wird nur lokal im Browser gelesen.
- Backups lassen sich mit Passwort verschlüsseln (AES-256-GCM, PBKDF2-SHA-256 mit 310.000 Runden).
- Die Datei für das andere Gerät ist immer so verschlüsselt. Das Passwort speichert nur der Schlüsselbund des Geräts.
  HormoneX behält nur einen Prüfwert, um Tippfehler zu erkennen; er kommt in keine Sicherung.
- Die PIN-Sperre ist nur ein Sichtschutz. Sie verschlüsselt keine Daten.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/lib/` | reine, getestete Logik: Datum, Zahlen, Laboreinheiten, Rechner, Einnahmeplan, Backup mit Vergleich für den Gerätewechsel, Änderungsmerker, Gerätename, Import, CSV, ICS |
| `src/lib/health/` | Apple-Health-Brücke: App-Links, Kurzbefehl-Links, Leser für Kurzbefehl-Text und Health-Export (ZIP/XML), Abgleich |
| `src/db/` | Dexie-Datenbank mit versioniertem Schema, Typen, Aktionen mit Rückgängig |
| `src/features/` | Seiten: Heute, Protokoll, Gesundheit (Körper, Befinden, Labor, Fotos), Training, Ernährung, Zeitachse, Kalender, Notizen, Rechner, Apple Health & Apps, Daten mit „Anderes Gerät“, Bericht, Einstellungen, Hilfe |
| `src/ui/` | Bausteine: Felder, Sheets, Toasts, SVG-Charts, Icons, Ring, Verlauf, Spritze, Figur (`viz.tsx`, `anatomy/`), Gesten (`gestures.tsx`) |
| `public/anatomy/` | die acht Bilder der Muskelfigur für die Injektionsstellen (vom Auftraggeber selbst erstellt, unverändert als verlustfreies WebP) |
| `src/styles/` | Design-Tokens (`tokens.css`), Bausteine (`app.css`), Screens (`screens.css`), aufgeräumtes Layout ab Version 6 (`calm.css`) – erklärt in [`DESIGN.md`](DESIGN.md) |
| `e2e/` | Playwright-Tests und Testdaten |
| `scripts/` | Erzeugung der App-Icons aus dem Logo |

Neue Datenbank-Versionen werden in `src/db/db.ts` nur angehängt (Version 2 ergänzt die Apple-Health-Tabellen), nie geändert;
`src/db/db.test.ts` prüft, dass alte Datenbanken und alte Backups ohne Verlust übernommen werden.
