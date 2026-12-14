# Kontofluss

Dein automatischer Ausgaben-Tracker: Zahlungen aus Apple Pay (Revolut), der LIGA Bank (FinTS) und PayPal
landen automatisch in einer App, werden sortiert und übersichtlich dargestellt.

> **Stand: Phase 1 von 6** – Design-System und komplettes Frontend mit realistischen Beispieldaten.
> Es gibt noch kein Backend, keine Bankverbindung und keine echten Daten. Alles, was du siehst, ist erfunden
> und wird bei jedem Start neu erzeugt (ca. 3½ Monate bis heute).

---

## Inhalt

1. [Schnellstart](#schnellstart)
2. [Phase 1 testen – Checkliste](#phase-1-testen--checkliste)
3. [Auf dem iPhone ansehen](#auf-dem-iphone-ansehen)
4. [Tests](#tests)
5. [Aufbau des Projekts](#aufbau-des-projekts)
6. [Design-System](#design-system)
7. [Wie es weitergeht (Phasen 2–6)](#wie-es-weitergeht-phasen-26)

---

## Schnellstart

Voraussetzung: **Node.js 20 oder neuer** (empfohlen: 22). Prüfen mit `node -v`.

```bash
cd kontofluss/frontend
npm ci            # Abhängigkeiten installieren (einmalig, dauert ca. 1 Minute)
npm run dev       # Entwicklungsserver starten → http://localhost:5174
```

Weitere Befehle:

```bash
npm run build     # Typprüfung + fertiger Build nach dist/
npm run preview   # den fertigen Build ansehen → http://localhost:4174
npm test          # Unit-Tests (Rechenlogik, Formate, Filter, CSV)
npm run e2e       # End-to-End-Tests im iPhone-Format (vorher npm run build)
npm run icons     # App-Icons neu aus scripts/logo.svg erzeugen
```

---

## Phase 1 testen – Checkliste

Am besten im Browser mit iPhone-Größe (Chrome/Safari: Entwicklertools → Gerätesymbol → „iPhone 14“).

**Übersicht (Dashboard)**
- [ ] Beim Start erscheinen kurz **Skeleton-Platzhalter mit Schimmer**, dann gleitet alles herein.
- [ ] Die **virtuelle Karte** zeigt die Ausgaben des Monats und das Restbudget. Die Zahlen **zählen hoch**.
- [ ] Maus über die Karte bewegen (oder mit dem Finger darüber streichen): Sie **neigt sich in 3D**, der **Holo-Glanz** folgt.
- [ ] Darunter: **Vergleich zum Vormonat** (gleicher Zeitraum, z. B. 1.–14.).
- [ ] **Hinweise**: TAN-Erneuerung, „Abo Netflix wird in 3 Tagen abgebucht“, Budget fast erreicht / überschritten.
- [ ] **Donut**: Segmente bauen sich nacheinander auf. Auf ein Segment oder eine Zeile der Legende tippen →
      hebt es hervor und **filtert „Letzte Umsätze“**.
- [ ] Am Handy: oben **nach unten ziehen** → eine Münze dreht sich, der Bank-Abruf startet, ein neuer Umsatz erscheint.

**Umsätze**
- [ ] Liste nach Tagen gruppiert, Tagesüberschriften bleiben beim Scrollen oben kleben.
- [ ] **Suche** (z. B. „aldi sued“ findet auch „ALDI SÜD“) und **Filter** (Bottom-Sheet: Art, Zeitraum, Quelle, Kategorie, Betrag).
- [ ] Eintrag **nach links wischen** → Kategorie ändern. Schalter „Für … merken“ → alle Umsätze bei diesem Händler wechseln mit.
- [ ] Eintrag **nach rechts wischen** → Notiz.
- [ ] Eintrag **antippen** → die Zeile **wächst zur Detailkarte** (Quelle, Buchungstext der Bank, Notiz speichern mit **Häkchen-Animation**).

**Statistik** · **Budgets** · **Abos**
- [ ] Statistik: Monatsverlauf (Säulen + Tabelle), Verlauf im Monat mit Fadenkreuz, Top-Händler, Wochentage, Ø pro Tag.
- [ ] Budgets: **Ringe füllen sich**, Farbe wandert von Mint über Bernstein zu Korallenrot. Antippen → Budget ändern.
- [ ] Abos: Summe pro Monat/Jahr, Zeitleiste der nächsten 30 Tage, Verlauf der Abbuchungen.

**Einstellungen**
- [ ] Konten & Sync-Status, **TAN gültig bis …**, „Freigabe erneuern“ → Ablauf **„Bitte in SecureGo plus freigeben“** (Demo: nach 4,5 s freigegeben).
- [ ] Erscheinungsbild: Automatisch / Dunkel / Hell.
- [ ] Kategorien umbenennen, gelernte Händler-Regeln, CSV-Export, CSV-Datei hineinziehen (Format wird erkannt).
- [ ] **Demo → „Apple-Pay-Zahlung simulieren“**: Die App springt zur Übersicht, die neue Zahlung erscheint oben mit
      **Aufleuchten und Münz-Drop**.
- [ ] „Abmelden“ zeigt den Anmeldebildschirm (Face ID / Passwort – in Phase 1 funktioniert jede Eingabe).
- [ ] Im System „Bewegung reduzieren“ einschalten → Animationen werden stark reduziert.

---

## Auf dem iPhone ansehen

Für einen ersten Blick reicht das lokale Netzwerk:

```bash
npm run dev -- --host
```

Vite zeigt dann eine Adresse wie `http://192.168.1.23:5174`. Diese auf dem iPhone in Safari öffnen
(iPhone und Rechner im selben WLAN).

> „Zum Home-Bildschirm“ als richtige App (PWA, offline) funktioniert erst über **HTTPS**.
> Das richten wir in Phase 6 mit Caddy auf deinem Raspberry Pi oder VPS ein.

---

## Tests

| Befehl | Was geprüft wird |
|---|---|
| `npm test` | 27 Unit-Tests: Euro-Format `1.234,56 €`, Datumsangaben, Zeitumstellung, Summen, Vergleich zum Vormonat, Budgets, Abos, Filter, CSV-Erkennung und -Export, Beispieldaten |
| `npm run e2e` | 7 Abläufe im iPhone-Format (390 × 844): Dashboard, alle Seiten, kein Seiten-Überlauf, Suche + Detail + Notiz, Wischgeste + „merken“, TAN-Ablauf, Live-Zahlung, Hell-Modus + reduzierte Bewegung |

Auf GitHub laufen dieselben Prüfungen automatisch bei jedem Push, der etwas im Ordner `kontofluss/` ändert
(`.github/workflows/kontofluss.yml`).

---

## Aufbau des Projekts

```
kontofluss/
├── README.md               ← diese Anleitung
├── .gitignore              ← schließt u. a. .env, Datenbank und Backups aus (wichtig ab Phase 2)
└── frontend/
    ├── index.html
    ├── vite.config.ts      ← Vite, Tailwind, PWA (Manifest, Offline-Cache)
    ├── scripts/            ← Logo (SVG) + Icon-Erzeugung
    ├── public/icons/       ← App-Icons
    ├── e2e/                ← End-to-End-Tests (Playwright)
    └── src/
        ├── styles/index.css     ← Design-System: Farben (Dunkel/Hell), Glas, Aurora, Skeleton
        ├── lib/                 ← reine Logik ohne React (gut testbar)
        │   ├── types.ts         ← Datenmodell (gilt später auch für das Backend)
        │   ├── format.ts        ← 1.234,56 €, Datumsangaben auf Deutsch
        │   ├── stats.ts         ← Summen, Vergleich, Budgets, Abos, Gruppierung
        │   ├── filter.ts        ← Suche und Filter der Umsätze
        │   ├── csv.ts           ← CSV-Format erkennen, Export
        │   └── categories.ts    ← Kategorien, Symbole, Farben
        ├── data/
        │   ├── mock.ts          ← Beispieldaten (nur Phase 1 / Tests)
        │   └── store.ts         ← App-Zustand; hier hängen wir in Phase 2 das Backend an
        ├── components/          ← Karte, Donut, Ringe, Liste, Bottom-Sheet, Pull-to-Refresh …
        └── pages/               ← Übersicht, Umsätze, Statistik, Budgets, Abos, Einstellungen, Login
```

**Technik:** React 19, Vite, TypeScript, Tailwind CSS 4, Motion (so heißt Framer Motion inzwischen – gleiche
Bibliothek, neuer Name), eigene SVG-Diagramme, `vite-plugin-pwa`. Die Schrift Inter liegt in der App selbst –
es werden **keine** externen Dienste (Google Fonts, Logo-Dienste o. Ä.) aufgerufen.

---

## Design-System

| Rolle | Dunkel (Standard) | Hell |
|---|---|---|
| Hintergrund | `#0A0E17` | `#F3F5F9` |
| Karten | `#121826` | `#FFFFFF` |
| Akzent / positive Werte | Mint `#3DDC97` | Mint `#3DDC97` (Text: `#0A8A58`) |
| Warnung | Bernstein `#F5B544` | Bernstein (Text: `#A86B00`) |
| Budget überschritten | Korallenrot `#FF6B6B` | Korallenrot (Text: `#D63A3A`) |

- **Kategorie-Farben** (Lebensmittel, Essen & Trinken, Abos, Transport, Shopping, Freizeit, Gesundheit, Sonstiges)
  wurden rechnerisch geprüft: Benachbarte Segmente im Donut bleiben auch bei Rot-Grün-Schwäche unterscheidbar,
  und alle haben genug Kontrast zur Karte. Grün, Bernstein und Rot sind bewusst **nicht** dabei – diese Farben
  bedeuten in der App immer „positiv“, „Achtung“ und „überschritten“.
- **Beträge** nutzen `tabular-nums`, damit beim Hochzählen nichts springt. Ausgaben mit echtem Minus (−), Einnahmen in Mint mit +.
- **Animationen**: Federn statt linear, meist 200–400 ms. Mit „Bewegung reduzieren“ fallen Neigen, Hochzählen,
  Aurora und Schimmer weg.
- **Händler-Symbole**: Initialen mit fester Farbe je Händler. Eigene Logos können später als Datei hinterlegt
  werden (`logoUrl` in `MerchantAvatar`) – sie werden absichtlich nicht aus dem Internet geladen.

---

## Wie es weitergeht (Phasen 2–6)

| Phase | Inhalt | Was du dafür vorbereiten kannst |
|---|---|---|
| **2** | FastAPI-Backend, SQLite, Login (Passwort + Passkey/Face ID), Händler-Bereinigung, Kategorien-Logik, Frontend anschließen | – |
| **3** | `POST /api/transaktion` + Schritt-für-Schritt-Anleitung für den iOS-Kurzbefehl (Auslöser „Transaktion“) | iPhone mit Wallet + Revolut-Karte |
| **4** | LIGA Bank per FinTS (`python-fints`), TAN-Freigabe mit VR SecureGo plus, nächtlicher Abruf, Duplikate und Umbuchungen, 180-Tage-Erinnerung | **Früh beantragen:** die kostenlose FinTS-Produktregistrierung der Deutschen Kreditwirtschaft – das kann einige Wochen dauern. Die genaue Anleitung folgt in Phase 4. |
| **5** | CSV-Import (LIGA, PayPal, Revolut), echte Abo-Erkennung, Statistik-Endpunkt, Feinschliff | ggf. je eine Beispiel-CSV aus LIGA, PayPal und Revolut |
| **6** | Docker Compose + Caddy (HTTPS) auf Raspberry Pi oder VPS, tägliche Backups, Anleitung | Raspberry Pi oder kleiner VPS + eine (Sub-)Domain |

**Sicherheit ab Phase 2:** Zugangsdaten (FinTS-Login, PIN, API-Token) stehen ausschließlich in einer `.env`-Datei,
die bereits in `kontofluss/.gitignore` ausgeschlossen ist – nie im Code, nie in Git, nie im Frontend.
