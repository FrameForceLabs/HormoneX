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
npm test          # Vitest: Rechenlogik, Datum/Zeitumstellung, Einheiten, Datenbank, Migrationen, Backup, Import, Apple Health
npm run e2e       # Playwright: Hauptabläufe bei 390 × 844 (vorher npm run build)
```

## Veröffentlichen und aufs iPhone bringen

Bei jedem Push prüft der Workflow `.github/workflows/pages.yml` alles (Typprüfung, Unit-Tests, Build,
End-to-End-Tests). Nur bei einem Push auf `main` veröffentlicht er die App danach auf GitHub Pages:
**https://frameforcelabs.github.io/HormoneX/**

Gespeicherte Stände: Branch `v1` (Version 1.0.0) und Branch `v2` (Version 2.0.0).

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

## Datenschutz

- Kein Konto, kein Tracking, keine Werbung, kein Server.
- Daten liegen in IndexedDB im Browser; die App fordert dauerhaften Speicher an.
- Daten verlassen das Gerät nur über Export (Backup, CSV, Bericht, Kalenderdatei).
- Einzige Netzwerkanfrage: die freiwillige Lebensmittelsuche bei Open Food Facts. Gesendet wird nur
  der Suchbegriff oder der Barcode, ohne Cookies und ohne Referrer.
- Apple Health: Kurzbefehl-Links übergeben Werte an die Kurzbefehle-App auf demselben Gerät, nicht an einen Server.
  Die Export-Datei aus Apple Health wird nur lokal im Browser gelesen.
- Backups lassen sich mit Passwort verschlüsseln (AES-256-GCM, PBKDF2-SHA-256 mit 310.000 Runden).
- Die PIN-Sperre ist nur ein Sichtschutz. Sie verschlüsselt keine Daten.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/lib/` | reine, getestete Logik: Datum, Zahlen, Laboreinheiten, Rechner, Einnahmeplan, Backup, Import, CSV, ICS |
| `src/lib/health/` | Apple-Health-Brücke: App-Links, Kurzbefehl-Links, Leser für Kurzbefehl-Text und Health-Export (ZIP/XML), Abgleich |
| `src/db/` | Dexie-Datenbank mit versioniertem Schema, Typen, Aktionen mit Rückgängig |
| `src/features/` | Seiten: Heute, Protokoll, Gesundheit (Körper, Befinden, Labor, Fotos), Training, Ernährung, Zeitachse, Kalender, Notizen, Rechner, Apple Health & Apps, Daten, Bericht, Einstellungen, Hilfe |
| `src/ui/` | Bausteine: Felder, Sheets, Toasts, SVG-Charts, Icons |
| `e2e/` | Playwright-Tests und Testdaten |
| `scripts/` | Erzeugung der App-Icons aus dem Logo |

Neue Datenbank-Versionen werden in `src/db/db.ts` nur angehängt (Version 2 ergänzt die Apple-Health-Tabellen), nie geändert;
`src/db/db.test.ts` prüft, dass alte Datenbanken und alte Backups ohne Verlust übernommen werden.
