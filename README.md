# Schreibonaut 🚀

Handy-App (PWA) zum Schreibenlernen für die 1. Klasse: Ziffern 0–9 und Buchstaben (groß und klein immer als Paar, wie in der Schule)
(sächsische Druckschrift), mit Schwerpunkt **gegen das Spiegeln** und auf **richtige Strichreihenfolge**.

## Modi
- **Nachspuren:** grüner Startpunkt, nummerierte Striche, Pfeile. Eine Rakete fliegt vor. Ein Strich zählt nur,
  wenn er am Startpunkt beginnt, in Schreibrichtung läuft und auf der Bahn bleibt.
- **Frei schreiben:** Die App erkennt gespiegelte (und auf dem Kopf stehende) Zeichen, falsche Schreibrichtung
  und falsche Strichreihenfolge. Bei Spiegelung klappt die Schrift des Kindes animiert richtig herum, dann kommt
  die Eselsbrücke und gemeinsames Nachspuren.
- **Mission starten:** führt reihum in fester Reihenfolge durch alle Aufgabenarten (Schreiben üben, Wörter-Werkstatt,
  Countdown, Spiegel-Detektiv, Schreiben üben, Blitzblick, Krater-Schüttelbox, Formen-Jagd). Weiter geht es erst,
  wenn eine Station geschafft ist.
- **Spiegel-Detektiv:** richtige Zeichen-Asteroiden abschießen, gespiegelte stehen lassen.
- **Schatzkammer:** Sterne → Raketen-Stifte und Sticker.
- **Elternbereich** (🔒, Rechenaufgabe): Statistik je Zeichen, Lernverlauf (Diagramme je Tag/Woche), Genauigkeit, Sprachausgabe, Zeichengruppen,
  Lob mit eigener Stimme aufnehmen. Häufig gespiegelte Zeichen kommen automatisch öfter dran („Kniffel-Komet“).

## Entwicklung
```bash
npm install
npm run dev      # http://localhost:5173, im WLAN per http://<PC-IP>:5173 aufrufbar
npm test         # Erkennungs- und Nachspur-Tests
npm run build    # Ergebnis in dist/
```
Übersicht aller Strichfolgen als Bild: `PREVIEW=/tmp/glyphs.svg npx vitest run tests/preview.test.ts`

## Aufs Handy bringen
Die App läuft auf GitHub Pages: **https://aaronblankenburg.github.io/schreibonaut/**
Jeder Push auf `main` testet, baut und veröffentlicht automatisch (`.github/workflows/pages.yml`).

Auf dem Handy den Link öffnen und „Zum Startbildschirm hinzufügen“ (Android: Menü ⋮ → App installieren,
iPhone: Teilen → Zum Home-Bildschirm). Danach funktioniert sie auch offline.

## Rechtliches
Impressum und Datenschutzerklärung stehen in der App (`src/screens/legal.ts`), erreichbar vom Startbildschirm und aus
dem Elternbereich. Die App nutzt keine Cookies und kein Tracking, speichert nur lokal und liest nur mit Stimmen vor,
die auf dem Gerät laufen. Schreibonaut ist kein Angebot des Westermann-Verlags. Lizenz: MIT (siehe `LICENSE`).

## Strichfolgen
Sachsen schreibt keine Strichfolge für die Druckschrift vor (Lehrplan Grundschule Deutsch 2019:
Druckschrift als Erstschrift, die Schulausgangsschrift soll sich daraus ableiten lassen). Die Bewegungen
folgen deshalb übereinstimmenden Schreibrichtungs-Vorlagen (Duden-Anlauttabelle Kl. 1, lesenlernen.at,
Persen-Schreiblehrgang). Wo die Vorlagen sich unterscheiden (M, N, T, K/k, G, Y, x, Rücklauf bei h/n/m/r),
gelten beide Schreibweisen als richtig (`alts`). Beim Nachspuren darf ohne Absetzen weitergeschrieben werden.

Alle Zeichen stehen in `src/glyphs/glyphs.ts` (Koordinatensystem in `src/glyphs/build.ts`).
Wenn die Fibel der Klasse etwas anders vormacht, dort anpassen und `npm test` laufen lassen.
