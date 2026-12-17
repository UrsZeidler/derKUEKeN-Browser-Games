# TAG – Underground Agitator

Ein Stealth-Browserspiel: Du bist ein Untergrund-Agitator in einer überwachten Stadt. Sprühe Symbole an markierte Wände und erreiche den Ausgang, ohne von der Polizei entdeckt zu werden. Traurige Passanten hellen sich auf, wenn sie an deinen Tags vorbeikommen – das gibt Extrapunkte.

## Starten

Einfach `index.html` im Browser öffnen. Es ist kein Build-Schritt und kein Server nötig – reines HTML, CSS und JavaScript.

> **Fehlende Assets:** Für den vollen Klang und die Symbol-Grafik müssen noch zwei Dateien in diesen Ordner gelegt werden:
> - `mix.ogg` – Menü-Musik
> - `Symbol-100mm.svg` – das gesprühte Symbol
>
> Ohne diese Dateien läuft das Spiel, aber ohne Menü-Musik und ohne Symbol-Grafik auf den besprühten Wänden.

## Steuerung

| Taste | Aktion |
|-------|--------|
| `WASD` / Pfeiltasten | Bewegen |
| `Shift` (halten) | Schleichen (leise, langsam) |
| `Leertaste` (halten) | Sprinten (schnell, laut, verbraucht Ausdauer) |
| `E` (halten) | Symbol sprühen (in Reichweite einer markierten Wand) |
| `Q` | In einer Mülltonne verstecken / Versteck verlassen |
| `Esc` | Pause |
| `R` | Level neu starten |

## Spielprinzip

- **Symbole sprühen:** Gehe zu einer Wand mit gestrichelter Markierung und halte `E` gedrückt. Das Sprühen dauert 2,5 Sekunden und macht Lärm, den Polizisten in der Nähe hören.
- **Polizei:** Polizisten haben einen Sichtkegel. Wirst du gesehen, steigt die Detektion – ab bestimmten Schwellen werden sie misstrauisch, alarmiert und verfolgen dich schließlich. Im CHASE-Zustand führt dich eine Berührung zur Verhaftung (Niederlage).
- **Verstecken:** Neben einer Mülltonne (`Q`) bist du für die Polizei unsichtbar. Bewegung beendet das Versteck.
- **Passanten:** Traurige Passanten mit Regenwolke hellen sich auf (Sonne), wenn sie an ein fertiges Tag vorbeikommen. Das gibt Extrapunkte.
- **Gewinnen:** Sprühe alle Symbole im Level und erreiche dann den Ausgang (`X`).
- **Punkte & Rang:** Punkte gibt es pro Symbol, für aufgehellte Passanten, einen Level-Bonus, einen Zeit-Bonus (schneller als Par-Zeit) und einen Geist-Bonus (nie entdeckt). Am Ende gibt es einen Rang von C bis S.

## Level

| # | Name |
|---|------|
| 1 | Tutorial |
| 2 | Hinterhof |
| 3 | Verwaltungsviertel |
| 4 | Regierungsbezirk |
| 5 | Kanzleramt |

> **Hinweis:** Level 5 „Kanzleramt" hat derzeit nur 9 Zeilen (alle anderen 20) und keine Passanten. Das Level ist möglicherweise noch unvollständig.

## Eigene Level erstellen

Level werden in `levels.js` als Daten definiert. Die Karte ist ein Array von Strings:

| Zeichen | Bedeutung |
|---------|-----------|
| `#` | Wand (blockiert Bewegung und Sicht) |
| `.` | Freier Boden |
| `S` | Spray-Wand (Ziel, blockiert wie Wand) |
| `T` | Mülltonne (Versteck, blockiert Bewegung und Sicht) |
| `B` | Busch (blockiert nur Sicht) |
| `C` | Kiste (blockiert Bewegung und Sicht) |
| `P` | Spieler-Startpunkt (genau einer pro Level) |
| `X` | Ausgang (genau einer pro Level) |

Polizisten und Passanten bekommen `waypoints` als `[spalte, zeile]`-Paare. Waypoints müssen auf begehbaren Tiles liegen – das wird beim Laden validiert. Polizisten können `stationary: true` (fester Posten) und `onSuspicious: 'move'` (verfolgt Verdacht aktiv statt Backup zu rufen) haben. Optional gibt es `parTime` (Sekunden) für den Zeit-Bonus.

Alle Balancing-Werte (Tempi, Detektionsschwellen, Reichweiten, Punkte) stehen zentral am Anfang von `game.js` in den Konstanten `PLAYER`, `POLICE`, `PEDESTRIAN`, `SCORE` usw.

## Dateien

| Datei | Inhalt |
|-------|--------|
| `index.html` | Einstiegspunkt, Canvas und HUD |
| `style.css` | Layout, HUD, Overlays |
| `levels.js` | Level-Definitionen (Karten, Polizei, Passanten) |
| `resources.js` | Sound-Effekte (Web Audio API), Menü-Musik, Symbol-Grafik |
| `game.js` | Spiellogik: Parsing, Kollision, Pathfinding, KI, Rendering, Eingabe |

## Lizenz

Siehe [LICENSE.md](../LICENSE.md) im Repository-Wurzelverzeichnis (CC-SA 4.0).
