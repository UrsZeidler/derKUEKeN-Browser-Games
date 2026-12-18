# Friedenskugel – Auf die Füße!

Ein Jump-and-Run-Browserspiel: Die Arschlöcher stehen auf dem Kopf, laufen auf den Händen und halten mit den Füßen Schilder hoch – ihr Kopf ist ganz rot vor Anstrengung. Rolle als KUEKeN-Kugel durch die Gegend und springe von oben auf die Arschlöcher, um sie wieder auf die Füße zu stellen. Dann geht es ihnen besser.

## Starten

Einfach `index.html` im Browser öffnen. Es ist kein Build-Schritt und kein Server nötig – reines HTML, CSS und JavaScript. Alle benötigten Assets (`Symbol-100mm.svg`, `arschloch.svg`) liegen im Ordner.

## Steuerung

| Taste | Aktion |
|-------|--------|
| `←` `→` / `A` `D` | Laufen |
| `Leertaste` / `↑` / `W` | Springen |
| `R` | Neustart |

## Spielprinzip

- **Arschlöcher:** Sie stehen auf dem Kopf, wanken auf den Händen hin und her und halten Schilder mit Parolen hoch (z. B. „KRIEG!").
- **Auf die Füße stellen:** Springe von oben auf ein Arschloch (du musst dabei fallen). Es klappt auf die Füße um, lächelt und hält ein Friedensschild hoch.
- **Seitenkontakt:** Berührst du ein Arschloch von der Seite, wirst du zurückgeworfen.
- **Gewinnen:** Stelle alle Arschlöcher auf die Füße.

## Dateien

| Datei | Inhalt |
|-------|--------|
| `index.html` | Einstiegspunkt, Canvas und Hilfezeile |
| `style.css` | Layout des Canvas |
| `config.js` | Physik-Konstanten (`CONFIG`) und Asset-Dateinamen (`ASSET_FILES`) |
| `game.js` | Spiellogik: Physik, Kollision, Kamera, Gegner, Rendering, Eingabe |
| `arschloch.svg` | Grafik des Kopfstehers (läuft auf den Händen, Schild an den Füßen) |
| `Symbol-100mm.svg` | KUEKeN-Symbol auf der Ball-Kugel |
| `tests/game.test.js` | Headless-Smoke-Tests (`node --test tests/`) |

## Lizenz

Siehe [LICENSE.md](../LICENSE.md) im Repository-Wurzelverzeichnis (CC-SA 4.0).
