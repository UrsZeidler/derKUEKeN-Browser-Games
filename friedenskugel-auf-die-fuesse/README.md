# Friedenskugel – Auf die Füße!

Ein Jump-and-Run-Browserspiel: Die Arschlöcher stehen auf dem Kopf, laufen auf den Händen und halten mit den Füßen Schilder hoch – ihr Kopf ist ganz rot vor Anstrengung. Rolle als KUEKeN-Kugel durch die Gegend und springe von oben auf die Arschlöcher, um sie wieder auf die Füße zu stellen. Dann geht es ihnen besser.

## Starten

Einfach `index.html` im Browser öffnen. Es ist kein Build-Schritt und kein Server nötig – reines HTML, CSS und JavaScript. Alle benötigten Assets (`Symbol-100mm.svg`, `arschloch.svg`) liegen im Ordner.

## Steuerung

| Taste | Aktion |
|-------|--------|
| `←` `→` / `A` `D` | Laufen |
| `Leertaste` / `↑` / `W` | Springen; nach Level-Abschluss: nächstes Level |
| `R` | Neustart (aktuelles Level, bzw. ganzes Spiel nach dem Sieg) |

## Spielprinzip

- **Arschlöcher:** Sie stehen auf dem Kopf, schaukeln und zittern auf den Händen (vor Anstrengung) und halten Schilder mit Parolen hoch (5 Grafik-Varianten, wählbar per `img` im Level) (z. B. „KRIEG!").
- **Auf die Füße stellen:** Springe von oben auf ein Arschloch (du musst dabei fallen). Es klappt auf die Füße um, lächelt und hält ein Friedensschild hoch.
- **Seitenkontakt:** Berührst du ein Arschloch von der Seite, wirst du zurückgeworfen.
- **Gewinnen:** Stelle in jedem Level alle Arschlöcher auf die Füße. Danach geht es mit Leertaste ins nächste Level; nach dem letzten Level ist das Spiel geschafft.

## Eigenes Level hinzufügen

Level werden als Daten in `levels.js` definiert und einfach als weiteres Objekt an das Array `LEVELS` angehängt:

- `start`: `{ x, groundY }` – Startpunkt der Kugel, `groundY` ist die Oberkante des Bodens darunter
- `platforms`: Liste von `{ x, y, w, h }` – `h > 40` zeichnet Erdreich mit Gras, kleinere Höhen sind Holzbalken
- `enemies`: Liste von `{ x, ground, sign, peacefulSign, img }` – `ground` ist die Oberkante der Plattform, auf der der Kopfsteher läuft; `sign` ist das hochgehaltene Schild, `peacefulSign` das Schild nach dem Auf-die-Füße-Stellen; `img` (optional) wählt die Grafik-Variante aus `ASSET_FILES.arschlocher` in `config.js`

## Dateien

| Datei | Inhalt |
|-------|--------|
| `index.html` | Einstiegspunkt, Canvas und Hilfezeile |
| `style.css` | Layout des Canvas |
| `levels.js` | Level-Definitionen (Plattformen, Kopfsteher, Startpunkt) |
| `config.js` | Physik-Konstanten (`CONFIG`) und Asset-Dateinamen (`ASSET_FILES`) |
| `sounds.js` | Soundeffekte per Web Audio API (Boing beim Aufprall der Kugel, Pling beim Umdrehen), ohne Audiodateien |
| `game.js` | Spiellogik: Level-Ladevorgang, Physik, Kollision, Kamera, Gegner, Rendering, Eingabe |
| `arschloch.svg` … `arschloch-5.svg` | 5 Grafik-Varianten der Kopfsteher (laufen auf den Händen, Schild an den Füßen) |
| `Symbol-100mm.svg` | KUEKeN-Symbol auf der Ball-Kugel |
| `tests/game.test.js` | Headless-Smoke-Tests (`node --test tests/`) |

## Lizenz

Siehe [LICENSE.md](../LICENSE.md) im Repository-Wurzelverzeichnis (CC-SA 4.0).
